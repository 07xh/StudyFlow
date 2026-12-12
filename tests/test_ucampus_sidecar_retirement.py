"""Offline tests: archive membership and retired route absence, no provider calls."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from zipfile import ZipFile

import pytest
from PyInstaller.archive.writers import CArchiveWriter, ZlibArchiveWriter

ROOT = Path(__file__).resolve().parents[1]
RETIRED = (
    "studyflow.platforms.ucampus.fabricated_heartbeat",
    "studyflow.platforms.ucampus.fabricated_runner",
    "studyflow.platforms.ucampus.fabricated_transport",
    "studyflow.services.ucampus_fabricated_bridge",
)
GUARD = ROOT / "scripts" / "verify-sidecar-archive.py"


def test_frozen_build_retires_modules_not_just_user_interface():
    bridge = (ROOT / "src/studyflow/services/bridge.py").read_text(encoding="utf-8")
    assert "ucampus.fabricated." not in bridge
    assert "ucampus_fabricated_bridge" not in bridge
    script = (ROOT / "scripts/build-sidecar.ps1").read_text(encoding="utf-8")
    assert "python scripts/verify-sidecar-archive.py $bridge" in script
    for module in RETIRED:
        assert f"'--exclude-module','{module}'" in script


def _guard():
    assert GUARD.is_file(), "archive membership guard must run in the sidecar build"
    spec = spec_from_file_location("guard", GUARD)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _archive(tmp_path, *, module=None, bundled_data=None, bootstrap_module=None):
    archive = tmp_path / "probe.pkg"
    pyz = tmp_path / "PYZ.pyz"
    fixture = tmp_path / "inert.py"
    fixture.write_text("# inert archive fixture only\n", encoding="utf-8")
    names = ["studyflow.services.bridge", "studyflow.platforms.ucampus.adapter"]
    if module:
        names.append(module)
    code = {n: compile("", str(fixture), "exec") for n in names}
    ZlibArchiveWriter(str(pyz), [(n, str(fixture), "PYMODULE") for n in names], code_dict=code)
    entries = [("PYZ.pyz", str(pyz), False, "z")]
    if bundled_data:
        entries.append((bundled_data, str(fixture), False, "x"))
    if bootstrap_module:
        library = tmp_path / "base_library.zip"
        with ZipFile(library, "w") as zipper:
            zipper.writestr(bootstrap_module.replace(".", "/") + ".pyc", b"inert")
        entries.append(("base_library.zip", str(library), False, "x"))
    CArchiveWriter(str(archive), entries, "python-test.dll")
    return archive


def test_archive_guard_preserves_inert_readonly_modules(tmp_path):
    guard = _guard()
    guard.verify_archive(_archive(tmp_path))


@pytest.mark.parametrize("module", RETIRED)
def test_archive_guard_rejects_retired_python_module(tmp_path, module):
    guard = _guard()
    with pytest.raises(ValueError, match="Retired UCampus"):
        guard.verify_archive(_archive(tmp_path, module=module))


def test_archive_guard_rejects_retired_source_bundled_as_data(tmp_path):
    guard = _guard()
    with pytest.raises(ValueError, match="Retired UCampus"):
        guard.verify_archive(_archive(tmp_path, bundled_data=RETIRED[0].replace(".", "/") + ".py"))


def test_archive_guard_rejects_retired_bootstrap_bytecode(tmp_path):
    guard = _guard()
    with pytest.raises(ValueError, match="Retired UCampus"):
        guard.verify_archive(_archive(tmp_path, bootstrap_module=RETIRED[0]))

"""Fail the build if the frozen sidecar ships retired UCampus code."""
from __future__ import annotations

from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile

from PyInstaller.archive.readers import CArchiveReader, PKG_ITEM_PYZ


# Match module names and names stored as source, bytecode, or platform resources
# in the outer archive, including path separators and __pycache__ variants.
RETIRED = re.compile(
    r"(?:^|[./])(?:fabricated_heartbeat|fabricated_runner|fabricated_transport|"
    r"ucampus_fabricated_bridge)(?:[./]|$)"
)


def verify_archive(filename: Path) -> None:
    archive = CArchiveReader(str(filename))
    embedded = [
        archive.open_embedded_archive(name)
        for name, entry in archive.toc.items()
        if entry[-1] == PKG_ITEM_PYZ
    ]
    if not embedded:
        raise ValueError("Sidecar has no readable embedded Python archive")

    names = [*archive.toc, *(name for inner in embedded for name in inner.toc)]
    # PyInstaller stores early import modules separately in base_library.zip.
    for name in archive.toc:
        if name.replace("\\", "/").rsplit("/", 1)[-1] == "base_library.zip":
            with ZipFile(BytesIO(archive.extract(name))) as stdlib:
                names.extend(stdlib.namelist())
    retired = sorted(name for name in names if RETIRED.search(name.replace("\\", "/").lower()))
    if retired:
        raise ValueError("Retired UCampus component present in sidecar: " + ", ".join(retired))


def main() -> int:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("sidecar", type=Path)
    args = parser.parse_args()
    verify_archive(args.sidecar)
    print("[READY] Frozen archive excludes retired UCampus components.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

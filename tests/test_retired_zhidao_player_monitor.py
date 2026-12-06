from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_orphaned_zhidao_player_monitor_is_not_registered():
    lib = (ROOT / "src-tauri" / "src" / "lib.rs").read_text(encoding="utf-8")
    assert "mod zhidao_player;" not in lib
    assert "zhidao_player::" not in lib
    assert not (ROOT / "src-tauri" / "src" / "zhidao_player.rs").exists()

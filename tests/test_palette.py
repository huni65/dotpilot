import json
from pathlib import Path

import pytest

PAL_PATH = Path.home() / ".local/share/dotfiles/extras/zero-246/palette.json"

def _lum(hx: str) -> float:
    h = hx.lstrip("#")
    def ch(v: int) -> float:
        x = v / 255.0
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)

def _contrast(a: str, b: str) -> float:
    la, lb = _lum(a), _lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)

@pytest.mark.skipif(not PAL_PATH.is_file(), reason="Zero 246 palette.json not present")
def test_zero246_wcag_contrast():
    pal = json.loads(PAL_PATH.read_text(encoding="utf-8"))
    assert pal["name"] == "Zero 246"
    void = pal["surfaces"]["void"]
    assert void == "#000000"
    assert _contrast(pal["text"]["text"], void) >= 15.0
    assert _contrast(pal["text"]["overlay1"], void) >= 4.5
    assert _contrast(pal["blue"]["primary"], void) >= 4.5
    assert _contrast(pal["blue"]["button"], "#ffffff") >= 4.5
    for name, hx in pal["accents"].items():
        if not name.endswith("_dim"):
            assert _contrast(hx, void) >= 4.5, f"{name} contrast too low"

import io
import json

import pymupdf
import pytest
from PIL import Image, PngImagePlugin

from backend.converters import (
    _parse_page_ranges,
    _strip_image_metadata,
    clean_chat_content,
    convert_pdf_tools,
    recolor_wallpaper,
)

SAMPLE_PALETTE = {
    "name": "Zero 246",
    "anchor_hue": 246.0,
    "surfaces": {
        "void": "#000000", "base": "#030506", "mantle": "#070b0e",
        "surface0": "#0d1115", "surface1": "#13181c", "surface2": "#1b2127", "surface3": "#272d34",
    },
    "text": {
        "text": "#f2f2f2", "subtext1": "#cad2da", "subtext0": "#8e969f",
        "overlay1": "#717c86", "overlay0": "#4d565f",
    },
    "blue": {
        "primary": "#299ff4", "button": "#0079c3", "soft": "#021f35", "tint": "#003d66", "ice": "#73bbf9",
    },
    "accents": {
        "cyan": "#46ccda", "cyan_dim": "#0098a4", "teal": "#52c8b4", "teal_dim": "#049886",
        "green": "#67cd87", "green_dim": "#389d5c", "yellow": "#e7c275", "yellow_dim": "#b39042",
        "peach": "#f4975b", "peach_dim": "#c26d32", "red": "#f6787f", "red_dim": "#c34e58",
        "rose": "#e687b9", "rose_dim": "#b55f8d", "indigo": "#909df2", "indigo_dim": "#6872c0",
    },
}

def _make_pdf_bytes(pages: int, author: str = "") -> bytes:
    doc = pymupdf.open()
    for i in range(pages):
        page = doc.new_page()
        page.insert_text((72, 72), f"Page {i + 1}")
    if author:
        doc.set_metadata({"author": author, "title": "Test"})
    data = doc.tobytes()
    doc.close()
    return data

def test_clean_aistudio_strips_thoughts():
    payload = {
        "chunkedPrompt": {
            "chunks": [
                {"role": "user", "text": "Hi"},
                {"role": "model", "isThought": True, "text": "secret reasoning"},
                {"role": "model", "text": "Hello!"},
            ]
        }
    }
    res = clean_chat_content(json.dumps(payload).encode("utf-8"), strip_thoughts=True)
    assert res["detected_format"] == "aistudio"
    assert "secret reasoning" not in res["full_text"]
    assert "=== USER ===\nHi" in res["full_text"]
    assert "=== MODEL ===\nHello!" in res["full_text"]

def test_clean_chatgpt_follows_current_node():
    payload = [
        {
            "title": "Demo",
            "current_node": "n2",
            "mapping": {
                "n1": {"parent": None, "message": {"author": {"role": "user"}, "content": {"content_type": "text", "parts": ["Q"]}}},
                "n2": {"parent": "n1", "message": {"author": {"role": "assistant"}, "content": {"content_type": "text", "parts": ["A"]}}},
                "n_old": {"parent": "n1", "message": {"author": {"role": "assistant"}, "content": {"content_type": "text", "parts": ["OLD"]}}},
            },
        }
    ]
    res = clean_chat_content(json.dumps(payload).encode("utf-8"))
    assert res["detected_format"] == "chatgpt"
    assert "OLD" not in res["full_text"]
    assert "=== MODEL ===\nA" in res["full_text"]

def test_clean_claude_strips_thinking():
    payload = [
        {
            "name": "C",
            "chat_messages": [
                {"sender": "human", "content": [{"type": "text", "text": "Hey"}]},
                {"sender": "assistant", "content": [{"type": "thinking", "thinking": "hidden"}, {"type": "text", "text": "Yo"}]},
            ],
        }
    ]
    res = clean_chat_content(json.dumps(payload).encode("utf-8"))
    assert res["detected_format"] == "claude"
    assert "hidden" not in res["full_text"]
    assert "Yo" in res["full_text"]

def test_clean_plain_think_tags():
    raw = b"<think>internal notes</think>\n\nFinal answer"
    res = clean_chat_content(raw)
    assert res["detected_format"] == "plain"
    assert res["full_text"] == "Final answer"

def test_parse_page_ranges_valid_and_invalid():
    assert _parse_page_ranges("1-3, 5", 6) == [0, 1, 2, 4]
    assert _parse_page_ranges("-2, 5-", 6) == [0, 1, 4, 5]
    with pytest.raises(RuntimeError):
        _parse_page_ranges("5-2", 6)
    with pytest.raises(RuntimeError):
        _parse_page_ranges("99", 6)
    with pytest.raises(RuntimeError):
        _parse_page_ranges("", 6)

def test_pdf_merge_extract_and_strip_meta():
    p1 = _make_pdf_bytes(1)
    p2 = _make_pdf_bytes(2, author="SecretAuthor")

    merged, _ = convert_pdf_tools([("a.pdf", p1), ("b.pdf", p2)], action="merge")
    assert len(merged) == 1
    assert merged[0][0] == "merged.pdf"
    with pymupdf.open(stream=merged[0][1], filetype="pdf") as d:
        assert len(d) == 3

    extracted, _ = convert_pdf_tools([("m.pdf", merged[0][1])], action="extract", pages="1, 3")
    with pymupdf.open(stream=extracted[0][1], filetype="pdf") as d:
        assert len(d) == 2

    cleaned, _ = convert_pdf_tools([("b.pdf", p2)], action="strip_meta")
    with pymupdf.open(stream=cleaned[0][1], filetype="pdf") as d:
        assert (d.metadata or {}).get("author", "") == ""

def test_strip_image_metadata_png(tmp_path):
    src = tmp_path / "dirty.png"
    dst = tmp_path / "clean.png"
    img = Image.new("RGB", (12, 12), (41, 159, 244))
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Author", "SecretUser")
    img.save(src, pnginfo=meta)

    _strip_image_metadata(src, dst)
    with Image.open(dst) as out:
        assert "Author" not in out.info

@pytest.mark.parametrize("mode", ["smooth", "duotone", "tint"])
def test_recolor_wallpaper_modes(mode):
    buf = io.BytesIO()
    Image.new("RGB", (16, 16), (120, 80, 200)).save(buf, format="PNG")
    out_bytes, media, ext = recolor_wallpaper(buf.getvalue(), SAMPLE_PALETTE, mode=mode, preset="cool", preview=False)
    assert media == "image/png" and ext == "png"
    with Image.open(io.BytesIO(out_bytes)) as out:
        assert out.size == (16, 16)

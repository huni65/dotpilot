import importlib.util
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from typing import Dict, List, Tuple
from urllib.parse import unquote

MAX_TABLE_WIDTH_DXA = 9355


def get_converter_status() -> dict:
    return {
        "python_docx": importlib.util.find_spec("docx") is not None,
        "python_multipart": importlib.util.find_spec("multipart") is not None
        or importlib.util.find_spec("python_multipart") is not None,
        "pandoc": shutil.which("pandoc") is not None,
        "libreoffice": (shutil.which("libreoffice") or shutil.which("soffice")) is not None,
        "pillow": importlib.util.find_spec("PIL") is not None,
        "numpy": importlib.util.find_spec("numpy") is not None,
        "pdf2docx": importlib.util.find_spec("pdf2docx") is not None,
        "pymupdf": importlib.util.find_spec("pymupdf") is not None,
    }


def _extract_text_parts(val) -> str:
    if val is None:
        return ""
    if isinstance(val, str):
        return val
    if isinstance(val, list):
        out = []
        for item in val:
            if isinstance(item, str):
                out.append(item)
            elif isinstance(item, dict):
                if item.get("thought") or item.get("isThought"):
                    continue
                if item.get("type") == "thinking":
                    continue
                if isinstance(item.get("text"), str):
                    out.append(item["text"])
                elif isinstance(item.get("content"), str) and item.get("type") != "thinking":
                    out.append(item["content"])
        return "".join(out)
    if isinstance(val, dict) and isinstance(val.get("text"), str):
        return val["text"]
    return ""


def _parse_aistudio(data: dict, strip_thoughts: bool, include_system: bool) -> str:
    chunks = data.get("chunkedPrompt", {}).get("chunks", [])
    lines: List[str] = []
    if include_system:
        sys_inst = data.get("systemInstruction", {})
        if isinstance(sys_inst, dict):
            sys_txt = _extract_text_parts(sys_inst.get("parts", []))
            if sys_txt.strip():
                lines.append(f"=== SYSTEM ===\n{sys_txt.strip()}\n")
    for c in chunks:
        if not isinstance(c, dict):
            continue
        if strip_thoughts and c.get("isThought"):
            continue
        role = str(c.get("role", "unknown")).upper()
        if "parts" in c:
            body = _extract_text_parts(c["parts"]).strip()
        else:
            body = str(c.get("text") or "").strip()
        if body:
            lines.append(f"=== {role} ===\n{body}\n")
    return "\n".join(lines)


def _walk_chatgpt_conv(conv: dict, strip_thoughts: bool, include_system: bool) -> List[str]:
    mapping = conv.get("mapping")
    if not isinstance(mapping, dict) or not mapping:
        return []

    ordered_nodes = []
    cur = conv.get("current_node")
    if cur and cur in mapping:
        seen = set()
        while cur and cur in mapping and cur not in seen:
            seen.add(cur)
            node = mapping[cur]
            ordered_nodes.append(node)
            cur = node.get("parent")
        ordered_nodes.reverse()
    else:
        ordered_nodes = sorted(
            mapping.values(),
            key=lambda n: ((n.get("message") or {}).get("create_time") or 0),
        )

    out: List[str] = []
    for node in ordered_nodes:
        msg = node.get("message")
        if not isinstance(msg, dict):
            continue
        meta = msg.get("metadata") or {}
        if meta.get("is_visually_hidden_from_conversation"):
            continue
        author = msg.get("author") or {}
        role_raw = str(author.get("role", "unknown")).lower()
        if role_raw == "system" and not include_system:
            continue
        if role_raw == "tool" and strip_thoughts:
            continue

        content = msg.get("content") or {}
        ctype = str(content.get("content_type", ""))
        if strip_thoughts and ctype in ("thoughts", "reasoning_recap"):
            continue

        if ctype == "thoughts":
            tlist = content.get("thoughts") or []
            body = "\n".join(
                str(t.get("content", "")).strip()
                for t in tlist
                if isinstance(t, dict) and t.get("content")
            ).strip()
        elif ctype == "code":
            body = str(content.get("text") or "").strip()
        else:
            body = _extract_text_parts(content.get("parts", [])).strip()
            if not body and isinstance(content.get("text"), str):
                body = content["text"].strip()

        if not body:
            continue

        role_lbl = "USER" if role_raw == "user" else ("MODEL" if role_raw == "assistant" else role_raw.upper())
        out.append(f"=== {role_lbl} ===\n{body}\n")
    return out


def _parse_chatgpt(data, strip_thoughts: bool, include_system: bool) -> str:
    convs = data if isinstance(data, list) else [data]
    blocks: List[str] = []
    multi = len(convs) > 1
    for conv in convs:
        if not isinstance(conv, dict):
            continue
        msgs = _walk_chatgpt_conv(conv, strip_thoughts, include_system)
        if not msgs:
            continue
        if multi:
            title = conv.get("title") or "Untitled"
            blocks.append(f"### Chat: {title}\n")
        blocks.extend(msgs)
    return "\n".join(blocks)


def _parse_claude(data, strip_thoughts: bool, include_system: bool) -> str:
    convs = data if isinstance(data, list) else [data]
    blocks: List[str] = []
    multi = len(convs) > 1
    for conv in convs:
        if not isinstance(conv, dict):
            continue
        messages = conv.get("chat_messages") or []
        conv_lines: List[str] = []
        for msg in messages:
            if not isinstance(msg, dict):
                continue
            sender = str(msg.get("sender", "unknown")).lower()
            if sender == "system" and not include_system:
                continue
            role_lbl = "USER" if sender == "human" else ("MODEL" if sender == "assistant" else sender.upper())
            content = msg.get("content")
            if isinstance(content, list):
                parts = []
                for blk in content:
                    if not isinstance(blk, dict):
                        continue
                    btype = blk.get("type", "")
                    if btype == "thinking" and strip_thoughts:
                        continue
                    if isinstance(blk.get("text"), str):
                        parts.append(blk["text"])
                    elif btype == "thinking" and isinstance(blk.get("thinking"), str):
                        parts.append(f"[THINKING]\n{blk['thinking']}\n[/THINKING]\n")
                body = "".join(parts).strip()
            else:
                body = str(msg.get("text") or "").strip()
            if body:
                conv_lines.append(f"=== {role_lbl} ===\n{body}\n")
        if conv_lines:
            if multi:
                title = conv.get("name") or "Untitled"
                blocks.append(f"### Chat: {title}\n")
            blocks.extend(conv_lines)
    return "\n".join(blocks)


def _parse_messages(data, strip_thoughts: bool, include_system: bool) -> str:
    messages = data.get("messages", []) if isinstance(data, dict) else data
    lines: List[str] = []
    for msg in messages:
        if not isinstance(msg, dict):
            continue
        role_raw = str(msg.get("role", "unknown")).lower()
        if role_raw == "system" and not include_system:
            continue
        if role_raw == "tool" and strip_thoughts:
            continue
        body = _extract_text_parts(msg.get("content")).strip()
        if not body and isinstance(msg.get("text"), str):
            body = msg["text"].strip()
        reasoning = msg.get("reasoning_content") or msg.get("thinking")
        if not strip_thoughts and isinstance(reasoning, str) and reasoning.strip():
            body = f"[THINKING]\n{reasoning.strip()}\n[/THINKING]\n\n{body}".strip()
        if body:
            role_lbl = "USER" if role_raw == "user" else ("MODEL" if role_raw == "assistant" else role_raw.upper())
            lines.append(f"=== {role_lbl} ===\n{body}\n")
    return "\n".join(lines)


def _detect_format(data) -> str:
    if isinstance(data, dict):
        if isinstance(data.get("chunkedPrompt"), dict) and "chunks" in data["chunkedPrompt"]:
            return "aistudio"
        if isinstance(data.get("mapping"), dict):
            return "chatgpt"
        if isinstance(data.get("chat_messages"), list):
            return "claude"
        if isinstance(data.get("messages"), list):
            return "messages"
    elif isinstance(data, list) and data:
        first = next((x for x in data if isinstance(x, dict)), None)
        if first:
            if isinstance(first.get("mapping"), dict):
                return "chatgpt"
            if isinstance(first.get("chat_messages"), list):
                return "claude"
            if "role" in first and ("content" in first or "text" in first):
                return "messages"
    return "plain"


FORMAT_LABELS = {
    "aistudio": "Google AI Studio",
    "chatgpt": "ChatGPT",
    "claude": "Claude",
    "messages": "Messages JSON (DeepSeek / Ollama / API)",
    "plain": "Plain Text / Markdown",
}


def clean_chat_content(
    raw_bytes: bytes,
    fmt: str = "auto",
    strip_thoughts: bool = True,
    include_system: bool = False,
    chunk_kb: int = 400,
) -> dict:
    raw_text = raw_bytes.decode("utf-8", errors="ignore")
    parsed_json = None
    try:
        parsed_json = json.loads(raw_text)
    except Exception:
        parsed_json = None

    detected = fmt if fmt != "auto" else (_detect_format(parsed_json) if parsed_json is not None else "plain")
    text = ""

    if parsed_json is not None and detected != "plain":
        try:
            if detected == "aistudio" and isinstance(parsed_json, dict):
                text = _parse_aistudio(parsed_json, strip_thoughts, include_system)
            elif detected == "chatgpt":
                text = _parse_chatgpt(parsed_json, strip_thoughts, include_system)
            elif detected == "claude":
                text = _parse_claude(parsed_json, strip_thoughts, include_system)
            elif detected == "messages":
                text = _parse_messages(parsed_json, strip_thoughts, include_system)
        except Exception:
            text = ""

    if not text:
        detected = "plain"
        text = raw_text

    if strip_thoughts:
        text = re.sub(r"<(think|thought)>.*?</\1>", "", text, flags=re.DOTALL | re.IGNORECASE)

    text = "\n".join(line.rstrip() for line in text.splitlines())
    text = re.sub(r"\n{3,}", "\n\n", text).strip()

    parts: List[str] = []
    if chunk_kb and chunk_kb > 0 and len(text.encode("utf-8")) > chunk_kb * 1024:
        max_chars = chunk_kb * 1000
        buf: List[str] = []
        size = 0
        for line in text.splitlines(keepends=True):
            if size + len(line) > max_chars and buf:
                parts.append("".join(buf))
                buf, size = [], 0
            buf.append(line)
            size += len(line)
        if buf:
            parts.append("".join(buf))
    else:
        parts = [text] if text else [""]

    orig_bytes = len(raw_bytes)
    clean_bytes = len(text.encode("utf-8"))
    saved_pct = round((1 - (clean_bytes / orig_bytes)) * 100, 1) if orig_bytes > 0 else 0.0
    est_tokens = max(0, len(text) // 4)

    return {
        "detected_format": detected,
        "format_label": FORMAT_LABELS.get(detected, detected),
        "orig_bytes": orig_bytes,
        "clean_bytes": clean_bytes,
        "saved_pct": saved_pct,
        "est_tokens": est_tokens,
        "parts_count": len(parts),
        "full_text": text,
        "parts": parts,
        "preview": text[:3000],
    }


def _natural_key(name: str):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def _safe_rel_path(raw: str):
    parts = [p for p in raw.replace("\\", "/").split("/") if p and p != "."]
    if not parts or any(p == ".." for p in parts):
        return None
    return Path(*parts)


def _prepare_markdown(src_md: Path, tmp_md_dir: Path, search_roots: List[Path], all_root: Path, strip_hr: bool) -> Tuple[Path, List[str]]:
    raw_lines = src_md.read_text(encoding="utf-8", errors="ignore").splitlines(keepends=True)
    out_lines = []
    in_fence = False
    fence_char = ""
    fence_bt = "`" * 3

    for line in raw_lines:
        stripped = line.strip()
        if stripped.startswith(fence_bt) or stripped.startswith("~~~"):
            ch = stripped[:3]
            if not in_fence:
                in_fence = True
                fence_char = ch
            elif stripped.startswith(fence_char):
                in_fence = False
            out_lines.append(line)
            continue
        if strip_hr and not in_fence and re.fullmatch(r"-{3,}", stripped):
            continue
        out_lines.append(line)

    text = "".join(out_lines)
    warnings: List[str] = []
    name_index = {p.name.lower(): p for p in all_root.rglob("*") if p.is_file()}

    def _fix_img(m):
        alt = m.group(1)
        raw_inner = m.group(2).strip()
        pieces = raw_inner.split(None, 1)
        img = pieces[0].strip("<>")
        title_part = f" {pieces[1]}" if len(pieces) > 1 else ""
        if img.startswith(("http://", "https://", "data:")):
            return m.group(0)
        img_rel = unquote(img)
        if any((root / img_rel).is_file() for root in search_roots):
            return m.group(0)
        base_match = name_index.get(Path(img_rel).name.lower())
        if base_match:
            return f"![{alt}](<{base_match.as_posix()}>{title_part})"
        warnings.append(f"{src_md.name}: не найдена картинка '{img_rel}'")
        return m.group(0)

    text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", _fix_img, text)
    tmp_md = tmp_md_dir / src_md.name
    tmp_md.write_text(text, encoding="utf-8")
    return tmp_md, warnings


def _format_gost_docx(
    out_path: Path,
    body_font_pt: float = 14.0,
    line_spacing: float = 1.5,
    code_font_pt: float = 10.0,
    max_img_cm: float = 15.5,
) -> None:
    from docx import Document
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement, parse_xml
    from docx.oxml.ns import nsdecls, qn
    from docx.shared import Cm, Mm, Pt, RGBColor
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    def add_page_number_footer(section):
        footer = section.footer
        footer.is_linked_to_previous = False
        p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
        p.text = ""
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.first_line_indent = Cm(0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        for xml_str in (
            f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>',
            f'<w:instrText {nsdecls("w")} xml:space="preserve"> PAGE </w:instrText>',
            f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>',
            f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>',
        ):
            r = p.add_run()
            r.font.name = "Times New Roman"
            r.font.size = Pt(12)
            r.font.color.rgb = RGBColor(0, 0, 0)
            r._r.append(parse_xml(xml_str))

    def set_cell_margins(tbl, top=50, bottom=50, left=75, right=75):
        tblPr = tbl._tbl.tblPr
        old = tblPr.find(qn("w:tblCellMar"))
        if old is not None:
            tblPr.remove(old)
        mar = OxmlElement("w:tblCellMar")
        for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
            el = OxmlElement(f"w:{side}")
            el.set(qn("w:w"), str(val))
            el.set(qn("w:type"), "dxa")
            mar.append(el)
        tblPr.append(mar)

    def set_table_borders(tbl):
        tblPr = tbl._tbl.tblPr
        old = tblPr.find(qn("w:tblBorders"))
        if old is not None:
            tblPr.remove(old)
        borders = OxmlElement("w:tblBorders")
        for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
            el = OxmlElement(f"w:{side}")
            el.set(qn("w:val"), "single")
            el.set(qn("w:sz"), "4")
            el.set(qn("w:space"), "0")
            el.set(qn("w:color"), "000000")
            borders.append(el)
        tblPr.append(borders)

    def compute_col_widths(tbl):
        ncols = len(tbl.columns)
        if ncols == 0 or not tbl.rows:
            return []
        weights, min_widths = [], []
        for c_idx in range(ncols):
            texts = [row.cells[c_idx].text.strip() for row in tbl.rows if c_idx < len(row.cells)]
            max_len = max((len(t) for t in texts), default=4)
            longest_word = max((len(w) for t in texts for w in t.split()), default=2)
            non_empty = [len(t) for t in texts if t]
            avg_len = (sum(non_empty) / len(non_empty)) if non_empty else 4
            w = max(longest_word * 1.15, (avg_len ** 0.88) * 1.6, 5.0)
            if max_len <= 10:
                w = min(w, 12.0)
            weights.append(w)
            min_widths.append(max(650, min(1400, longest_word * 110 + 220)))

        total_w = sum(weights) or 1.0
        widths = [max(min_widths[i], int(MAX_TABLE_WIDTH_DXA * weights[i] / total_w)) for i in range(ncols)]
        if sum(widths) > MAX_TABLE_WIDTH_DXA:
            scale = MAX_TABLE_WIDTH_DXA / sum(widths)
            widths = [max(420, int(w * scale)) for w in widths]
        diff = sum(widths) - MAX_TABLE_WIDTH_DXA
        if diff != 0:
            widest = max(range(ncols), key=lambda i: widths[i])
            widths[widest] = max(420, widths[widest] - diff)
        return widths

    def apply_col_widths(tbl, widths):
        if not widths:
            return
        tblPr = tbl._tbl.tblPr
        tblW = tblPr.find(qn("w:tblW")) or OxmlElement("w:tblW")
        if tblW.getparent() is None:
            tblPr.append(tblW)
        tblW.set(qn("w:w"), str(sum(widths)))
        tblW.set(qn("w:type"), "dxa")

        layout = tblPr.find(qn("w:tblLayout")) or OxmlElement("w:tblLayout")
        if layout.getparent() is None:
            tblPr.append(layout)
        layout.set(qn("w:type"), "fixed")

        tblGrid = tbl._tbl.tblGrid
        if tblGrid is not None:
            for gc in list(tblGrid):
                tblGrid.remove(gc)
            for w in widths:
                gc = OxmlElement("w:gridCol")
                gc.set(qn("w:w"), str(w))
                tblGrid.append(gc)

        for row in tbl.rows:
            for c_idx, cell in enumerate(row.cells):
                if c_idx >= len(widths):
                    continue
                tcPr = cell._tc.get_or_add_tcPr()
                tcW = tcPr.find(qn("w:tcW")) or OxmlElement("w:tcW")
                if tcW.getparent() is None:
                    tcPr.append(tcW)
                tcW.set(qn("w:w"), str(widths[c_idx]))
                tcW.set(qn("w:type"), "dxa")

    def has_image(p):
        return bool(p._p.xpath(".//w:drawing") or p._p.xpath(".//pic:pic") or p._p.xpath(".//*[local-name()='drawing']"))

    doc = Document(str(out_path))

    for sec in doc.sections:
        sec.page_width, sec.page_height = Mm(210), Mm(297)
        sec.left_margin, sec.right_margin = Mm(30), Mm(15)
        sec.top_margin, sec.bottom_margin = Mm(20), Mm(20)
        sec.footer_distance = Mm(10)
        add_page_number_footer(sec)

    for sname in ("Normal", "Body Text", "First Paragraph", "Compact"):
        if sname in doc.styles:
            st = doc.styles[sname]
            st.font.name, st.font.size, st.font.color.rgb = "Times New Roman", Pt(body_font_pt), RGBColor(0, 0, 0)

    max_w_emu = Cm(max_img_cm)
    for shape in doc.inline_shapes:
        if shape.width and shape.width > max_w_emu:
            ratio = max_w_emu / shape.width
            shape.width = int(max_w_emu)
            shape.height = int(shape.height * ratio)

    for p in list(doc.paragraphs):
        if not p.text.strip() and not has_image(p) and not p._p.xpath(".//m:oMath"):
            p._element.getparent().remove(p._element)

    blocks = []
    for child in doc.element.body:
        tag = child.tag.split("}")[-1]
        if tag == "p":
            blocks.append(("p", Paragraph(child, doc)))
        elif tag == "tbl":
            blocks.append(("tbl", Table(child, doc)))

    for btype, obj in blocks:
        if btype != "p":
            continue
        p = obj
        txt = p.text.strip()
        sname = p.style.name or ""
        is_list = (p._p.pPr is not None and p._p.pPr.numPr is not None) or ("List" in sname)

        if any(k in sname for k in ("Source", "Code", "Verbatim", "Preformatted")):
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(4), Pt(4)
            p.paragraph_format.line_spacing = 1.05
            for r in p.runs:
                r.font.name = "Courier New"
                r.font.size = Pt(code_font_pt)
                r.font.color.rgb = RGBColor(0, 0, 0)
            continue

        if has_image(p):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(6), Pt(4)
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.keep_with_next = True
            continue

        if txt.startswith("Рисунок ") or txt.startswith("Figure "):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(2), Pt(8)
            p.paragraph_format.line_spacing = line_spacing
            for r in p.runs:
                r.font.name, r.font.size, r.font.italic, r.font.color.rgb = "Times New Roman", Pt(body_font_pt), False, RGBColor(0, 0, 0)
            continue

        if sname.startswith(("Heading", "Title", "Заголовок")):
            p.paragraph_format.line_spacing = line_spacing
            p.paragraph_format.keep_with_next = True
            if sname in ("Heading 1", "Title", "Заголовок 1"):
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.paragraph_format.first_line_indent = Cm(0)
                p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(0), Pt(12)
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                p.paragraph_format.first_line_indent = Cm(0)
                p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(10), Pt(6)
            for r in p.runs:
                r.font.name, r.font.size, r.font.bold, r.font.color.rgb = "Times New Roman", Pt(body_font_pt), True, RGBColor(0, 0, 0)
            continue

        if txt.startswith("Таблица ") or txt.startswith("Table "):
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.line_spacing = line_spacing
            p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(8), Pt(4)
            p.paragraph_format.keep_with_next = True
            for r in p.runs:
                r.font.name, r.font.size, r.font.bold, r.font.color.rgb = "Times New Roman", Pt(body_font_pt), False, RGBColor(0, 0, 0)
            continue

        p.paragraph_format.line_spacing = line_spacing
        p.paragraph_format.space_before, p.paragraph_format.space_after = Pt(0), Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        if not is_list:
            p.paragraph_format.first_line_indent = Cm(1.25)
        for r in p.runs:
            r.font.name, r.font.size, r.font.color.rgb = "Times New Roman", Pt(body_font_pt), RGBColor(0, 0, 0)

    for i, (btype, obj) in enumerate(blocks):
        if btype != "tbl":
            continue
        tbl = obj
        if not tbl.rows or not tbl.columns:
            continue
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_borders(tbl)
        apply_col_widths(tbl, compute_col_widths(tbl))

        nrows = len(tbl.rows)
        ncols = len(tbl.columns)
        total_chars = sum(len(c.text) for r in tbl.rows for c in r.cells)
        if nrows >= 18 or total_chars >= 1500 or ncols >= 7:
            tbl_font, tbl_ls, pad_v = Pt(10), 1.05, 32
        elif nrows >= 12 or total_chars >= 900 or ncols >= 6:
            tbl_font, tbl_ls, pad_v = Pt(11), 1.10, 42
        else:
            tbl_font, tbl_ls, pad_v = Pt(12), 1.15, 55
        set_cell_margins(tbl, top=pad_v, bottom=pad_v, left=75, right=75)

        seen_tc = set()
        for r_idx, row in enumerate(tbl.rows):
            trPr = row._tr.get_or_add_trPr()
            if trPr.find(qn("w:cantSplit")) is None:
                trPr.append(OxmlElement("w:cantSplit"))
            if r_idx == 0 and trPr.find(qn("w:tblHeader")) is None:
                trPr.append(OxmlElement("w:tblHeader"))

            keep_next_row = r_idx < nrows - 1
            for cell in row.cells:
                if cell._tc in seen_tc:
                    for cp in cell.paragraphs:
                        cp.paragraph_format.keep_with_next = keep_next_row
                    continue
                seen_tc.add(cell._tc)
                txt_cell = cell.text.strip()
                for cp in cell.paragraphs:
                    cp.paragraph_format.line_spacing = tbl_ls
                    cp.paragraph_format.first_line_indent = Cm(0)
                    cp.paragraph_format.space_before, cp.paragraph_format.space_after = Pt(1), Pt(1)
                    cp.paragraph_format.keep_with_next = keep_next_row
                    cp.paragraph_format.keep_together = True
                    if r_idx == 0 or (len(txt_cell) <= 14 and "\n" not in txt_cell):
                        cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    else:
                        cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
                    for r in cp.runs:
                        r.font.name, r.font.size, r.font.color.rgb = "Times New Roman", tbl_font, RGBColor(0, 0, 0)
                        if r_idx == 0:
                            r.font.bold = True

        if i > 0 and blocks[i - 1][0] == "p" and blocks[i - 1][1].text.strip().startswith(("Таблица ", "Table ")):
            blocks[i - 1][1].paragraph_format.keep_with_next = True

    doc.save(str(out_path))


def _safe_extract_zip(zip_path: Path, dest_dir: Path) -> None:
    dest_resolved = dest_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            if "__MACOSX/" in info.filename:
                continue
            target = (dest_resolved / info.filename).resolve()
            if dest_resolved not in target.parents:
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst)


OFFICE_EXTS = {
    ".docx", ".doc", ".docm", ".dotx", ".dotm",
    ".odt", ".fodt", ".rtf",
    ".pptx", ".ppt", ".pptm", ".odp",
    ".xlsx", ".xls", ".xlsm", ".ods", ".csv",
}

def _unpack_inputs(files: List[Tuple[str, bytes]], in_dir: Path) -> None:
    for fname, data in files:
        rel = _safe_rel_path(fname)
        if rel is None:
            continue
        target = (in_dir / rel).resolve()
        if in_dir.resolve() not in target.parents:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        if target.suffix.lower() == ".zip":
            _safe_extract_zip(target, target.parent)

def _run_libreoffice_pdf(soffice: str, lo_profile: Path, inputs: List[Path], out_dir: Path, timeout: int = 180):
    out_dir.mkdir(parents=True, exist_ok=True)
    return subprocess.run(
        [
            soffice,
            f"-env:UserInstallation={lo_profile.as_uri()}",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(out_dir),
            *[str(p) for p in inputs],
        ],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )

def build_gost_outputs(
    files: List[Tuple[str, bytes]],
    output_mode: str = "docx",
    strip_hr: bool = True,
    body_font_pt: float = 14.0,
    line_spacing: float = 1.5,
    code_font_pt: float = 10.0,
    max_img_cm: float = 15.5,
) -> Tuple[List[Tuple[str, bytes]], List[str]]:
    if not shutil.which("pandoc"):
        raise RuntimeError("pandoc не найден. Установи: sudo pacman -S --needed pandoc")
    if importlib.util.find_spec("docx") is None:
        raise RuntimeError("python-docx не установлен. Перезапусти start.sh или выполни .venv/bin/pip install -r requirements.txt")

    soffice = shutil.which("libreoffice") or shutil.which("soffice")
    if output_mode in ("pdf", "both") and not soffice:
        raise RuntimeError("LibreOffice не найден (нужен для PDF). Установи: sudo pacman -S --needed libreoffice-fresh")

    with tempfile.TemporaryDirectory(prefix="dotpilot_gost_") as td:
        root = Path(td)
        in_dir = root / "in"
        tmp_md_dir = root / "md_prep"
        docx_dir = root / "docx"
        pdf_dir = root / "pdf"
        lo_profile = root / "lo_profile"
        for d in (in_dir, tmp_md_dir, docx_dir, pdf_dir, lo_profile):
            d.mkdir(parents=True, exist_ok=True)

        _unpack_inputs(files, in_dir)

        md_files = sorted(
            (p for p in in_dir.rglob("*") if p.is_file() and p.suffix.lower() == ".md"),
            key=lambda p: _natural_key(p.name),
        )
        if not md_files:
            raise RuntimeError("Не найдено ни одного .md файла (для готовых .docx используй вкладку DOCX → PDF)")

        all_warnings: List[str] = []
        docx_paths: List[Path] = []
        used_stems: Dict[str, int] = {}

        for md in md_files:
            cnt = used_stems.get(md.stem, 0)
            used_stems[md.stem] = cnt + 1
            out_stem = f"{md.stem}_{cnt + 1}" if cnt > 0 else md.stem

            search_roots: List[Path] = []
            for r in (md.parent, in_dir, md.parent / "images", in_dir / "images"):
                if r.is_dir() and r not in search_roots:
                    search_roots.append(r)

            tmp_md, warnings = _prepare_markdown(md, tmp_md_dir, search_roots, in_dir, strip_hr)
            all_warnings.extend(warnings)

            out_docx = docx_dir / f"{out_stem}.docx"
            res = subprocess.run(
                [
                    "pandoc",
                    str(tmp_md),
                    "-f",
                    "markdown+pipe_tables+tex_math_dollars",
                    f"--resource-path={os.pathsep.join(str(r) for r in search_roots)}",
                    "-o",
                    str(out_docx),
                ],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=60,
            )
            if res.returncode != 0:
                raise RuntimeError(f"Ошибка pandoc для {md.name}: {res.stderr.strip()}")

            _format_gost_docx(
                out_docx,
                body_font_pt=body_font_pt,
                line_spacing=line_spacing,
                code_font_pt=code_font_pt,
                max_img_cm=max_img_cm,
            )
            docx_paths.append(out_docx)

        results: List[Tuple[str, bytes]] = []
        if output_mode in ("docx", "both"):
            for dp in docx_paths:
                results.append((dp.name, dp.read_bytes()))

        if output_mode in ("pdf", "both") and soffice and docx_paths:
            res = _run_libreoffice_pdf(soffice, lo_profile, docx_paths, pdf_dir, timeout=120)
            if res.returncode != 0:
                raise RuntimeError(f"Ошибка LibreOffice PDF: {res.stderr.strip() or res.stdout.strip()}")
            for dp in docx_paths:
                pdf_p = pdf_dir / f"{dp.stem}.pdf"
                if pdf_p.is_file() and pdf_p.stat().st_size > 0:
                    results.append((pdf_p.name, pdf_p.read_bytes()))
                else:
                    all_warnings.append(f"Не удалось собрать PDF: {dp.name}")

        return results, all_warnings

def convert_office_to_pdf(files: List[Tuple[str, bytes]]) -> Tuple[List[Tuple[str, bytes]], List[str]]:
    soffice = shutil.which("libreoffice") or shutil.which("soffice")
    if not soffice:
        raise RuntimeError("LibreOffice не найден. Установи: sudo pacman -S --needed libreoffice-fresh")

    with tempfile.TemporaryDirectory(prefix="dotpilot_office_") as td:
        root = Path(td)
        in_dir = root / "in"
        stage_dir = root / "stage"
        pdf_dir = root / "pdf"
        lo_profile = root / "lo_profile"
        for d in (in_dir, stage_dir, pdf_dir, lo_profile):
            d.mkdir(parents=True, exist_ok=True)

        _unpack_inputs(files, in_dir)

        src_docs = sorted(
            (p for p in in_dir.rglob("*") if p.is_file() and p.suffix.lower() in OFFICE_EXTS),
            key=lambda p: _natural_key(p.name),
        )
        if not src_docs:
            raise RuntimeError("Не найдено ни одного документа (.docx, .doc, .odt, .rtf, .pptx, .xlsx или .zip)")

        staged = []
        used_stems: Dict[str, int] = {}
        for doc in src_docs:
            cnt = used_stems.get(doc.stem, 0)
            used_stems[doc.stem] = cnt + 1
            out_stem = f"{doc.stem}_{cnt + 1}" if cnt > 0 else doc.stem
            dst = stage_dir / f"{out_stem}{doc.suffix.lower()}"
            shutil.copy2(doc, dst)
            staged.append((doc.name, out_stem, dst))

        res = _run_libreoffice_pdf(soffice, lo_profile, [x[2] for x in staged], pdf_dir, timeout=180)

        results: List[Tuple[str, bytes]] = []
        warnings: List[str] = []
        for orig_name, out_stem, _ in staged:
            pdf_p = pdf_dir / f"{out_stem}.pdf"
            if pdf_p.is_file() and pdf_p.stat().st_size > 0:
                results.append((f"{out_stem}.pdf", pdf_p.read_bytes()))
            else:
                warnings.append(f"Не удалось сконвертировать: {orig_name}")

        if not results:
            detail = res.stderr.strip() or res.stdout.strip() or "неизвестная ошибка LibreOffice"
            raise RuntimeError(f"Ошибка LibreOffice PDF: {detail}")

        return results, warnings

def load_zero246_palette(repo_dir: Path) -> dict:
    for rel in ("extras/zero-246/palette.json", "extras/total-black/palette.json"):
        p = repo_dir / rel
        if p.is_file():
            return json.loads(p.read_text(encoding="utf-8"))
    raise RuntimeError("palette.json не найден в папке dotfiles (extras/zero-246/palette.json)")

def _hex_to_srgb_arr(hex_list):
    import numpy as np
    rows = []
    for hx in hex_list:
        h = hx.lstrip("#")
        rows.append([int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0])
    return np.array(rows, dtype=np.float32)

def _srgb_to_oklab(rgb):
    import numpy as np
    lin = np.where(rgb <= 0.04045, rgb / 12.92, np.power(np.clip((rgb + 0.055) / 1.055, 0.0, 1.0), 2.4))
    r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]
    l = np.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    m = np.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    s = np.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    bv = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return np.stack((L, a, bv), axis=-1).astype(np.float32)

def _oklab_to_srgb(lab):
    import numpy as np
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bv = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    lin = np.clip(np.stack((r, g, bv), axis=-1), 0.0, 1.0)
    srgb = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.power(lin, 1.0 / 2.4) - 0.055)
    return np.clip(srgb, 0.0, 1.0).astype(np.float32)

def recolor_wallpaper(
    raw_bytes: bytes,
    pal: dict,
    mode: str = "smooth",
    preset: str = "cool",
    strength: float = 0.85,
    smoothness: float = 0.10,
    darkness: float = 0.0,
    preview: bool = False,
) -> Tuple[bytes, str, str]:
    import io, math
    try:
        import numpy as np
        from PIL import Image, ImageOps
    except ImportError:
        raise RuntimeError("Не установлены pillow / numpy. Перезапусти start.sh или выполни .venv/bin/pip install -r requirements.txt")

    if mode not in ("smooth", "duotone", "tint"):
        mode = "smooth"
    strength = max(0.0, min(1.0, float(strength)))
    sigma = max(0.03, min(0.28, float(smoothness)))
    darkness = max(-0.5, min(0.5, float(darkness)))

    s, tx, bl, ac = pal["surfaces"], pal["text"], pal["blue"], pal["accents"]

    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img = ImageOps.exif_transpose(img)
    except Exception:
        raise RuntimeError("Не удалось открыть изображение (поддерживаются PNG, JPG, WebP, BMP)")

    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (0, 0, 0, 255))
        img = Image.alpha_composite(bg, rgba).convert("RGB")
    else:
        img = img.convert("RGB")

    if preview:
        img.thumbnail((1100, 1100), Image.Resampling.LANCZOS)

    arr = np.asarray(img, dtype=np.float32) / 255.0
    h, w, _ = arr.shape
    flat_rgb = arr.reshape(-1, 3)
    out_rgb = np.empty_like(flat_rgb)

    if preset == "full":
        hexes = list(s.values()) + list(tx.values()) + list(bl.values()) + list(ac.values())
    else:
        cool_keys = ("cyan", "cyan_dim", "teal", "teal_dim", "indigo", "indigo_dim")
        hexes = list(s.values()) + list(tx.values()) + list(bl.values()) + [ac[k] for k in cool_keys if k in ac]
    pal_lab = _srgb_to_oklab(_hex_to_srgb_arr(list(dict.fromkeys(hexes))))

    ramp_hexes = [s["void"], s["mantle"], bl["soft"], bl["tint"], bl["button"], bl["primary"], bl["ice"], tx["text"]]
    ramp_lab = _srgb_to_oklab(_hex_to_srgb_arr(ramp_hexes))
    ramp_order = np.argsort(ramp_lab[:, 0])
    ramp_lab = ramp_lab[ramp_order]
    ramp_L = ramp_lab[:, 0]

    gamma = 2.0 ** (darkness * 2.0)
    inv_2s2 = 1.0 / (2.0 * sigma * sigma)
    anchor_rad = math.radians(float(pal.get("anchor_hue", 246.0)))
    ax, ay = math.cos(anchor_rad), math.sin(anchor_rad)

    chunk = 160_000
    for i in range(0, flat_rgb.shape[0], chunk):
        sl = flat_rgb[i : i + chunk]
        lab = _srgb_to_oklab(sl)
        orig_lab = lab.copy()

        if abs(darkness) > 1e-4:
            lab[:, 0] = np.power(np.clip(lab[:, 0], 0.0, 1.0), gamma)

        if mode == "smooth":
            diff = lab[:, None, :] - pal_lab[None, :, :]
            d2 = np.sum(diff * diff, axis=2)
            d2_min = np.min(d2, axis=1, keepdims=True)
            weights = np.exp(-(d2 - d2_min) * inv_2s2)
            weights /= np.sum(weights, axis=1, keepdims=True)
            mapped = weights @ pal_lab
        elif mode == "duotone":
            L = np.clip(lab[:, 0], 0.0, 1.0)
            mL = np.interp(L, ramp_L, ramp_lab[:, 0])
            ma = np.interp(L, ramp_L, ramp_lab[:, 1])
            mb = np.interp(L, ramp_L, ramp_lab[:, 2])
            mapped = np.stack((mL, ma, mb), axis=-1).astype(np.float32)
        else:
            L = np.clip(lab[:, 0], 0.0, 1.0)
            a_ch = lab[:, 1]
            b_ch = lab[:, 2]
            chroma = np.sqrt(a_ch * a_ch + b_ch * b_ch)
            mid_mask = 4.0 * L * (1.0 - L)
            t_c = np.clip(chroma * 0.72 + 0.018 * mid_mask, 0.0, 0.14)
            ma = a_ch * 0.22 + (t_c * ax) * 0.78
            mb = b_ch * 0.22 + (t_c * ay) * 0.78
            mapped = np.stack((L, ma, mb), axis=-1).astype(np.float32)

        blended = orig_lab * (1.0 - strength) + mapped * strength
        out_rgb[i : i + chunk] = _oklab_to_srgb(blended)

    out_arr = np.round(out_rgb.reshape(h, w, 3) * 255.0).astype(np.uint8)
    out_img = Image.fromarray(out_arr, mode="RGB")

    buf = io.BytesIO()
    if preview:
        out_img.save(buf, format="JPEG", quality=90)
        return buf.getvalue(), "image/jpeg", "jpg"
    out_img.save(buf, format="PNG", compress_level=4)
    return buf.getvalue(), "image/png", "png"


IMG_META_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}

def _parse_page_ranges(spec: str, total_pages: int) -> List[int]:
    s = (spec or "").strip().replace(";", ",").replace(" ", "")
    if not s:
        raise RuntimeError("Укажи страницы (например: 1-3, 5, 7-9)")
    idxs: List[int] = []
    for part in s.split(","):
        if not part:
            continue
        if "-" in part:
            a_str, b_str = part.split("-", 1)
            if (a_str and not a_str.isdigit()) or (b_str and not b_str.isdigit()):
                raise RuntimeError(f"Неверный диапазон страниц: {part}")
            a = max(1, int(a_str) if a_str else 1)
            b = min(total_pages, int(b_str) if b_str else total_pages)
            if a > b:
                raise RuntimeError(f"Неверный диапазон {part} (всего страниц: {total_pages})")
            idxs.extend(range(a - 1, b))
        elif part.isdigit():
            p = int(part)
            if 1 <= p <= total_pages:
                idxs.append(p - 1)
            else:
                raise RuntimeError(f"Страница {p} вне диапазона (всего страниц: {total_pages})")
        else:
            raise RuntimeError(f"Неверный номер страницы: {part}")
    if not idxs:
        raise RuntimeError(f"Не выбрано ни одной страницы (всего: {total_pages})")
    return idxs

def _strip_image_metadata(src: Path, dst: Path) -> None:
    import numpy as np
    from PIL import Image, ImageOps
    img = ImageOps.exif_transpose(Image.open(str(src)))
    if img.mode == "P":
        img = img.convert("RGBA" if "transparency" in img.info else "RGB")
    elif img.mode not in ("RGB", "RGBA", "L", "LA"):
        img = img.convert("RGB")
    clean = Image.fromarray(np.array(img), mode=img.mode)
    ext = src.suffix.lower()
    if ext in (".jpg", ".jpeg"):
        clean = clean.convert("RGB")
        clean.save(str(dst), format="JPEG", quality=95)
    elif ext == ".webp":
        clean.save(str(dst), format="WEBP", quality=95)
    elif ext == ".bmp":
        clean.convert("RGB").save(str(dst), format="BMP")
    else:
        clean.save(str(dst), format="PNG")

def _pdf_to_docx_one(pdf_path: Path, out_docx: Path, soffice: Optional[str], lo_profile: Path) -> Optional[str]:
    err_msg = None
    try:
        from pdf2docx import Converter
        cv = Converter(str(pdf_path))
        try:
            cv.convert(str(out_docx))
        finally:
            cv.close()
        if out_docx.is_file() and out_docx.stat().st_size > 0:
            return None
    except Exception as e:
        err_msg = str(e)

    if soffice:
        lo_out = out_docx.parent / "_lo_fb"
        lo_out.mkdir(parents=True, exist_ok=True)
        res = subprocess.run(
            [
                soffice,
                f"-env:UserInstallation={lo_profile.as_uri()}",
                "--headless",
                "--infilter=writer_pdf_import",
                "--convert-to",
                "docx",
                "--outdir",
                str(lo_out),
                str(pdf_path),
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
        )
        fb = lo_out / f"{pdf_path.stem}.docx"
        if res.returncode == 0 and fb.is_file() and fb.stat().st_size > 0:
            shutil.move(str(fb), str(out_docx))
            return f"{pdf_path.name}: использован запасной режим LibreOffice"
    raise RuntimeError(f"Не удалось конвертировать {pdf_path.name}: {err_msg or 'ошибка конвертера'}")

def convert_pdf_tools(
    files: List[Tuple[str, bytes]],
    action: str = "to_docx",
    pages: str = "",
    quality: str = "medium",
) -> Tuple[List[Tuple[str, bytes]], List[str]]:
    if action not in ("to_docx", "merge", "compress", "extract", "strip_meta"):
        raise RuntimeError("Неизвестная операция PDF")

    if action in ("merge", "compress", "extract", "strip_meta") and importlib.util.find_spec("pymupdf") is None:
        raise RuntimeError("PyMuPDF не установлен. Перезапусти start.sh")
    if action == "to_docx" and importlib.util.find_spec("pdf2docx") is None:
        raise RuntimeError("pdf2docx не установлен. Перезапусти start.sh")

    import pymupdf
    soffice = shutil.which("libreoffice") or shutil.which("soffice")

    with tempfile.TemporaryDirectory(prefix="dotpilot_pdf_") as td:
        root = Path(td)
        in_dir = root / "in"
        out_dir = root / "out"
        lo_profile = root / "lo_profile"
        for d in (in_dir, out_dir, lo_profile):
            d.mkdir(parents=True, exist_ok=True)

        ordered_paths: List[Path] = []
        for idx, (fname, data) in enumerate(files):
            rel = _safe_rel_path(fname)
            if rel is None:
                continue
            slot = in_dir / f"{idx:04d}"
            slot.mkdir(parents=True, exist_ok=True)
            target = (slot / rel.name).resolve()
            if slot.resolve() not in target.parents:
                continue
            target.write_bytes(data)
            if target.suffix.lower() == ".zip":
                ext_dir = slot / "zipped"
                ext_dir.mkdir(parents=True, exist_ok=True)
                _safe_extract_zip(target, ext_dir)
                inner = sorted((p for p in ext_dir.rglob("*") if p.is_file()), key=lambda p: _natural_key(p.name))
                ordered_paths.extend(inner)
            else:
                ordered_paths.append(target)

        pdf_inputs = [p for p in ordered_paths if p.suffix.lower() == ".pdf"]
        img_inputs = [p for p in ordered_paths if p.suffix.lower() in IMG_META_EXTS]

        if action == "strip_meta":
            if not pdf_inputs and not img_inputs:
                raise RuntimeError("Не найдено ни одного PDF или изображения (PNG/JPG/WebP/BMP)")
        else:
            if not pdf_inputs:
                raise RuntimeError("Не найдено ни одного PDF-файла")

        results: List[Tuple[str, bytes]] = []
        warnings: List[str] = []
        used_names: Dict[str, int] = {}

        def unique_name(stem: str, ext: str) -> str:
            key = f"{stem}{ext}".lower()
            cnt = used_names.get(key, 0)
            used_names[key] = cnt + 1
            return f"{stem}_{cnt + 1}{ext}" if cnt > 0 else f"{stem}{ext}"

        if action == "merge":
            if len(pdf_inputs) < 2:
                raise RuntimeError("Для склейки нужно минимум 2 PDF-файла")
            out_p = out_dir / "merged.pdf"
            merged = pymupdf.open()
            try:
                for p in pdf_inputs:
                    d = pymupdf.open(str(p))
                    try:
                        merged.insert_pdf(d)
                    finally:
                        d.close()
                merged.save(str(out_p), garbage=4, deflate=True)
            finally:
                merged.close()
            results.append(("merged.pdf", out_p.read_bytes()))
            return results, warnings

        if action == "to_docx":
            for p in pdf_inputs:
                oname = unique_name(p.stem, ".docx")
                op = out_dir / oname
                try:
                    w = _pdf_to_docx_one(p, op, soffice, lo_profile)
                    if w:
                        warnings.append(w)
                    results.append((oname, op.read_bytes()))
                except Exception as e:
                    warnings.append(str(e))
            if not results:
                raise RuntimeError("; ".join(warnings) or "Ошибка конвертации PDF → DOCX")
            return results, warnings

        if action == "compress":
            for p in pdf_inputs:
                oname = unique_name(f"{p.stem}_compressed", ".pdf")
                op = out_dir / oname
                orig_sz = p.stat().st_size
                doc = pymupdf.open(str(p))
                try:
                    if quality in ("medium", "strong"):
                        dpi_t = 120 if quality == "medium" else 85
                        dpi_th = 150 if quality == "medium" else 100
                        jq = 72 if quality == "medium" else 52
                        try:
                            doc.rewrite_images(
                                dpi_threshold=dpi_th, dpi_target=dpi_t, quality=jq,
                                lossy=True, lossless=True, color=True, gray=True,
                            )
                        except Exception:
                            pass
                    doc.save(str(op), garbage=4, deflate=True, clean=True)
                finally:
                    doc.close()
                new_sz = op.stat().st_size
                pct = round((1 - (new_sz / orig_sz)) * 100, 1) if orig_sz > 0 else 0.0
                warnings.append(f"{p.name}: {orig_sz // 1024} KB → {new_sz // 1024} KB ({pct:+}%)")
                results.append((oname, op.read_bytes()))
            return results, warnings

        if action == "extract":
            for p in pdf_inputs:
                doc = pymupdf.open(str(p))
                try:
                    idxs = _parse_page_ranges(pages, len(doc))
                    out_doc = pymupdf.open()
                    try:
                        for i in idxs:
                            out_doc.insert_pdf(doc, from_page=i, to_page=i)
                        oname = unique_name(f"{p.stem}_pages", ".pdf")
                        op = out_dir / oname
                        out_doc.save(str(op), garbage=4, deflate=True)
                    finally:
                        out_doc.close()
                finally:
                    doc.close()
                results.append((oname, op.read_bytes()))
            return results, warnings

        if action == "strip_meta":
            for p in pdf_inputs:
                oname = unique_name(f"{p.stem}_clean", ".pdf")
                op = out_dir / oname
                doc = pymupdf.open(str(p))
                try:
                    doc.set_metadata({})
                    try:
                        doc.del_xml_metadata()
                    except Exception:
                        pass
                    doc.save(str(op), garbage=4, deflate=True)
                finally:
                    doc.close()
                results.append((oname, op.read_bytes()))
            for p in img_inputs:
                oname = unique_name(f"{p.stem}_clean", p.suffix.lower())
                op = out_dir / oname
                _strip_image_metadata(p, op)
                results.append((oname, op.read_bytes()))
            return results, warnings

        return results, warnings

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

        md_files = sorted(
            (p for p in in_dir.rglob("*") if p.is_file() and p.suffix.lower() == ".md"),
            key=lambda p: _natural_key(p.name),
        )
        if not md_files:
            raise RuntimeError("Не найдено ни одного .md файла (добавь .md или .zip с .md внутри)")

        all_warnings: List[str] = []
        docx_paths: List[Path] = []
        used_stems: Dict[str, int] = {}

        for md in md_files:
            stem = md.stem
            cnt = used_stems.get(stem, 0)
            used_stems[stem] = cnt + 1
            out_stem = f"{stem}_{cnt + 1}" if cnt > 0 else stem

            search_roots = []
            for r in (md.parent, in_dir, md.parent / "images", in_dir / "images"):
                if r.is_dir() and r not in search_roots:
                    search_roots.append(r)

            tmp_md, warnings = _prepare_markdown(md, tmp_md_dir, search_roots, in_dir, strip_hr)
            all_warnings.extend(warnings)

            out_docx = docx_dir / f"{out_stem}.docx"
            res_path = os.pathsep.join(str(r) for r in search_roots)
            res = subprocess.run(
                [
                    "pandoc",
                    str(tmp_md),
                    "-f",
                    "markdown+pipe_tables+tex_math_dollars",
                    f"--resource-path={res_path}",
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

        pdf_paths: List[Path] = []
        if output_mode in ("pdf", "both") and soffice and docx_paths:
            res = subprocess.run(
                [
                    soffice,
                    f"-env:UserInstallation={lo_profile.as_uri()}",
                    "--headless",
                    "--convert-to",
                    "pdf",
                    "--outdir",
                    str(pdf_dir),
                    *[str(p) for p in docx_paths],
                ],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
            )
            if res.returncode != 0:
                raise RuntimeError(f"Ошибка LibreOffice PDF: {res.stderr.strip() or res.stdout.strip()}")
            for dp in docx_paths:
                pdf_p = pdf_dir / f"{dp.stem}.pdf"
                if pdf_p.is_file():
                    pdf_paths.append(pdf_p)

        results: List[Tuple[str, bytes]] = []
        if output_mode in ("docx", "both"):
            for dp in docx_paths:
                results.append((dp.name, dp.read_bytes()))
        if output_mode in ("pdf", "both"):
            for pp in pdf_paths:
                results.append((pp.name, pp.read_bytes()))

        return results, all_warnings

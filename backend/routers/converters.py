import io
import json
import re
import zipfile
from pathlib import Path
from typing import List, Optional, Tuple
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from backend import core
from backend.converters import (
    build_gost_outputs,
    clean_chat_content,
    convert_office_to_pdf,
    convert_pdf_tools,
    get_converter_status,
    load_zero246_palette,
    recolor_wallpaper,
)

router = APIRouter(tags=["converters"])

MAX_CHAT_BYTES = 50 * 1024 * 1024
MAX_WALLPAPER_BYTES = 40 * 1024 * 1024
MAX_BATCH_BYTES = 200 * 1024 * 1024

MEDIA_MAP = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".bmp": "image/bmp",
}

async def _read_uploads(
    files: List[UploadFile],
    rel_paths: Optional[str],
    default_name: str,
    max_bytes: int = MAX_BATCH_BYTES,
) -> List[Tuple[str, bytes]]:
    parsed_paths: List[str] = []
    if rel_paths:
        try:
            parsed_paths = json.loads(rel_paths)
        except Exception:
            parsed_paths = []

    loaded: List[Tuple[str, bytes]] = []
    total_size = 0
    for idx, uf in enumerate(files):
        data = await uf.read()
        total_size += len(data)
        if total_size > max_bytes:
            raise HTTPException(status_code=413, detail=f"Общий размер файлов превышает {max_bytes // (1024 * 1024)} МБ")
        rp = parsed_paths[idx] if idx < len(parsed_paths) and isinstance(parsed_paths[idx], str) else (uf.filename or default_name)
        loaded.append((rp, data))
    return loaded

def _file_or_zip_response(results: List[Tuple[str, bytes]], zip_name: str, warnings: List[str]) -> Response:
    warn_hdr = quote(json.dumps(warnings, ensure_ascii=False), safe="")
    if len(results) == 1:
        out_name, out_bytes = results[0]
        ext = Path(out_name).suffix.lower()
        return Response(
            content=out_bytes,
            media_type=MEDIA_MAP.get(ext, "application/octet-stream"),
            headers={"Content-Disposition": core.content_disposition(out_name), "X-Dotpilot-Warnings": warn_hdr},
        )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in results:
            zf.writestr(name, data)
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": core.content_disposition(zip_name), "X-Dotpilot-Warnings": warn_hdr},
    )

@router.get("/api/converters/status")
def api_converters_status():
    return get_converter_status()

@router.post("/api/convert/chat/preview")
async def api_convert_chat_preview(
    file: UploadFile = File(...),
    fmt: str = Form("auto"),
    strip_thoughts: bool = Form(True),
    include_system: bool = Form(False),
    chunk_kb: int = Form(400),
):
    raw = await file.read()
    if len(raw) > MAX_CHAT_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 50 МБ")
    res = clean_chat_content(raw, fmt=fmt, strip_thoughts=strip_thoughts, include_system=include_system, chunk_kb=chunk_kb)
    res.pop("full_text", None)
    res.pop("parts", None)
    return res

@router.post("/api/convert/chat/download")
async def api_convert_chat_download(
    file: UploadFile = File(...),
    fmt: str = Form("auto"),
    strip_thoughts: bool = Form(True),
    include_system: bool = Form(False),
    chunk_kb: int = Form(400),
):
    raw = await file.read()
    if len(raw) > MAX_CHAT_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 50 МБ")
    res = clean_chat_content(raw, fmt=fmt, strip_thoughts=strip_thoughts, include_system=include_system, chunk_kb=chunk_kb)
    stem = re.sub(r'[\\/:*?"<>|]+', "_", Path(file.filename or "chat").stem).strip() or "chat"

    if res["parts_count"] <= 1:
        out_name = f"{stem}_clean.txt"
        core.log_action("CONV_CHAT", f"{file.filename} ({res['format_label']}) -> {out_name} (-{res['saved_pct']}%)")
        return Response(
            content=res["full_text"].encode("utf-8"),
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": core.content_disposition(out_name)},
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("full_clean.txt", res["full_text"].encode("utf-8"))
        for idx, part in enumerate(res["parts"], 1):
            zf.writestr(f"part_{idx}.txt", part.encode("utf-8"))
    out_name = f"{stem}_clean_{res['parts_count']}parts.zip"
    core.log_action("CONV_CHAT", f"{file.filename} ({res['format_label']}) -> {res['parts_count']} частей (-{res['saved_pct']}%)")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": core.content_disposition(out_name)},
    )

@router.post("/api/convert/md/download")
async def api_convert_md_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
    output_mode: str = Form("docx"),
    strip_hr: bool = Form(True),
    body_font_pt: float = Form(14.0),
    line_spacing: float = Form(1.5),
    code_font_pt: float = Form(10.0),
    max_img_cm: float = Form(15.5),
):
    if output_mode not in ("docx", "pdf", "both"):
        raise HTTPException(status_code=400, detail="Неверный формат вывода")
    loaded = await _read_uploads(files, rel_paths, "document.md")
    try:
        results, warnings = build_gost_outputs(
            loaded,
            output_mode=output_mode,
            strip_hr=strip_hr,
            body_font_pt=max(9.0, min(18.0, body_font_pt)),
            line_spacing=max(1.0, min(2.0, line_spacing)),
            code_font_pt=max(7.0, min(14.0, code_font_pt)),
            max_img_cm=max(6.0, min(16.5, max_img_cm)),
        )
    except RuntimeError as e:
        core.log_action("CONV_MD", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))
    core.log_action("CONV_MD", f"Собрано файлов: {len(results)}")
    return _file_or_zip_response(results, "gost_documents.zip", warnings)

@router.post("/api/convert/office/download")
async def api_convert_office_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
):
    loaded = await _read_uploads(files, rel_paths, "document.docx")
    try:
        results, warnings = convert_office_to_pdf(loaded)
    except RuntimeError as e:
        core.log_action("CONV_PDF", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))
    core.log_action("CONV_PDF", f"Пакетная конвертация в PDF: {len(results)} файл.")
    return _file_or_zip_response(results, f"converted_pdfs_{len(results)}.zip", warnings)

@router.post("/api/convert/wallpaper/preview")
async def api_convert_wallpaper_preview(
    file: UploadFile = File(...),
    mode: str = Form("smooth"),
    preset: str = Form("cool"),
    strength: float = Form(0.85),
    smoothness: float = Form(0.10),
    darkness: float = Form(0.0),
):
    raw = await file.read()
    if len(raw) > MAX_WALLPAPER_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 40 МБ")
    try:
        pal = load_zero246_palette(core.get_repo_dir())
        out_bytes, media, _ = recolor_wallpaper(
            raw, pal, mode=mode, preset=preset,
            strength=strength, smoothness=smoothness, darkness=darkness, preview=True,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return Response(content=out_bytes, media_type=media)

@router.post("/api/convert/wallpaper/download")
async def api_convert_wallpaper_download(
    file: UploadFile = File(...),
    mode: str = Form("smooth"),
    preset: str = Form("cool"),
    strength: float = Form(0.85),
    smoothness: float = Form(0.10),
    darkness: float = Form(0.0),
):
    raw = await file.read()
    if len(raw) > MAX_WALLPAPER_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 40 МБ")
    try:
        pal = load_zero246_palette(core.get_repo_dir())
        out_bytes, media, ext = recolor_wallpaper(
            raw, pal, mode=mode, preset=preset,
            strength=strength, smoothness=smoothness, darkness=darkness, preview=False,
        )
    except RuntimeError as e:
        core.log_action("CONV_WP", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))
    stem = re.sub(r'[\\/:*?"<>|]+', "_", Path(file.filename or "wallpaper").stem).strip() or "wallpaper"
    out_name = f"{stem}_zero246.{ext}"
    core.log_action("CONV_WP", f"{file.filename} ({mode}/{preset}) -> {out_name}")
    return Response(
        content=out_bytes,
        media_type=media,
        headers={"Content-Disposition": core.content_disposition(out_name)},
    )

@router.post("/api/convert/pdf/download")
async def api_convert_pdf_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
    action: str = Form("to_docx"),
    pages: str = Form(""),
    quality: str = Form("medium"),
):
    loaded = await _read_uploads(files, rel_paths, "file.pdf")
    try:
        results, warnings = convert_pdf_tools(loaded, action=action, pages=pages, quality=quality)
    except RuntimeError as e:
        core.log_action("PDF_TOOL", f"{action}: {e}", "error")
        raise HTTPException(status_code=400, detail=str(e))
    core.log_action("PDF_TOOL", f"{action}: {len(results)} файл.")
    return _file_or_zip_response(results, f"pdf_tools_{action}_{len(results)}.zip", warnings)

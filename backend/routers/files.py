import os
import shutil
import subprocess
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from backend import core

router = APIRouter(prefix="/api/files", tags=["files"])

SKIP_NAMES = {".git", "__pycache__", ".pytest_cache", ".venv"}
IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".svg"}
TERMINAL_CANDIDATES = ("kitty", "alacritty", "foot", "wezterm", "konsole", "gnome-terminal")

class OpenRequest(BaseModel):
    path: str = ""
    mode: str = "reveal"

class OpenModeRequest(BaseModel):
    mode: str = "reveal"

def _safe_uri(path: Path) -> str:
    return path.resolve().as_uri().replace(",", "%2C").replace("'", "%27")

def reveal_in_file_manager(target: Path) -> str:
    uri = _safe_uri(target)
    method = "ShowFolders" if target.is_dir() else "ShowItems"

    if shutil.which("dbus-send"):
        res = subprocess.run(
            [
                "dbus-send", "--session", "--print-reply",
                "--dest=org.freedesktop.FileManager1",
                "/org/freedesktop/FileManager1",
                f"org.freedesktop.FileManager1.{method}",
                f"array:string:{uri}",
                "string:",
            ],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            return f"FileManager1.{method}"

    if shutil.which("gdbus"):
        res = subprocess.run(
            [
                "gdbus", "call", "--session",
                "--dest", "org.freedesktop.FileManager1",
                "--object-path", "/org/freedesktop/FileManager1",
                "--method", f"org.freedesktop.FileManager1.{method}",
                f"['{uri}']",
                "",
            ],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            return f"gdbus.{method}"

    folder = target if target.is_dir() else target.parent
    if shutil.which("xdg-open"):
        subprocess.Popen(
            ["xdg-open", str(folder)],
            start_new_session=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return "xdg-open"
    raise RuntimeError("No file manager handler available")

def open_target(target: Path, mode: str) -> str:
    if mode == "reveal":
        return reveal_in_file_manager(target)
    if mode == "editor":
        editor = shutil.which("code") or shutil.which("xdg-open")
        if not editor:
            raise RuntimeError("No editor found")
        subprocess.Popen(
            [editor, str(target)],
            start_new_session=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return Path(editor).name
    if mode == "terminal":
        folder = target if target.is_dir() else target.parent
        env_term = os.environ.get("TERMINAL")
        candidates = (env_term, *TERMINAL_CANDIDATES) if env_term else TERMINAL_CANDIDATES
        term = next((shutil.which(c) for c in candidates if c and shutil.which(c)), None)
        if not term:
            raise RuntimeError("No terminal emulator found")
        subprocess.Popen(
            [term],
            cwd=str(folder),
            start_new_session=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return Path(term).name
    raise HTTPException(status_code=400, detail="Invalid open mode")

@router.get("/list")
def api_files_list(path: str = Query("")):
    repo = core.get_repo_dir().resolve()
    target = core.resolve_repo_file(path)
    if not target.is_dir():
        raise HTTPException(status_code=404, detail="Directory not found")

    rel_cur = "" if target == repo else target.relative_to(repo).as_posix()
    parent = None
    if target != repo:
        p = target.parent
        parent = "" if p == repo else p.relative_to(repo).as_posix()

    entries = []
    for item in target.iterdir():
        if item.name in SKIP_NAMES:
            continue
        is_dir = item.is_dir()
        rel = item.relative_to(repo).as_posix()
        entries.append({
            "name": item.name,
            "path": rel,
            "is_dir": is_dir,
            "size": 0 if is_dir else item.stat().st_size,
            "is_image": (not is_dir) and (item.suffix.lower() in IMG_EXTS),
        })
    entries.sort(key=lambda e: (not e["is_dir"], e["name"].lower()))
    return {"path": rel_cur, "parent": parent, "entries": entries}

@router.get("/read")
def api_files_read(path: str = Query(...)):
    target = core.resolve_repo_file(path)
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    size = target.stat().st_size
    ext = target.suffix.lower()
    is_image = ext in IMG_EXTS
    if is_image and ext != ".svg":
        return {"path": path, "size": size, "is_image": True, "binary": True, "content": ""}
    if size > 512_000:
        return {"path": path, "size": size, "is_image": is_image, "binary": True, "content": ""}
    raw = target.read_bytes()
    if b"\x00" in raw[:1024]:
        return {"path": path, "size": size, "is_image": is_image, "binary": True, "content": ""}
    text = raw.decode("utf-8", errors="replace")[:200_000]
    return {"path": path, "size": size, "is_image": is_image, "binary": False, "content": text}

@router.post("/open")
def api_files_open(req: OpenRequest):
    target = core.resolve_repo_file(req.path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="Path not found")
    try:
        method = open_target(target, req.mode)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    core.log_action("FILE_OPEN", f"{req.mode}: {req.path or '.'} ({method})")
    return {"ok": True, "method": method}

@router.post("/open-tracked/{item_id}")
def api_files_open_tracked(item_id: int, req: OpenModeRequest):
    conn = core.get_db()
    try:
        row = conn.execute("SELECT name, local_path FROM tracked_configs WHERE id = ?", (item_id,)).fetchone()
    finally:
        conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Tracked item not found")
    target = Path(row["local_path"]).expanduser()
    if not target.exists():
        if target.parent.exists():
            target = target.parent
        else:
            raise HTTPException(status_code=404, detail="Local path does not exist")
    try:
        method = open_target(target, req.mode)
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    core.log_action("FILE_OPEN", f"{req.mode}: {row['name']} ({method})")
    return {"ok": True, "method": method}

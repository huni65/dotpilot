from datetime import datetime
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

from backend import core

router = APIRouter(tags=["tracking"])

class TrackedCreate(BaseModel):
    name: str
    local_path: str
    repo_path: str
    category: str = "System"
    note: str = ""

@router.get("/api/tracked")
def api_get_tracked():
    conn = core.get_db()
    try:
        rows = conn.execute("SELECT * FROM tracked_configs ORDER BY category, id").fetchall()
        items = []
        for r in rows:
            item = dict(r)
            lp = Path(item["local_path"]).expanduser()
            item["exists_local"] = lp.exists()
            item["is_symlink"] = lp.is_symlink()
            items.append(item)
        return {"items": items}
    finally:
        conn.close()

@router.post("/api/tracked")
def api_add_tracked(req: TrackedCreate):
    conn = core.get_db()
    try:
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO tracked_configs (name, local_path, repo_path, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (req.name.strip(), req.local_path.strip(), req.repo_path.strip(), req.category.strip(), req.note.strip(), now),
        )
        conn.commit()
    finally:
        conn.close()
    core.log_action("TRACK_ADD", f"Добавлен конфиг '{req.name}' в БД")
    return {"ok": True}

@router.delete("/api/tracked/{item_id}")
def api_delete_tracked(item_id: int):
    conn = core.get_db()
    try:
        conn.execute("DELETE FROM tracked_configs WHERE id = ?", (item_id,))
        conn.commit()
    finally:
        conn.close()
    core.log_action("TRACK_DEL", f"Удалена запись #{item_id} из отслеживаемых")
    return {"ok": True}

@router.get("/api/history")
def api_history():
    conn = core.get_db()
    try:
        rows = conn.execute("SELECT * FROM history ORDER BY id DESC LIMIT 40").fetchall()
        return {"items": [dict(r) for r in rows]}
    finally:
        conn.close()

@router.delete("/api/history")
def api_clear_history():
    conn = core.get_db()
    try:
        conn.execute("DELETE FROM history")
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}

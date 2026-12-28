import hmac
import os
import re
import secrets
import sqlite3
import subprocess
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from urllib.parse import quote

from fastapi import HTTPException

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
DB_PATH = BASE_DIR / "dotpilot.db"
DEFAULT_REPO = Path.home() / ".local" / "share" / "dotfiles"

SECRET_PATTERNS = [
    (
        "API Key / Token / Password",
        re.compile(r'(?i)\b(api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|password|passwd|private[_-]?key)\s*[:=]\s*["\']?[^\s"\']{4,}'),
    ),
    ("Private Key Block", re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----')),
    ("VPN / Subscription URI", re.compile(r'\b(happ://crypt[^\s"\']*|(?:vless|vmess|trojan)://[^\s"\']+)')),
    ("HWID Identifier", re.compile(r'(?i)\bhwid\s*[:=]\s*["\']?[A-Za-z0-9_-]{6,}')),
]

STOW_TARGETS = [
    ("zsh", [".zshrc", ".p10k.zsh"]),
    ("kitty", [".config/kitty"]),
    ("fastfetch", [".config/fastfetch"]),
    ("micro", [".config/micro/settings.json", ".config/micro"]),
    ("wallpapers", ["Pictures/Wallaper"]),
    ("kwallet", [".config/kwalletrc"]),
    ("nano", [".nanorc"]),
    ("helium", [".config/helium-flags.conf"]),
]

SEED_TRACKED = [
    ("Zsh + Powerlevel10k", "~/.zshrc", "common/zsh/.zshrc", "Shell", "Main shell config and aliases"),
    ("Kitty Terminal", "~/.config/kitty/kitty.conf", "common/kitty/.config/kitty/kitty.conf", "Terminal", "Base terminal config + theme.conf"),
    ("Zero 246 Palette", "~/.config/kitty/theme.conf", "extras/zero-246/kitty-theme.conf", "Theme", "Palette #000000 + #299ff4"),
    ("Fastfetch", "~/.config/fastfetch/config.jsonc", "common/fastfetch/.config/fastfetch/config.jsonc", "Terminal", "Compact system info config"),
    ("LibreWolf Overrides", "~/.config/librewolf/librewolf/librewolf.overrides.cfg", "common/librewolf/librewolf.overrides.cfg", "Browser", "RFP & QUIC disabled, BetterFox tweaks"),
    ("Helium Flags", "~/.config/helium-flags.conf", "common/helium/.config/helium-flags.conf", "Browser", "Wayland and QUIC disabled"),
    ("zapret2 Strategy", "/opt/zapret2/config", "extras/zapret2/strategy.conf", "System", "Personal DPI bypass strategy"),
    ("Installer Script", "~/.local/share/dotfiles/install.sh", "install.sh", "System", "Main installer for desktop and laptop"),
]

def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db() -> None:
    conn = get_db()
    try:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tracked_configs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                local_path TEXT NOT NULL,
                repo_path TEXT NOT NULL,
                category TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                details TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
        """)
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("repo_path", str(DEFAULT_REPO)),
        )
        count = conn.execute("SELECT COUNT(*) FROM tracked_configs").fetchone()[0]
        if count == 0:
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            for name, lpath, rpath, cat, note in SEED_TRACKED:
                conn.execute(
                    "INSERT INTO tracked_configs (name, local_path, repo_path, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (name, lpath, rpath, cat, note, now),
                )
            conn.execute(
                "INSERT INTO history (action, details, status, created_at) VALUES (?, ?, ?, ?)",
                ("INIT", "DotPilot database initialized", "ok", now),
            )
        conn.commit()
    finally:
        conn.close()

def log_action(action: str, details: str, status: str = "ok") -> None:
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO history (action, details, status, created_at) VALUES (?, ?, ?, ?)",
            (action, details, status, datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
        )
        conn.commit()
    finally:
        conn.close()

def get_repo_dir() -> Path:
    conn = get_db()
    try:
        row = conn.execute("SELECT value FROM settings WHERE key = 'repo_path'").fetchone()
        return Path(row["value"]).expanduser() if row else DEFAULT_REPO
    finally:
        conn.close()

def resolve_repo_file(rel_path: str) -> Path:
    base = get_repo_dir().resolve()
    target = (base / rel_path).resolve()
    if target != base and base not in target.parents:
        raise HTTPException(status_code=400, detail="Invalid file path")
    return target

def content_disposition(filename: str) -> str:
    ascii_fallback = re.sub(r"[^A-Za-z0-9._-]+", "_", filename).strip("_") or "download"
    encoded = quote(filename, safe="")
    return f'attachment; filename="{ascii_fallback}"; filename*=UTF-8\'\'{encoded}'

def run_cmd(cmd: List[str], cwd: Optional[Path] = None, timeout: int = 25) -> dict:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    try:
        res = subprocess.run(
            cmd,
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            env=env,
        )
        return {"code": res.returncode, "out": res.stdout, "err": res.stderr}
    except FileNotFoundError:
        return {"code": 127, "out": "", "err": f"Command not found: {cmd[0]}"}
    except subprocess.TimeoutExpired:
        return {"code": 124, "out": "", "err": "Command timed out"}

def parse_git_status(repo: Path) -> List[dict]:
    res = run_cmd(["git", "status", "--porcelain=v1", "-z", "-uall"], cwd=repo)
    if res["code"] != 0:
        return []
    entries = res["out"].split("\0")
    items = []
    i = 0
    while i < len(entries):
        entry = entries[i]
        if not entry:
            i += 1
            continue
        xy = entry[:2]
        path = entry[3:]
        i += 2 if (xy[0] in ("R", "C") or xy[1] in ("R", "C")) else 1
        if xy == "??":
            kind = "untracked"
        elif "D" in xy:
            kind = "deleted"
        elif "A" in xy:
            kind = "added"
        else:
            kind = "modified"
        items.append({"code": xy, "path": path, "kind": kind})
    return items

def scan_file_secrets(files: List[str]) -> List[dict]:
    warnings = []
    for rel in files:
        try:
            target = resolve_repo_file(rel)
        except HTTPException:
            continue
        if not target.is_file() or target.stat().st_size > 512_000:
            continue
        with open(target, "rb") as f:
            if b"\x00" in f.read(1024):
                continue
        text = target.read_text(encoding="utf-8", errors="replace")
        for idx, line in enumerate(text.splitlines(), start=1):
            for label, rx in SECRET_PATTERNS:
                if rx.search(line):
                    warnings.append({"file": rel, "line": idx, "type": label})
                    break
    return warnings


SESSION_TOKEN = os.environ.get("DOTPILOT_TOKEN") or secrets.token_urlsafe(32)

def get_csrf_token() -> str:
    return hmac.new(SESSION_TOKEN.encode("utf-8"), b"dotpilot-csrf", "sha256").hexdigest()

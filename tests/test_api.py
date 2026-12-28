import json

import pytest
from fastapi.routing import APIRoute, iter_route_contexts
from fastapi.testclient import TestClient

from backend import core
from backend.main import app

EXPECTED_ROUTES = {
    ("GET", "/"),
    ("GET", "/api/overview"),
    ("POST", "/api/settings/repo"),
    ("POST", "/api/scripts/check-syntax"),
    ("POST", "/api/theme/apply"),
    ("GET", "/api/git/status"),
    ("GET", "/api/git/diff"),
    ("GET", "/api/git/raw"),
    ("POST", "/api/git/check-secrets"),
    ("POST", "/api/git/push"),
    ("POST", "/api/git/pull"),
    ("GET", "/api/git/remote-status"),
    ("GET", "/api/converters/status"),
    ("POST", "/api/convert/chat/preview"),
    ("POST", "/api/convert/chat/download"),
    ("POST", "/api/convert/md/download"),
    ("POST", "/api/convert/office/download"),
    ("POST", "/api/convert/wallpaper/preview"),
    ("POST", "/api/convert/wallpaper/download"),
    ("POST", "/api/convert/pdf/download"),
    ("GET", "/api/packages"),
    ("POST", "/api/packages/add"),
    ("POST", "/api/packages/remove"),
    ("GET", "/api/tracked"),
    ("POST", "/api/tracked"),
    ("DELETE", "/api/tracked/{item_id}"),
    ("GET", "/api/history"),
    ("DELETE", "/api/history"),
    ("GET", "/api/files/list"),
    ("GET", "/api/files/read"),
    ("POST", "/api/files/open"),
    ("POST", "/api/files/open-tracked/{item_id}"),
}

@pytest.fixture
def isolated_client(tmp_path, monkeypatch):
    repo = tmp_path / "repo"
    (repo / ".git").mkdir(parents=True)
    (repo / "common").mkdir(parents=True)
    (repo / "assets").mkdir(parents=True)
    (repo / "assets" / "palette.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"></svg>', encoding="utf-8")
    (repo / "leak.txt").write_text('api_key = "supersecret123"\n', encoding="utf-8")

    db_file = tmp_path / "test.db"
    monkeypatch.setattr(core, "DB_PATH", db_file)
    monkeypatch.setattr(core, "DEFAULT_REPO", repo)
    core.init_db()
    client = TestClient(app)
    r = client.get(f"/?token={core.SESSION_TOKEN}", follow_redirects=True)
    assert r.status_code == 200
    client.headers["X-Dotpilot-Token"] = client.cookies.get("dotpilot_csrf", "")
    return client, repo

def test_all_32_routes_registered():
    actual = set()
    for ctx in iter_route_contexts(app.routes):
        r = getattr(ctx, "original_route", None) or getattr(ctx, "route", None)
        if isinstance(r, APIRoute):
            methods = getattr(ctx, "methods", None) or r.methods
            for m in methods:
                if m in ("GET", "POST", "DELETE", "PUT", "PATCH"):
                    actual.add((m, ctx.path))
    assert actual == EXPECTED_ROUTES

def test_index_served(isolated_client):
    client, _ = isolated_client
    r = client.get("/")
    assert r.status_code == 200

def test_path_traversal_blocked(isolated_client):
    client, _ = isolated_client
    assert client.get("/api/git/diff?path=../../etc/passwd").status_code == 400
    assert client.get("/api/git/raw?path=../../etc/passwd").status_code == 400

def test_svg_raw_sets_csp_sandbox(isolated_client):
    client, _ = isolated_client
    r = client.get("/api/git/raw?path=assets/palette.svg")
    assert r.status_code == 200
    assert "image/svg+xml" in r.headers["content-type"]
    assert "sandbox" in r.headers.get("content-security-policy", "")

def test_secret_scanner_detects_api_key(isolated_client):
    client, _ = isolated_client
    r = client.post("/api/git/check-secrets", json={"files": ["leak.txt"]})
    assert r.status_code == 200
    assert len(r.json()["warnings"]) == 1

def test_packages_add_and_remove(isolated_client):
    client, repo = isolated_client
    assert client.post("/api/packages/add", json={"package": "bad name;", "target": "common"}).status_code == 400
    assert client.post("/api/packages/add", json={"package": "btop", "target": "common"}).status_code == 200
    assert (repo / "common/packages-common.txt").read_text(encoding="utf-8") == "btop\n"
    assert client.post("/api/packages/remove", json={"package": "btop", "target": "common"}).status_code == 200
    assert (repo / "common/packages-common.txt").read_text(encoding="utf-8") == ""

def test_tracked_and_history_crud(isolated_client):
    client, _ = isolated_client
    assert client.post("/api/tracked", json={
        "name": "Demo", "local_path": "~/.zshrc", "repo_path": "common/zsh/.zshrc", "category": "Shell", "note": "n",
    }).status_code == 200
    items = client.get("/api/tracked").json()["items"]
    demo = next(x for x in items if x["name"] == "Demo")
    assert client.delete(f"/api/tracked/{demo['id']}").status_code == 200
    assert len(client.get("/api/history").json()["items"]) >= 1
    assert client.delete("/api/history").status_code == 200
    assert client.get("/api/history").json()["items"] == []

def test_chat_preview_endpoint(isolated_client):
    client, _ = isolated_client
    payload = json.dumps({"chunkedPrompt": {"chunks": [{"role": "user", "text": "Hello"}]}}).encode("utf-8")
    r = client.post("/api/convert/chat/preview", files={"file": ("chat.json", payload, "application/json")})
    assert r.status_code == 200
    assert r.json()["detected_format"] == "aistudio"


def test_files_list_read_and_traversal(isolated_client):
    client, _ = isolated_client
    r = client.get("/api/files/list")
    assert r.status_code == 200
    names = [e["name"] for e in r.json()["entries"]]
    assert ".git" not in names and "assets" in names and "leak.txt" in names

    rd = client.get("/api/files/read?path=leak.txt")
    assert rd.status_code == 200 and "api_key" in rd.json()["content"]

    assert client.get("/api/files/list?path=../../etc").status_code == 400
    assert client.get("/api/files/read?path=../../etc/passwd").status_code == 400
    assert client.post("/api/files/open", json={"path": "../../etc/passwd", "mode": "reveal"}).status_code == 400

def test_files_open_uses_filemanager1(isolated_client, monkeypatch):
    import subprocess

    from backend.routers import files as files_mod
    called = []
    monkeypatch.setattr(files_mod.shutil, "which", lambda name: "/usr/bin/dbus-send" if name == "dbus-send" else None)
    monkeypatch.setattr(subprocess, "run", lambda cmd, **kw: called.append(cmd) or subprocess.CompletedProcess(cmd, 0, "", ""))
    client, _ = isolated_client
    r = client.post("/api/files/open", json={"path": "assets/palette.svg", "mode": "reveal"})
    assert r.status_code == 200
    assert r.json()["method"] == "FileManager1.ShowItems"
    assert any("org.freedesktop.FileManager1.ShowItems" in x for x in called[0])


def test_static_es_modules_served(isolated_client):
    client, _ = isolated_client
    html = client.get("/")
    assert html.status_code == 200 and "/static/js/main.js" in html.text
    for mod in ("main", "state", "i18n", "ui", "overview", "git", "files", "converters", "packages", "tracking", "cmdk"):
        r = client.get(f"/static/js/{mod}.js")
        assert r.status_code == 200, f"{mod}.js missing"


def test_auth_csrf_and_dns_rebinding_protection(isolated_client):
    _, _ = isolated_client
    anon = TestClient(app)
    assert anon.get("/").status_code == 401
    assert anon.get("/?token=wrong").status_code == 401
    assert anon.get("/api/overview").status_code == 401
    assert anon.post("/api/theme/apply").status_code == 401

    authed, _ = isolated_client
    assert authed.get("/api/overview", headers={"Host": "evil.com"}).status_code == 403
    assert authed.post("/api/packages/add", json={"package": "btop", "target": "common"}, headers={"Origin": "https://evil.com"}).status_code == 403
    assert authed.post("/api/packages/add", json={"package": "btop", "target": "common"}, headers={"Origin": "null"}).status_code == 403

    no_csrf = TestClient(app)
    no_csrf.get(f"/?token={core.SESSION_TOKEN}", follow_redirects=True)
    assert no_csrf.post("/api/packages/add", json={"package": "btop", "target": "common"}).status_code == 403

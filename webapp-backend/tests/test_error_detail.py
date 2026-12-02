"""Error responses carry the app's own text, never system or exception detail (security review 2026-11-23)."""
import pytest

import app.routes
from desk_helpers import build_world, hdr


def test_db_health_failure_hides_the_error(client, monkeypatch):
    def broken():
        raise RuntimeError('could not connect to server at "db.internal" (10.0.0.5), port 5432, user "svc_hotdesk"')
    monkeypatch.setattr(app.routes, "get_engine", broken)
    r = client.get("/api/health/db")
    assert r.status_code == 503
    assert r.get_json() == {"status": "error", "database": "unavailable"}
    assert "db.internal" not in r.get_data(as_text=True)


@pytest.fixture()
def world(client, db, monkeypatch):
    return build_world(client, monkeypatch)


@pytest.mark.parametrize("arg", ["page", "page_size"])
def test_audit_page_args_use_the_apps_message(client, world, arg):
    r = client.get(f"/api/admin/audit?{arg}=abc", headers=hdr(world["tok"]["root"]))
    assert r.status_code == 400
    assert r.get_json()["fields"] == {"filters": f"{arg} must be a whole number"}
    assert "invalid literal" not in r.get_data(as_text=True)

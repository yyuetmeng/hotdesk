"""Access follows the account as it is now, not as it was at sign-in: a disabled, expired, deleted or demoted holder
loses access on the next request, a new secret ends older sign-ins, and an emailed link never switches a disabled account back on."""
import pytest
from flask_jwt_extended import decode_token

from app.auth.tokens import issue_token
from app.core.db import run_one, run_write
from creds import SECRET, change_body, hashed, new_secret, secret_body, sign_in


def _mk(username, role=1):
    return str(run_one(
        "insert into users (email, username, full_name, role_id, password_hash) "
        "values (:e, :u, 'U', :r, :p) returning id",
        {"e": f"{username}@x.com", "u": username, "r": role, "p": hashed(SECRET)})["id"])


def _hdr(client, username):
    return {"Authorization": f"Bearer {sign_in(client, username, SECRET).get_json()['token']}"}


OFF = ["is_active = false", "end_date = date '2020-01-01'", "start_date = date '2999-01-01'"]


@pytest.mark.parametrize("change", OFF)
def test_user_loses_access_at_once(client, db, change):
    uid = _mk("plain")
    h = _hdr(client, "plain")
    assert client.get("/api/auth/me", headers=h).status_code == 200
    run_write(f"update users set {change} where id = :i", {"i": uid})
    assert client.get("/api/auth/me", headers=h).status_code == 401
    assert client.get("/api/desk/floors", headers=h).status_code == 401


@pytest.mark.parametrize("change", OFF + ["role_id = 1"])
def test_admin_loses_admin_rights_at_once(client, db, change):
    uid = _mk("boss", role=2)
    h = _hdr(client, "boss")
    paths = ("/api/admin/users", "/api/admin/audit")     # one per guard: account managers, admins only
    assert [client.get(p, headers=h).status_code for p in paths] == [200, 200]
    run_write(f"update users set {change} where id = :i", {"i": uid})
    assert [client.get(p, headers=h).status_code for p in paths] == [403, 403]


def test_deleted_user_loses_access(client, db):
    uid = _mk("gone", role=2)
    h = _hdr(client, "gone")
    run_write("delete from users where id = :i", {"i": uid})
    assert client.get("/api/auth/me", headers=h).status_code == 401
    assert client.get("/api/admin/audit", headers=h).status_code == 403


@pytest.mark.parametrize("purpose", ["reset", "activate"])
def test_emailed_link_does_not_reenable_a_disabled_account(client, db, purpose):
    uid = _mk("off")
    raw = issue_token(uid, purpose, 1)
    run_write("update users set is_active = false where id = :i", {"i": uid})
    assert client.get(f"/api/auth/set-password/verify?token={raw}&purpose={purpose}").get_json() == {"valid": False}
    assert client.post("/api/auth/set-password", json=secret_body(new_secret(), token=raw)).status_code == 400
    assert run_one("select is_active from users where id = :i", {"i": uid})["is_active"] is False


def _me(client, headers):
    return client.get("/api/auth/me", headers=headers).status_code


def test_changing_the_secret_signs_out_other_devices_only(client, db):
    _mk("plain")
    here, there = _hdr(client, "plain"), _hdr(client, "plain")
    r = client.post("/api/auth/change-password", json=change_body(SECRET, new_secret()), headers=here)
    assert r.status_code == 200
    new = r.get_json()["token"]
    assert (_me(client, here), _me(client, there)) == (401, 401)
    assert _me(client, {"Authorization": f"Bearer {new}"}) == 200
    old = here["Authorization"].split()[1]
    assert abs(decode_token(new)["exp"] - decode_token(old)["exp"]) <= 2     # the sign-in is not extended


def test_emailed_reset_signs_out_every_device(client, db):
    uid = _mk("plain")
    h = _hdr(client, "plain")
    raw = issue_token(uid, "reset", 1)
    assert client.post("/api/auth/set-password", json=secret_body(new_secret(), token=raw)).status_code == 204
    assert _me(client, h) == 401


def test_admin_reset_signs_out_the_holder(client, db):
    uid = _mk("plain")
    _mk("boss", role=2)
    h, boss = _hdr(client, "plain"), _hdr(client, "boss")
    assert client.post(f"/api/admin/users/{uid}/password", json=secret_body(new_secret()), headers=boss).status_code == 204
    assert (_me(client, h), _me(client, boss)) == (401, 200)

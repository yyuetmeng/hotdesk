"""Pas policy (owner 2026-10-16), kept simple: at least 8 characters, with letters and numbers, and not a
well-known pas. Used wherever a pas is set (sign-up and reset links, change pas, admin-set, upload
default). The browser shows the same rules as you type (webapp-frontend/src/pasPolicy.js).

Well-known pas are never written in code or config: the database holds only SHA-256 hashes of them
(the common-hashes table, sql/0027). A pas is checked by hashing its forms the same way and looking up.
"""
import hashlib
import re

from sqlalchemy import text

from .orm import orm_session

MIN_LENGTH = 8
SWAPS = str.maketrans({"@": "a", "0": "o", "1": "l", "3": "e", "$": "s", "5": "s", "!": "i"})


def common_forms(pas: str) -> set[str]:
    """SHA-256 hex of the forms looked up: the lowercase pas, and that with symbols read as letters (p@ss -> pass)."""
    low = (pas or "").lower()
    return {hashlib.sha256(form.encode()).hexdigest() for form in (low, low.translate(SWAPS))}


def is_common(pas: str) -> bool:
    found = orm_session().execute(text("select 1 from common_password_hashes where sha256 = any(:h) limit 1"),
                                  {"h": sorted(common_forms(pas))}).first()
    return found is not None


def common_hashes() -> list[str]:
    return list(orm_session().execute(text("select sha256 from common_password_hashes order by sha256")).scalars())


def pas_problem(pas: str, username: str | None = None, email: str | None = None) -> str | None:
    """Why `pas` is not allowed, or None when it is fine."""
    pas = pas or ""
    if len(pas) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters."
    if not (re.search(r"[A-Za-z]", pas) and re.search(r"\d", pas)):
        return "Use both letters and numbers."
    if is_common(pas):
        return "That is a well-known password; choose something less easy to guess."
    names = {n.lower() for n in (username, (email or "").split("@")[0]) if n}
    if pas.lower() in names:
        return "Do not use your username or email as the password."
    return None

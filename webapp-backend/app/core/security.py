import hashlib
import hmac
import uuid
from functools import wraps

import jwt as _pyjwt
from flask import current_app, g
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, verify_jwt_in_request
from passlib.context import CryptContext

from .errors import error

_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_pas(plain: str) -> str:
    return _ctx.hash(plain)


def verify_pas(plain: str, hashed: str) -> bool:
    try:
        return _ctx.verify(plain, hashed)
    except ValueError:
        return False


def _pas_mark(user) -> str:
    """Changes whenever the account's pas does. Keyed, so a token reveals nothing about the stored hash."""
    key = current_app.config["JWT_SECRET_KEY"].encode()
    return hmac.new(key, (user.pas_hash or "").encode(), hashlib.sha256).hexdigest()[:32]


def sign_in_token(user, lifetime=None) -> str:
    """An access token for this account, valid until it expires or the account's pas changes."""
    return create_access_token(identity=str(user.id), expires_delta=lifetime, additional_claims={
        "role": user.role.name, "email": user.email, "pas_mark": _pas_mark(user)})


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            verify_jwt_in_request()
        except _pyjwt.ExpiredSignatureError:
            return error("token expired", 401)
        except _pyjwt.PyJWTError:
            return error("invalid token", 401)
        user = signed_in_user()
        if user is None or user.role.name != "admin":
            return error("admin required", 403)
        return fn(*args, **kwargs)

    return wrapper


def signed_in_user():
    """The token's account, or None unless it is active, today is within its access dates (null = open) and its pas is
    still the one the token was issued under. Read from the database on every request, so disabling or demoting
    someone, or a new pas, takes effect before their token expires. Call after verify_jwt_in_request()."""
    from app.core.auth_models import User   # imported here: the models import security
    from app.core.orm import orm_session
    from app.desk import rules
    try:
        user = orm_session().get(User, uuid.UUID(str(get_jwt_identity())))
    except ValueError:
        return None
    if user is None or not user.is_active:
        return None
    if not hmac.compare_digest(str(get_jwt().get("pas_mark", "")).encode(), _pas_mark(user).encode()):
        return None
    today = rules.local_today(rules.now())
    if (user.start_date and today < user.start_date) or (user.end_date and today > user.end_date):
        return None
    return user


def account_manager_required(fn):
    """Admins (no limit) or a user an admin has let manage accounts for some teams. Sets g.team_scope to None for an
    admin, else the set of team ids the holder manages, read from the database on every request."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        from app.core.team_scope import managed_ids   # imported here: team_scope pulls in models that import security
        try:
            verify_jwt_in_request()
        except _pyjwt.ExpiredSignatureError:
            return error("token expired", 401)
        except _pyjwt.PyJWTError:
            return error("invalid token", 401)
        user = signed_in_user()
        if user is None:
            return error("admin required", 403)
        if user.role.name == "admin":
            g.team_scope = None
        else:
            g.team_scope = managed_ids(get_jwt_identity())
            if not g.team_scope:
                return error("admin required", 403)
        return fn(*args, **kwargs)

    return wrapper

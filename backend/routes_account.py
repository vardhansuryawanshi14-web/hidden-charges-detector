"""DELETE /api/me: a signed-in user deletes their own account (Profile page, "Danger zone").

Order: (1) refuse if they are the last active admin, (2) delete their files in Storage (uploads, reports, avatar:
every file under "<user_id>/" in those buckets), (3) delete their analyses and documents in one transaction, which
also deletes extracted fields, chats and chat chunks (ON DELETE CASCADE), and write an audit-log row,
(4) delete the login itself with the service-role key (this also removes the profiles row).
Every step can be repeated, so if a later step fails the user can simply try again.
"""
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text

from backend.auth import User, get_current_user, log_admin_action
from src import config, storage
from src.db import engine

log = logging.getLogger("backend.account")
router = APIRouter(prefix="/api")
USER_BUCKETS = ("user-uploads", "reports", "avatars")


def other_active_admins(conn, user_id: str) -> int:
    """How many unblocked admins there are besides this user (admin rows locked, like the admin role change)."""
    admins = conn.execute(text("select id, is_blocked from public.profiles where role = 'admin' "
                               "order by id for update")).all()
    return sum(1 for a in admins if str(a.id) != user_id and not a.is_blocked)


def refuse_last_admin(conn, user: User) -> None:
    if user.role == "admin" and other_active_admins(conn, user.id) == 0:
        raise HTTPException(409, "You are the last admin. Make someone else an admin first.")


def delete_auth_user(user_id: str) -> None:
    """Remove the Supabase login (service-role key; backend only). A login that is already gone is fine."""
    key = config.SUPABASE_SERVICE_ROLE_KEY
    response = httpx.delete(f"{config.SUPABASE_URL}/auth/v1/admin/users/{user_id}", timeout=30,
                            headers={"apikey": key, "Authorization": f"Bearer {key}"})
    if response.status_code not in (200, 204, 404):
        log.error("Could not delete auth user %s: %s", user_id, response.status_code)
        raise HTTPException(502, "Your data was deleted but the login could not be removed. Please try again.")


@router.delete("/me", status_code=204)
def delete_account(user: User = Depends(get_current_user)) -> Response:
    """Delete the signed-in user's files, data and login."""
    with engine.begin() as conn:
        refuse_last_admin(conn, user)
        files = conn.execute(text("select bucket_id, name from storage.objects "
                                  "where bucket_id = any(:buckets) and name like :prefix"),
                             {"buckets": list(USER_BUCKETS), "prefix": f"{user.id}/%"}).all()

    failed = 0
    for bucket, name in files:
        try:
            storage.delete(bucket, name)
        except httpx.HTTPError as error:
            failed += 1
            log.error("Could not delete %s/%s: %s", bucket, name, error)
    if failed:
        raise HTTPException(502, "Some of your files could not be deleted. Your account was not deleted; please try again.")

    with engine.begin() as conn:
        refuse_last_admin(conn, user)   # checked again under the lock, in the transaction that deletes
        counts = conn.execute(text(
            "select (select count(*) from public.documents where user_id = :id) as documents, "
            "(select count(*) from public.analyses where user_id = :id) as analyses"),
            {"id": user.id}).mappings().one()
        conn.execute(text("delete from public.analyses where user_id = :id"), {"id": user.id})
        conn.execute(text("delete from public.documents where user_id = :id"), {"id": user.id})
        log_admin_action(conn, user, "account.delete", "user", user.id,
                         {"role": user.role, "files": len(files), **counts})

    delete_auth_user(user.id)
    log.info("Account %s deleted (%d files)", user.id, len(files))
    return Response(status_code=204)

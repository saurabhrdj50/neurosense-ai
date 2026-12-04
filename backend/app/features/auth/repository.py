import hashlib
import logging
from datetime import timedelta
from typing import Optional, List, Dict, Any

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from app.shared.repository import BaseRepository
from app.shared.security import hash_password, verify_password
from app.shared.db_orm import SessionLocal
from app.shared.models.user import User
from app.shared.time_utils import utc_now, utc_now_iso, parse_timestamp

logger = logging.getLogger(__name__)

# Account lockout settings
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15

# A real scrypt hash kept at module level so the unknown-username login path
# burns the same ~100ms of KDF time as a real password check (timing parity).
_DUMMY_HASH = hash_password('timing-equalizer-not-a-real-password')


class UserRepository(BaseRepository):
    """User persistence. Schema and demo seeding live in app.shared.bootstrap."""

    @staticmethod
    def _generate_storage_key_from_username(username: str, user_id: Optional[int] = None) -> str:
        """Generate an immutable, filesystem-safe storage key for a user."""
        safe = "".join(
            c if c.isalnum() or c in ('-', '_') else '_'
            for c in (username or 'unknown')
        ).strip('_').lower()
        if user_id is not None:
            return f"{user_id}_{safe}"
        return safe  # Will be updated with ID after commit

    # ---------------------------------------------------------------------- #
    # Basic lookups                                                            #
    # ---------------------------------------------------------------------- #

    def get_by_id(self, user_id: int) -> Optional[User]:
        with SessionLocal() as db:
            return db.query(User).filter(User.id == user_id).first()

    def get_by_username(self, username: str) -> Optional[User]:
        with SessionLocal() as db:
            return db.query(User).filter(User.username == username).first()

    def get_by_email(self, email: str) -> Optional[User]:
        normalized = (email or '').strip().lower()
        if not normalized:
            return None
        with SessionLocal() as db:
            return db.query(User).filter(func.lower(User.email) == normalized).first()

    def get_by_email_and_dob(self, email: str, date_of_birth: str) -> Optional[User]:
        with SessionLocal() as db:
            return db.query(User).filter(
                User.email == email,
                User.date_of_birth == date_of_birth
            ).first()

    # ---------------------------------------------------------------------- #
    # Authentication & lockout                                                 #
    # ---------------------------------------------------------------------- #

    def authenticate(self, username: str, password: str) -> Optional[User]:
        identifier = (username or '').strip()
        logger.debug("Authenticating user: %s", identifier)

        user = self.get_by_username(identifier)
        if user is None and '@' in identifier:
            user = self.get_by_email(identifier)

        if user is None:
            # Burn the same KDF time as a real check so unknown usernames are
            # not distinguishable from wrong passwords by response timing.
            verify_password(password, _DUMMY_HASH)
            logger.warning("Login failed: user '%s' not found", identifier)
            return None

        # Check account lock (locked_until is stored as aware-UTC ISO string)
        if user.locked_until:
            locked_until_dt = parse_timestamp(user.locked_until)
            now = utc_now()
            if locked_until_dt and now < locked_until_dt:
                remaining = locked_until_dt - now
                mins = int(remaining.total_seconds() / 60) + 1
                logger.warning("Account '%s' is locked until %s", user.username, user.locked_until)
                raise ValueError(
                    f"Account temporarily locked due to too many failed attempts. "
                    f"Try again in {mins} minute(s)."
                )
            else:
                self._reset_failed_attempts(user.id)
                user = self.get_by_id(user.id)  # refresh

        if not user.check_password(password):
            self._increment_failed_attempts(user.id)
            logger.warning("Login failed: invalid password for '%s'", user.username)
            return None

        self._on_login_success(user.id)
        logger.info("Login successful for user '%s'", user.username)
        return self.get_by_id(user.id)  # Refresh after updates block

    def _increment_failed_attempts(self, user_id: int) -> None:
        # Increment atomically at the SQL level: a read-modify-write from a
        # detached object lets concurrent failures all write the same count
        # and never reach the lockout threshold.
        with SessionLocal() as db:
            db.query(User).filter(User.id == user_id).update(
                {'failed_login_attempts': User.failed_login_attempts + 1}
            )
            db.commit()
            count = db.query(User.failed_login_attempts).filter(User.id == user_id).scalar()

        if count is not None and count >= MAX_FAILED_ATTEMPTS:
            locked_until = (utc_now() + timedelta(minutes=LOCKOUT_MINUTES)).isoformat()
            with SessionLocal() as db:
                db.query(User).filter(User.id == user_id).update({'locked_until': locked_until})
                db.commit()
            logger.warning("User id=%s locked until %s after %d failed attempts", user_id, locked_until, count)

    def _reset_failed_attempts(self, user_id: int) -> None:
        with SessionLocal() as db:
            db_user = db.query(User).filter(User.id == user_id).first()
            if db_user:
                db_user.failed_login_attempts = 0
                db_user.locked_until = None
                db.commit()

    def _on_login_success(self, user_id: int) -> None:
        with SessionLocal() as db:
            db_user = db.query(User).filter(User.id == user_id).first()
            if db_user:
                db_user.last_login = utc_now_iso()
                db_user.failed_login_attempts = 0
                db_user.locked_until = None
                db.commit()

    # ---------------------------------------------------------------------- #
    # Password reset (2-step token flow)                                       #
    # ---------------------------------------------------------------------- #

    def store_reset_token(self, user_id: int, token: str, expires_iso: str) -> None:
        token_hash = hash_password(token)
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.reset_token = token_hash
                user.reset_token_expires = expires_iso
                db.commit()

    def get_by_reset_token(self, token: str) -> Optional[User]:
        now = utc_now()
        matched = None
        with SessionLocal() as db:
            users = db.query(User).filter(
                User.reset_token.isnot(None)
            ).all()
            for user in users:
                if user.reset_token_expires:
                    exp = parse_timestamp(user.reset_token_expires)
                    if exp and exp < now:
                        # Purge expired tokens so the scan set stays small.
                        user.reset_token = None
                        user.reset_token_expires = None
                        continue
                if user.reset_token and verify_password(token, user.reset_token):
                    matched = user.id
                    break
            db.commit()
        if matched is None:
            return None
        # Return a detached copy via the standard lookup path.
        return self.get_by_id(matched)

    def clear_reset_token(self, user_id: int) -> None:
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.reset_token = None
                user.reset_token_expires = None
                user.reset_otp_hash = None
                user.reset_otp_expires = None
                user.reset_otp_attempts = 0
                db.commit()

    def store_reset_otp(self, user_id: int, email: str, otp: str, expires_iso: str) -> None:
        otp_hash = self._hash_verification_otp(email, otp)
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.reset_otp_hash = otp_hash
                user.reset_otp_expires = expires_iso
                user.reset_otp_attempts = 0
                db.commit()

    def verify_reset_otp(self, email: str, otp: str, max_attempts: int = 5) -> tuple:
        """Verify 6-digit password-reset OTP. Returns (status, user_or_None)."""
        clean_email = (email or '').strip()
        clean_otp = (otp or '').strip()
        if not clean_email or not clean_otp:
            return 'invalid', None

        now = utc_now()
        user_id = None
        with SessionLocal() as db:
            user = db.query(User).filter(User.email == clean_email).first()
            if not user or not user.reset_otp_hash:
                return 'invalid', None

            if user.reset_otp_expires:
                exp = parse_timestamp(user.reset_otp_expires)
                if exp and exp < now:
                    user.reset_otp_hash = None
                    user.reset_otp_expires = None
                    user.reset_otp_attempts = 0
                    db.commit()
                    return 'expired', None

            attempts = int(user.reset_otp_attempts or 0)
            if attempts >= max_attempts:
                user.reset_otp_hash = None
                user.reset_otp_expires = None
                db.commit()
                return 'locked', None

            expected_hash = self._hash_verification_otp(user.email, clean_otp)
            if expected_hash != user.reset_otp_hash:
                user.reset_otp_attempts = attempts + 1
                if user.reset_otp_attempts >= max_attempts:
                    user.reset_otp_hash = None
                    user.reset_otp_expires = None
                    db.commit()
                    return 'locked', None
                db.commit()
                return 'invalid', None

            user_id = user.id

        return 'ok', self.get_by_id(user_id)

    # ---------------------------------------------------------------------- #
    # Email verification (SHA-256 token flow)                                  #
    # ---------------------------------------------------------------------- #

    @staticmethod
    def _hash_verification_token(token: str) -> str:
        return hashlib.sha256((token or '').encode('utf-8')).hexdigest()

    def store_verification_token(self, user_id: int, token: str, expires_iso: str) -> None:
        token_hash = self._hash_verification_token(token)
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.verification_token = token_hash
                user.verification_token_expires = expires_iso
                db.commit()

    def verify_email_token(self, token: str) -> bool:
        clean = (token or '').strip()
        if not clean:
            return False
        token_hash = self._hash_verification_token(clean)
        now = utc_now()
        with SessionLocal() as db:
            user = db.query(User).filter(User.verification_token == token_hash).first()
            if not user:
                return False
            if user.verification_token_expires:
                exp = parse_timestamp(user.verification_token_expires)
                if exp and exp < now:
                    user.verification_token = None
                    user.verification_token_expires = None
                    db.commit()
                    return False
            user.email_verified = True
            user.verification_token = None
            user.verification_token_expires = None
            user.verification_otp_hash = None
            user.verification_otp_expires = None
            user.verification_otp_attempts = 0
            db.commit()
            return True

    @staticmethod
    def _hash_verification_otp(email: str, otp: str) -> str:
        payload = f"{(email or '').strip().lower()}:{(otp or '').strip()}"
        return hashlib.sha256(payload.encode('utf-8')).hexdigest()

    def store_verification_otp(self, user_id: int, email: str, otp: str, expires_iso: str) -> None:
        otp_hash = self._hash_verification_otp(email, otp)
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.verification_otp_hash = otp_hash
                user.verification_otp_expires = expires_iso
                user.verification_otp_attempts = 0
                db.commit()

    def verify_email_otp(self, email: str, otp: str, max_attempts: int = 5) -> str:
        """Verify 6-digit OTP for email. Returns 'ok', 'expired', 'locked', or 'invalid'."""
        clean_email = (email or '').strip()
        clean_otp = (otp or '').strip()
        if not clean_email or not clean_otp:
            return 'invalid'

        now = utc_now()
        with SessionLocal() as db:
            user = db.query(User).filter(User.email == clean_email).first()
            if not user or not user.verification_otp_hash:
                return 'invalid'

            if user.verification_otp_expires:
                exp = parse_timestamp(user.verification_otp_expires)
                if exp and exp < now:
                    user.verification_otp_hash = None
                    user.verification_otp_expires = None
                    user.verification_otp_attempts = 0
                    db.commit()
                    return 'expired'

            attempts = int(user.verification_otp_attempts or 0)
            if attempts >= max_attempts:
                user.verification_otp_hash = None
                user.verification_otp_expires = None
                db.commit()
                return 'locked'

            expected_hash = self._hash_verification_otp(user.email, clean_otp)
            if expected_hash != user.verification_otp_hash:
                user.verification_otp_attempts = attempts + 1
                if user.verification_otp_attempts >= max_attempts:
                    user.verification_otp_hash = None
                    user.verification_otp_expires = None
                    db.commit()
                    return 'locked'
                db.commit()
                return 'invalid'

            user.email_verified = True
            user.verification_token = None
            user.verification_token_expires = None
            user.verification_otp_hash = None
            user.verification_otp_expires = None
            user.verification_otp_attempts = 0
            db.commit()
            return 'ok'

    # ---------------------------------------------------------------------- #
    # Password change                                                          #
    # ---------------------------------------------------------------------- #

    def reset_password(self, user_id: int, new_password: str) -> bool:
        with SessionLocal() as db:
            user = db.query(User).filter(User.id == user_id).first()
            if user:
                user.password_hash = hash_password(new_password)
                db.commit()
                return True
        return False

    # ---------------------------------------------------------------------- #
    # CRUD                                                                     #
    # ---------------------------------------------------------------------- #

    def create(
        self,
        username: str,
        email: str,
        password: str,
        role: str = 'doctor',
        full_name: str = '',
        date_of_birth: str = '',
        hospital: str = '',
        email_verified: bool = True,
    ) -> Dict[str, Any]:
        with SessionLocal() as db:
            try:
                user = User(
                    username=username,
                    email=email,
                    password_hash=hash_password(password),
                    role=role,
                    full_name=full_name,
                    date_of_birth=date_of_birth,
                    hospital=hospital,
                    email_verified=email_verified,
                )
                db.add(user)
                db.flush()  # Populate user.id before commit
                # Set the canonical storage_key using the real ID
                user.storage_key = f"{user.id}_{self._generate_storage_key_from_username(username)}"
                db.commit()
                db.refresh(user)
                logger.info("Created user '%s' with role '%s' storage_key='%s'",
                            username, role, user.storage_key)
                return {'success': True, 'user_id': user.id}
            except IntegrityError:
                db.rollback()
                logger.error("Failed to create user '%s': duplicate", username)
                return {'success': False, 'message': 'Username or email already exists'}

    def get_all(self) -> List[User]:
        with SessionLocal() as db:
            return db.query(User).order_by(User.username).all()

    def delete(self, user_id: int, session=None, conn=None) -> int:
        # `conn` is a legacy no-op parameter kept for call-site compatibility;
        # pass `session` (from db_orm.session_scope) for transactional deletes.
        if session is not None:
            deleted = session.query(User).filter(User.id == user_id).delete()
            return deleted
        with SessionLocal() as db:
            deleted = db.query(User).filter(User.id == user_id).delete()
            if deleted:
                db.commit()
                return deleted
        return 0

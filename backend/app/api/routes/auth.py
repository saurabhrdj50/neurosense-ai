"""Auth router — byte-compatible port of features/auth/routes.py (Flask).

Routes are sync ``def`` (password hashing and DB work block — they belong in
the threadpool); bodies are parsed by async dependencies so the event loop
never blocks.
"""
import logging
import secrets
import threading
from datetime import timedelta
from typing import Any, Dict

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from app.api.parsing import parse_json_or_form
from app.api.ratelimit import limiter
from app.config.settings import Config
from app.features.auth.schemas import (
    LoginSchema, RegisterSchema, ForgotPasswordSchema, ResetPasswordSchema
)
from app.features.auth.repository import UserRepository
from app.shared.time_utils import utc_now

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/api/auth', tags=['auth'])

FORM_ALL_FIELDS = ('username', 'email', 'password', 'full_name', 'date_of_birth',
                   'hospital', 'token', 'new_password')


def _request_frontend_origin(request: Request) -> str | None:
    """Resolve the caller's frontend origin for verification links (falls back to FRONTEND_URL)."""
    origin = (request.headers.get('origin') or '').strip().rstrip('/')
    if origin.startswith(('http://', 'https://')):
        return origin
    return None


def _set_session_user(request: Request, user) -> None:
    request.session['user_id'] = user.id


async def _login_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('username', 'email', 'password'))


async def _register_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(
        request, ('username', 'email', 'password', 'full_name', 'date_of_birth', 'hospital'))


async def _forgot_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('email', 'date_of_birth'))


async def _reset_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('token', 'email', 'otp', 'new_password'))


async def _verify_email_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('token',))


async def _verify_otp_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('email', 'otp'))


async def _resend_verification_body(request: Request) -> Dict[str, Any]:
    return await parse_json_or_form(request, ('email',))


@router.post('/login')
@limiter.limit("10/minute")
def login(request: Request, data: Dict = Depends(_login_body)):
    logger.debug("Login attempt for: %s", data.get('username') or data.get('email'))

    try:
        validated = LoginSchema.validate(data)
    except ValueError as e:
        logger.warning("Login validation failed: %s", e)
        return JSONResponse({'success': False, 'message': str(e)}, status_code=400)

    try:
        user_repo = UserRepository()
        user = user_repo.authenticate(validated['username'], validated['password'])
    except ValueError as e:
        # Catch account lockout exceptions
        logger.warning("Account locked: %s", e)
        return JSONResponse({'success': False, 'message': str(e)}, status_code=429)

    if user:
        from app.shared.email_service import is_verification_required
        if is_verification_required() and user.role != 'admin' and not getattr(user, 'email_verified', True):
            return JSONResponse(
                {
                    'success': False,
                    'code': 'EMAIL_NOT_VERIFIED',
                    'email': user.email,
                    'message': 'Please verify your email address before logging in.',
                },
                status_code=403,
            )
        _set_session_user(request, user)
        return {'success': True, 'user': user.to_dict(), 'role': user.role}

    return JSONResponse({'success': False, 'message': 'Invalid email/username or password'}, status_code=401)


@router.post('/register', status_code=201)
@limiter.limit("10/hour")
def register(request: Request, data: Dict = Depends(_register_body)):
    logger.debug("Registration attempt for: %s", data.get('username'))

    try:
        validated = RegisterSchema.validate(data)
    except ValueError as e:
        return JSONResponse({'success': False, 'message': str(e)}, status_code=400)

    from app.shared.email_service import is_verification_required, send_verification_email

    require_verify = is_verification_required()
    user_repo = UserRepository()
    result = user_repo.create(
        username=validated['username'],
        email=validated['email'],
        password=validated['password'],
        # Role is never taken from client input — self-service registration
        # always creates a doctor account.
        role='doctor',
        full_name=validated.get('full_name', ''),
        date_of_birth=validated.get('date_of_birth', ''),
        hospital=validated.get('hospital', ''),
        email_verified=not require_verify,
    )

    if result.get('success'):
        from app.shared.bootstrap import bump_data_version
        bump_data_version()
        if require_verify:
            token = secrets.token_urlsafe(32)
            otp = f"{secrets.randbelow(1_000_000):06d}"
            expires = (utc_now() + timedelta(hours=24)).isoformat()
            otp_expires = (utc_now() + timedelta(minutes=15)).isoformat()
            user_repo.store_verification_token(result['user_id'], token, expires)
            user_repo.store_verification_otp(result['user_id'], validated['email'], otp, otp_expires)
            frontend_origin = _request_frontend_origin(request)
            threading.Thread(
                target=send_verification_email,
                args=(validated['email'], validated['username'], token, frontend_origin, otp),
                daemon=True,
                name=f"VerifyEmail-{result['user_id']}",
            ).start()
            result['requires_verification'] = True
            result['message'] = 'Account created. Check your email for the verification link or 6-digit code.'
        else:
            result['requires_verification'] = False

    status = 201 if result['success'] else 409
    return JSONResponse(result, status_code=status)


@router.post('/verify-email')
@limiter.limit("20/minute")
def verify_email(request: Request, data: Dict = Depends(_verify_email_body)):
    token = (data.get('token') or '').strip()
    if not token:
        return JSONResponse({'success': False, 'message': 'Verification token is required.'}, status_code=400)

    if UserRepository().verify_email_token(token):
        return {'success': True, 'message': 'Email verified successfully. You can now sign in.'}
    return JSONResponse(
        {'success': False, 'message': 'Invalid or expired verification link.'},
        status_code=400,
    )


@router.post('/verify-otp')
@limiter.limit("10/minute")
def verify_otp(request: Request, data: Dict = Depends(_verify_otp_body)):
    email = (data.get('email') or '').strip()
    otp = (data.get('otp') or '').strip()
    if not email or not otp.isdigit() or len(otp) != 6:
        return JSONResponse({'success': False, 'message': 'Enter a valid email and 6-digit code.'}, status_code=400)

    outcome = UserRepository().verify_email_otp(email, otp)
    if outcome == 'ok':
        return {'success': True, 'message': 'Email verified successfully. You can now sign in.'}
    if outcome == 'expired':
        return JSONResponse({'success': False, 'message': 'Verification code expired. Please request a new one.'}, status_code=400)
    if outcome == 'locked':
        return JSONResponse({'success': False, 'message': 'Too many wrong attempts. Please resend a new code.'}, status_code=400)
    return JSONResponse({'success': False, 'message': 'Invalid verification code.'}, status_code=400)


@router.post('/resend-verification')
@limiter.limit("3/minute")
def resend_verification(request: Request, data: Dict = Depends(_resend_verification_body)):
    from app.shared.email_service import send_verification_email

    email = (data.get('email') or '').strip()
    generic_ok = {
        'success': True,
        'message': 'If an unverified account exists for that email, a new verification link has been sent.',
    }
    if not email:
        return JSONResponse({'success': False, 'message': 'Email is required.'}, status_code=400)

    user_repo = UserRepository()
    user = user_repo.get_by_email(email)
    if user and user.role != 'admin' and not getattr(user, 'email_verified', True):
        token = secrets.token_urlsafe(32)
        otp = f"{secrets.randbelow(1_000_000):06d}"
        expires = (utc_now() + timedelta(hours=24)).isoformat()
        otp_expires = (utc_now() + timedelta(minutes=15)).isoformat()
        user_repo.store_verification_token(user.id, token, expires)
        user_repo.store_verification_otp(user.id, user.email, otp, otp_expires)
        frontend_origin = _request_frontend_origin(request)
        threading.Thread(
            target=send_verification_email,
            args=(user.email, user.username, token, frontend_origin, otp),
            daemon=True,
            name=f"ResendVerify-{user.id}",
        ).start()
    return generic_ok


@router.post('/forgot-password')
@limiter.limit("5/hour")
def forgot_password(request: Request, data: Dict = Depends(_forgot_body)):

    try:
        validated = ForgotPasswordSchema.validate(data)
    except ValueError as e:
        return JSONResponse({'success': False, 'message': str(e)}, status_code=400)

    user_repo = UserRepository()
    user = user_repo.get_by_email_and_dob(validated['email'], validated['date_of_birth'])

    # Identical response either way so account existence cannot be probed.
    generic_response = {
        'success': True,
        'message': 'If an account exists for this email and date of birth, password reset instructions have been sent.',
    }

    # The fixed admin account never participates in password reset — its
    # credential is a deployment constant, not a recoverable secret. The
    # response is identical to the unknown-identity case.
    if not user or user.role == 'admin':
        if user is not None:
            logger.info("Password reset requested for the fixed admin account — refused, no token issued")
        return generic_response

    token = secrets.token_urlsafe(32)
    otp = f"{secrets.randbelow(1_000_000):06d}"
    expires = (utc_now() + timedelta(hours=1)).isoformat()
    otp_expires = (utc_now() + timedelta(minutes=15)).isoformat()

    user_repo.store_reset_token(user.id, token, expires)
    user_repo.store_reset_otp(user.id, user.email, otp, otp_expires)
    logger.info("Password reset token & OTP issued for user id=%s", user.id)
    from app.shared.email_service import is_smtp_configured, send_password_reset_email
    if is_smtp_configured():
        frontend_origin = _request_frontend_origin(request)
        threading.Thread(
            target=send_password_reset_email,
            args=(user.email, user.username, token, frontend_origin, otp),
            daemon=True,
            name=f"ResetEmail-{user.id}",
        ).start()

    response = dict(generic_response)
    # The token is echoed in the response only when explicitly enabled
    # (EXPOSE_RESET_TOKEN=true) — i.e. isolated dev/test setups with no email
    # delivery channel. It must never leak by accident of a missing env var.
    if Config.EXPOSE_RESET_TOKEN:
        response['reset_token'] = token
    return response


@router.post('/reset-password')
@limiter.limit("10/hour")
def reset_password(request: Request, data: Dict = Depends(_reset_body)):

    try:
        validated = ResetPasswordSchema.validate(data)
    except ValueError as e:
        return JSONResponse({'success': False, 'message': str(e)}, status_code=400)

    user_repo = UserRepository()
    if validated['token']:
        user = user_repo.get_by_reset_token(validated['token'])
        if not user:
            return JSONResponse({'success': False, 'message': 'Invalid or expired reset link/token'}, status_code=400)
    else:
        outcome, user = user_repo.verify_reset_otp(validated['email'], validated['otp'])
        if outcome == 'expired':
            return JSONResponse({'success': False, 'message': 'Reset code expired. Please request a new one.'}, status_code=400)
        if outcome == 'locked':
            return JSONResponse({'success': False, 'message': 'Too many wrong attempts. Please request a new reset email.'}, status_code=400)
        if outcome != 'ok' or not user:
            return JSONResponse({'success': False, 'message': 'Invalid reset code.'}, status_code=400)

    # Defense in depth: no reset token can ever belong to the fixed admin
    # (none is issued and startup clears any), but reject one anyway.
    if user.role == 'admin':
        user_repo.clear_reset_token(user.id)
        return JSONResponse({'success': False, 'message': 'Invalid or expired token'}, status_code=400)

    success = user_repo.reset_password(user.id, validated['new_password'])

    if success:
        user_repo.clear_reset_token(user.id)
        # Clear current user's session if they are logged in while doing a reset
        from app.api.deps import get_current_user
        current = get_current_user(request)
        if current and getattr(current, 'id', None) == user.id:
            request.session.pop('user_id', None)

        from app.shared.email_service import is_smtp_configured, send_password_changed_email
        if user.email and is_smtp_configured():
            frontend_origin = _request_frontend_origin(request)
            threading.Thread(
                target=send_password_changed_email,
                args=(user.email, user.username, frontend_origin),
                daemon=True,
                name=f"PwChangedEmail-{user.id}",
            ).start()

        return {'success': True, 'message': 'Password reset successfully'}

    return JSONResponse({'success': False, 'message': 'Failed to reset password'}, status_code=500)


@router.post('/logout')
def logout(request: Request):
    request.session.pop('user_id', None)
    return {'success': True, 'message': 'Logged out successfully'}


@router.get('/current-user')
def current_user_route(request: Request):
    from app.api.deps import get_current_user
    user = get_current_user(request)
    if user:
        return {'authenticated': True, 'user': user.to_dict(), 'role': user.role}
    return {'authenticated': False}

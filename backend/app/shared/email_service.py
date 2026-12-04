"""Gmail / SMTP Email Service for Verification & Password Reset.

Reads SMTP_* and FRONTEND_URL from os.environ dynamically so updates saved
via Admin -> Env & API Keys take effect immediately without a restart.
"""
import html
import logging
import os
import smtplib
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


def _smtp_settings() -> Dict[str, Any]:
    host = os.environ.get('SMTP_HOST', 'smtp.gmail.com').strip() or 'smtp.gmail.com'
    try:
        port = int(os.environ.get('SMTP_PORT', '587').strip() or '587')
    except ValueError:
        port = 587
    user = os.environ.get('SMTP_USER', '').strip()
    password = os.environ.get('SMTP_PASSWORD', '').strip()
    mail_from = os.environ.get('MAIL_FROM', '').strip() or user
    frontend_url = os.environ.get('FRONTEND_URL', 'http://localhost:3000').strip().rstrip('/')
    return {
        'host': host,
        'port': port,
        'user': user,
        'password': password,
        'mail_from': mail_from,
        'frontend_url': frontend_url,
    }


def is_smtp_configured() -> bool:
    cfg = _smtp_settings()
    return bool(cfg['user'] and cfg['password'])


def is_verification_required() -> bool:
    """Return True when email verification should block unverified doctor logins.

    Explicit REQUIRE_EMAIL_VERIFICATION env var always wins; otherwise it
    auto-enables whenever Gmail/SMTP credentials are configured.
    """
    explicit = os.environ.get('REQUIRE_EMAIL_VERIFICATION', '').strip().lower()
    if explicit in ('1', 'true', 'yes'):
        return True
    if explicit in ('0', 'false', 'no'):
        return False
    if os.environ.get('TESTING', '').strip().lower() in ('1', 'true', 'yes'):
        return False
    return is_smtp_configured()


def _format_from_header(mail_from: str) -> str:
    """Attach a friendly sender display name unless MAIL_FROM already includes one."""
    addr = (mail_from or '').strip()
    if not addr or '<' in addr:
        return addr
    return f"NeuroSense AI <{addr}>"


def _deliver_smtp(cfg: Dict[str, Any], msg: EmailMessage) -> None:
    """Open an SMTP/SMTPS session, authenticate, and transmit `msg`."""
    if cfg['port'] == 465:
        with smtplib.SMTP_SSL(cfg['host'], cfg['port'], timeout=12) as server:
            server.login(cfg['user'], cfg['password'])
            server.send_message(msg)
    else:
        with smtplib.SMTP(cfg['host'], cfg['port'], timeout=12) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(cfg['user'], cfg['password'])
            server.send_message(msg)


def send_email(to_email: str, subject: str, html_body: str, text_body: str) -> bool:
    """Send an email via SMTP (Gmail STARTTLS/SSL), retrying once on transient disconnects."""
    cfg = _smtp_settings()
    if not cfg['user'] or not cfg['password']:
        logger.info("SMTP not configured — skipping email to %s (subject=%s).", to_email, subject)
        return False

    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = _format_from_header(cfg['mail_from'])
    msg['To'] = to_email
    msg['Date'] = formatdate(localtime=True)
    domain = cfg['mail_from'].split('@')[-1].rstrip('>') if '@' in cfg['mail_from'] else None
    msg['Message-ID'] = make_msgid(domain=domain)
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype='html')

    for attempt in range(2):
        try:
            _deliver_smtp(cfg, msg)
            logger.info("Sent email '%s' to %s via %s", subject, to_email, cfg['host'])
            return True
        except smtplib.SMTPServerDisconnected as exc:
            if attempt == 0:
                logger.warning("Transient SMTP disconnect sending '%s' to %s, retrying: %s", subject, to_email, exc)
                continue
            logger.error("Failed to send email '%s' to %s after retry: %s", subject, to_email, exc)
            return False
        except Exception as exc:
            logger.error("Failed to send email '%s' to %s: %s", subject, to_email, exc)
            return False
    return False


def _wrap_email_html(title: str, body_html: str, preheader: str = '') -> str:
    """Wrap email body in a clean, email-client-safe NeuroSense AI card layout."""
    safe_title = html.escape(title)
    safe_preheader = html.escape(preheader)
    preheader_html = (
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">{safe_preheader}</div>'
        if safe_preheader else ''
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  {preheader_html}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <tr>
            <td style="background-color:#4f46e5;background:linear-gradient(135deg,#4f46e5,#6366f1);padding:22px 28px;">
              <div style="font-size:18px;font-weight:800;color:#ffffff;letter-spacing:-0.2px;">NeuroSense AI</div>
              <div style="font-size:12px;color:#e0e7ff;margin-top:3px;">Clinical Neuroimaging &amp; Cognitive Screening Workstation</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h2 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#0f172a;">{safe_title}</h2>
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:11px;color:#64748b;line-height:1.5;">
              If you did not request this action, you can safely ignore this email.<br />
              NeuroSense AI &middot; Automated Security Notification &middot; Do not reply to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _send_action_email(
    *,
    to_email: str,
    username: str,
    subject: str,
    heading: str,
    intro_text: str,
    button_label: str,
    action_url: str,
    ignore_text: str,
    preheader: str,
    otp: Optional[str] = None,
    otp_label: str = 'Or enter this 6-digit code (valid 15 min)',
    dev_label: str = 'ACTION',
) -> bool:
    """Shared HTML + plain-text builder for verification and password-reset emails."""
    safe_user = html.escape(username or 'Clinician')
    safe_url = html.escape(action_url)
    otp_text = (
        f"\n{otp_label}: {otp}\n"
        if otp else ""
    )
    text_body = (
        f"Hello {username},\n\n"
        f"{intro_text}\n"
        f"{action_url}\n"
        f"{otp_text}\n"
        f"{ignore_text}\n"
    )
    otp_html = (
        f"""
      <div style="margin:22px 0;padding:18px;background-color:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;text-align:center;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">
          {html.escape(otp_label)}
        </div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#0f172a;user-select:all;-webkit-user-select:all;">
          {html.escape(otp)}
        </div>
      </div>"""
        if otp else ""
    )
    body_html = f"""
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
        Hello <strong style="color:#0f172a;">{safe_user}</strong>,
      </p>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#334155;">
        {html.escape(intro_text)}
      </p>
      <div style="margin:24px 0;text-align:center;">
        <a href="{safe_url}" style="display:inline-block;padding:13px 28px;background-color:#4f46e5;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
          {html.escape(button_label)}
        </a>
      </div>
      {otp_html}
      <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
        Trouble with the button? Paste this link into your browser:<br />
        <a href="{safe_url}" style="color:#4f46e5;text-decoration:underline;">{safe_url}</a>
      </p>
    """
    html_body = _wrap_email_html(heading, body_html, preheader=preheader)
    if not is_smtp_configured():
        logger.info("DEV %s LINK for %s (%s): %s (OTP=%s)", dev_label, username, to_email, action_url, otp)
        return False
    return send_email(to_email, subject, html_body, text_body)


def send_verification_email(
    to_email: str,
    username: str,
    token: str,
    frontend_url: Optional[str] = None,
    otp: Optional[str] = None,
) -> bool:
    """Send clickable verification link + optional 6-digit OTP to a newly registered clinician."""
    base_url = (frontend_url or _smtp_settings()['frontend_url']).rstrip('/')
    verify_url = f"{base_url}/verify-email?token={token}"
    preheader = (
        f"Your NeuroSense AI verification code is {otp} (valid for 15 minutes)."
        if otp else "Confirm your email address to activate your NeuroSense AI account."
    )
    return _send_action_email(
        to_email=to_email,
        username=username,
        subject="Verify your NeuroSense AI account",
        heading="Verify your clinician account",
        intro_text="Thank you for registering as a clinician on NeuroSense AI. Confirm your email address below to activate your account (link valid for 24 hours):",
        button_label="Verify Email Address",
        action_url=verify_url,
        ignore_text="If you did not create this account, you can ignore this email.",
        preheader=preheader,
        otp=otp,
        otp_label="Or enter this 6-digit verification code (valid 15 min)",
        dev_label="VERIFICATION",
    )


def send_password_reset_email(
    to_email: str,
    username: str,
    token: str,
    frontend_url: Optional[str] = None,
    otp: Optional[str] = None,
) -> bool:
    """Send clickable password-reset link + optional 6-digit OTP via branded email."""
    base_url = (frontend_url or _smtp_settings()['frontend_url']).rstrip('/')
    reset_url = f"{base_url}/reset-password?token={token}"
    preheader = (
        f"Your NeuroSense AI password reset code is {otp} (valid for 15 minutes)."
        if otp else "Reset your NeuroSense AI password (link valid for 1 hour)."
    )
    return _send_action_email(
        to_email=to_email,
        username=username,
        subject="Reset your NeuroSense AI password",
        heading="Reset your password",
        intro_text="We received a request to reset your NeuroSense AI password. Click the button below to choose a new password (link valid for 1 hour):",
        button_label="Reset Password",
        action_url=reset_url,
        ignore_text="If you did not request a password reset, you can ignore this email.",
        preheader=preheader,
        otp=otp,
        otp_label="Or enter this 6-digit reset code (valid 15 min)",
        dev_label="PASSWORD RESET",
    )


def send_password_changed_email(
    to_email: str,
    username: str,
    frontend_url: Optional[str] = None,
) -> bool:
    """Notify a clinician that their password was successfully changed."""
    base_url = (frontend_url or _smtp_settings()['frontend_url']).rstrip('/')
    login_url = f"{base_url}/login"
    safe_user = html.escape(username or 'Clinician')
    safe_url = html.escape(login_url)
    subject = "Your NeuroSense AI password was changed"
    text_body = (
        f"Hello {username},\n\n"
        f"Your NeuroSense AI account password was just changed.\n"
        f"If you made this change, you can sign in at: {login_url}\n\n"
        f"If you did NOT authorize this change, please contact your system administrator immediately.\n"
    )
    body_html = f"""
      <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">
        Hello <strong style="color:#0f172a;">{safe_user}</strong>,
      </p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
        This is a security confirmation that your NeuroSense AI account password was recently updated.
      </p>
      <div style="margin:20px 0;padding:14px 16px;background-color:#fef2f2;border:1px solid #fecaca;border-radius:10px;font-size:13px;line-height:1.5;color:#991b1b;">
        If you did <strong>not</strong> make this change, contact your system administrator immediately.
      </div>
      <div style="margin:22px 0;text-align:center;">
        <a href="{safe_url}" style="display:inline-block;padding:12px 26px;background-color:#4f46e5;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
          Sign In to NeuroSense AI
        </a>
      </div>
    """
    html_body = _wrap_email_html(
        "Password changed",
        body_html,
        preheader="Security confirmation: your NeuroSense AI password was updated.",
    )
    if not is_smtp_configured():
        logger.info("DEV PASSWORD CHANGED NOTICE for %s (%s)", username, to_email)
        return False
    return send_email(to_email, subject, html_body, text_body)


def test_smtp_connection() -> Dict[str, Any]:
    """Verify SMTP credentials server-side without exposing SMTP_PASSWORD."""
    cfg = _smtp_settings()
    if not cfg['user'] or not cfg['password']:
        return {'valid': False, 'message': 'SMTP_USER or SMTP_PASSWORD is not set.'}
    try:
        if cfg['port'] == 465:
            with smtplib.SMTP_SSL(cfg['host'], cfg['port'], timeout=10) as server:
                server.login(cfg['user'], cfg['password'])
        else:
            with smtplib.SMTP(cfg['host'], cfg['port'], timeout=10) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(cfg['user'], cfg['password'])
        return {'valid': True, 'message': f"Connected and authenticated to {cfg['host']}:{cfg['port']} as {cfg['user']}."}
    except Exception as exc:
        return {'valid': False, 'message': f"SMTP check failed: {exc}"}


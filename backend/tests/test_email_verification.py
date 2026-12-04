"""Integration tests for doctor email verification & Gmail SMTP service."""
from unittest.mock import MagicMock


def test_doctor_email_verification_flow(client, monkeypatch):
    monkeypatch.setenv('REQUIRE_EMAIL_VERIFICATION', 'true')
    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')
    monkeypatch.setenv('MAIL_FROM', 'clinic@gmail.com')

    sent_tokens = []

    def fake_send_verification(to_email, username, token, frontend_url=None, otp=None):
        sent_tokens.append((to_email, username, token, otp))
        return True

    monkeypatch.setattr('app.shared.email_service.send_verification_email', fake_send_verification)

    # 1. Register doctor -> requires verification
    reg = client.post('/api/auth/register', json={
        'username': 'dr_verify_test',
        'email': 'dr_verify@example.com',
        'password': 'StrongPassword123!',
        'full_name': 'Dr. Verify Test',
        'date_of_birth': '1985-05-12',
    })
    assert reg.status_code == 201
    assert reg.json()['requires_verification'] is True
    assert len(sent_tokens) == 1

    # 2. Unverified doctor login is blocked with 403 EMAIL_NOT_VERIFIED
    login_blocked = client.post('/api/auth/login', json={
        'username': 'dr_verify_test',
        'password': 'StrongPassword123!',
    })
    assert login_blocked.status_code == 403
    assert login_blocked.json()['code'] == 'EMAIL_NOT_VERIFIED'

    # 3. Invalid token fails
    bad_verify = client.post('/api/auth/verify-email', json={'token': 'not-a-real-token'})
    assert bad_verify.status_code == 400

    # 4. Resend verification issues a new token
    resend = client.post('/api/auth/resend-verification', json={'email': 'dr_verify@example.com'})
    assert resend.status_code == 200
    assert len(sent_tokens) == 2
    latest_token = sent_tokens[1][2]

    # 5. Verify with valid token -> login succeeds
    ok_verify = client.post('/api/auth/verify-email', json={'token': latest_token})
    assert ok_verify.status_code == 200
    assert ok_verify.json()['success'] is True

    login_ok = client.post('/api/auth/login', json={
        'username': 'dr_verify_test',
        'password': 'StrongPassword123!',
    })
    assert login_ok.status_code == 200
    assert login_ok.json()['success'] is True


def test_fixed_admin_bypasses_email_verification(client, monkeypatch):
    monkeypatch.setenv('REQUIRE_EMAIL_VERIFICATION', 'true')
    resp = client.post('/api/auth/login', json={
        'username': 'admin',
        'password': 'admin',
    })
    assert resp.status_code == 200
    assert resp.json()['role'] == 'admin'


def test_smtp_connection_check_mocked(monkeypatch):
    from app.shared.email_service import test_smtp_connection

    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'abcdefghijklmnop')
    monkeypatch.setenv('SMTP_HOST', 'smtp.gmail.com')
    monkeypatch.setenv('SMTP_PORT', '587')

    mock_smtp = MagicMock()
    monkeypatch.setattr('app.shared.email_service.smtplib.SMTP', mock_smtp)

    res = test_smtp_connection()
    assert res['valid'] is True
    assert 'smtp.gmail.com:587' in res['message']


def test_doctor_otp_verification_and_lockout(client, monkeypatch):
    monkeypatch.setenv('REQUIRE_EMAIL_VERIFICATION', 'true')
    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')
    monkeypatch.setenv('MAIL_FROM', 'clinic@gmail.com')

    sent = []

    def fake_send(to_email, username, token, frontend_url=None, otp=None):
        sent.append((to_email, username, token, otp))
        return True

    monkeypatch.setattr('app.shared.email_service.send_verification_email', fake_send)

    reg = client.post('/api/auth/register', json={
        'username': 'dr_otp_test',
        'email': 'dr_otp@example.com',
        'password': 'StrongPassword123!',
        'full_name': 'Dr. OTP Test',
        'date_of_birth': '1986-04-10',
    })
    assert reg.status_code == 201
    assert len(sent) == 1
    otp = sent[0][3]
    assert otp is not None and len(otp) == 6 and otp.isdigit()

    # Wrong OTP 5 times locks the OTP
    for _ in range(5):
        wrong = client.post('/api/auth/verify-otp', json={'email': 'dr_otp@example.com', 'otp': '000000' if otp != '000000' else '111111'})
        assert wrong.status_code == 400

    # Even the old OTP fails once locked
    locked = client.post('/api/auth/verify-otp', json={'email': 'dr_otp@example.com', 'otp': otp})
    assert locked.status_code == 400

    # Resend generates a fresh OTP that works
    resend = client.post('/api/auth/resend-verification', json={'email': 'dr_otp@example.com'})
    assert resend.status_code == 200
    fresh_otp = sent[1][3]
    ok = client.post('/api/auth/verify-otp', json={'email': 'dr_otp@example.com', 'otp': fresh_otp})
    assert ok.status_code == 200
    assert ok.json()['success'] is True

    login = client.post('/api/auth/login', json={'username': 'dr_otp_test', 'password': 'StrongPassword123!'})
    assert login.status_code == 200


def test_forgot_password_with_otp_and_lockout(client, monkeypatch):
    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')
    monkeypatch.setenv('MAIL_FROM', 'clinic@gmail.com')
    monkeypatch.setenv('REQUIRE_EMAIL_VERIFICATION', 'false')

    sent_resets = []

    def fake_send_reset(to_email, username, token, frontend_url=None, otp=None):
        sent_resets.append((to_email, username, token, otp))
        return True

    monkeypatch.setattr('app.shared.email_service.send_password_reset_email', fake_send_reset)

    reg = client.post('/api/auth/register', json={
        'username': 'dr_reset_otp',
        'email': 'dr_reset_otp@example.com',
        'password': 'OldPassword123!',
        'full_name': 'Dr. Reset OTP',
        'date_of_birth': '1984-03-15',
    })
    assert reg.status_code == 201

    req1 = client.post('/api/auth/forgot-password', json={
        'email': 'dr_reset_otp@example.com',
        'date_of_birth': '1984-03-15',
    })
    assert req1.status_code == 200
    assert len(sent_resets) == 1
    otp = sent_resets[0][3]
    assert otp is not None and len(otp) == 6 and otp.isdigit()

    # Wrong OTP 5 times locks the reset OTP
    bad_code = '000000' if otp != '000000' else '111111'
    for _ in range(5):
        r = client.post('/api/auth/reset-password', json={
            'email': 'dr_reset_otp@example.com',
            'otp': bad_code,
            'new_password': 'NewPassword123!',
        })
        assert r.status_code == 400

    # Request a fresh reset OTP and complete reset
    req2 = client.post('/api/auth/forgot-password', json={
        'email': 'dr_reset_otp@example.com',
        'date_of_birth': '1984-03-15',
    })
    assert req2.status_code == 200
    fresh_otp = sent_resets[1][3]
    ok = client.post('/api/auth/reset-password', json={
        'email': 'dr_reset_otp@example.com',
        'otp': fresh_otp,
        'new_password': 'NewPassword123!',
    })
    assert ok.status_code == 200
    assert ok.json()['success'] is True

    login = client.post('/api/auth/login', json={
        'username': 'dr_reset_otp',
        'password': 'NewPassword123!',
    })
    assert login.status_code == 200


def test_email_service_formatting_and_retry(monkeypatch):
    import smtplib
    from app.shared import email_service

    assert email_service._format_from_header('clinic@gmail.com') == 'NeuroSense AI <clinic@gmail.com>'
    assert email_service._format_from_header('Custom <clinic@gmail.com>') == 'Custom <clinic@gmail.com>'

    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')
    monkeypatch.setenv('MAIL_FROM', 'clinic@gmail.com')

    attempts = {'count': 0}

    def flaky_deliver(cfg, msg):
        # Ignore any in-flight background email threads from earlier tests.
        if msg.get('To') != 'doc@hospital.org':
            return
        attempts['count'] += 1
        if attempts['count'] == 1:
            raise smtplib.SMTPServerDisconnected('Connection unexpectedly closed')

    monkeypatch.setattr(email_service, '_deliver_smtp', flaky_deliver)
    assert email_service.send_email('doc@hospital.org', 'Test', '<p>Hi</p>', 'Hi') is True
    assert attempts['count'] == 2


def test_verification_and_password_changed_email_payloads(monkeypatch):
    from app.shared import email_service

    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')
    monkeypatch.setenv('MAIL_FROM', 'clinic@gmail.com')

    captured = []

    def fake_deliver(cfg, msg):
        captured.append(msg)

    monkeypatch.setattr(email_service, '_deliver_smtp', fake_deliver)

    assert email_service.send_verification_email(
        'doc@hospital.org', 'dr_test', 'tok123', frontend_url='https://example.com', otp='654321'
    ) is True
    assert email_service.send_password_changed_email(
        'doc@hospital.org', 'dr_test', frontend_url='https://example.com'
    ) is True

    assert len(captured) == 2
    assert captured[0]['From'] == 'NeuroSense AI <clinic@gmail.com>'
    verify_html = captured[0].get_payload()[1].get_payload()
    assert '654321' in verify_html
    assert 'user-select:all' in verify_html
    assert 'background-color:#4f46e5' in verify_html
    assert 'Your NeuroSense AI verification code is 654321' in verify_html

    changed_html = captured[1].get_payload()[1].get_payload()
    assert 'Password changed' in changed_html
    assert 'https://example.com/login' in changed_html


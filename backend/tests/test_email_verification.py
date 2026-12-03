"""Integration tests for doctor email verification & Gmail SMTP service."""
from unittest.mock import MagicMock


def test_doctor_email_verification_flow(client, monkeypatch):
    monkeypatch.setenv('REQUIRE_EMAIL_VERIFICATION', 'true')
    monkeypatch.setenv('SMTP_USER', 'clinic@gmail.com')
    monkeypatch.setenv('SMTP_PASSWORD', 'app-pass-16-chars')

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


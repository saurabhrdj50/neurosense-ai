"""Integration tests for Admin Danger Zone factory reset."""


def test_factory_reset_guards_and_wipe(client, monkeypatch):
    # Login as admin
    login = client.post('/api/auth/login', json={'username': 'admin', 'password': 'admin'})
    assert login.status_code == 200

    # 1. Wrong confirmation phrase -> 400
    bad_phrase = client.post('/api/admin/factory-reset', json={
        'confirm_phrase': 'delete',
        'admin_password': 'admin',
        'reseed_demo': False,
    })
    assert bad_phrase.status_code == 400

    # 2. Wrong admin password -> 403
    bad_pw = client.post('/api/admin/factory-reset', json={
        'confirm_phrase': 'DELETE ALL DATA',
        'admin_password': 'wrong-password',
        'reseed_demo': False,
    })
    assert bad_pw.status_code == 403

    # 3. Production lock blocks unless ALLOW_FACTORY_RESET=true
    monkeypatch.setattr('app.config.settings.Config.IS_PRODUCTION', True)
    monkeypatch.delenv('ALLOW_FACTORY_RESET', raising=False)
    prod_blocked = client.post('/api/admin/factory-reset', json={
        'confirm_phrase': 'DELETE ALL DATA',
        'admin_password': 'admin',
        'reseed_demo': False,
    })
    assert prod_blocked.status_code == 403
    monkeypatch.setattr('app.config.settings.Config.IS_PRODUCTION', False)

    # 4. Valid factory reset wipes non-admin users/patients/sessions while preserving admin
    ok = client.post('/api/admin/factory-reset', json={
        'confirm_phrase': 'DELETE ALL DATA',
        'admin_password': 'admin',
        'reseed_demo': False,
    })
    assert ok.status_code == 200
    assert ok.json()['success'] is True

    # Admin still works and doctors/patients are empty
    doctors = client.get('/api/admin/doctors').json()['doctors']
    patients = client.get('/api/admin/patients').json()['patients']
    assert doctors == []
    assert patients == []


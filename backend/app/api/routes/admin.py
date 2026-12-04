"""Admin router — byte-compatible port of features/admin/routes.py (Flask)."""
import logging
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.api.deps import get_current_user, require_admin
from app.api.ratelimit import limiter
from app.features.auth.repository import UserRepository
from app.features.patients.repository import PatientRepository
from app.features.history.repository import SessionRepository

logger = logging.getLogger(__name__)

router = APIRouter(prefix='/api/admin', tags=['admin'])

# Same pagination contract as /api/patients and /api/analyses: the admin
# tables see every row in the deployment, so they page hardest of all.
DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 200


def _page_params(limit: int, offset: int) -> tuple:
    return max(1, min(limit, MAX_PAGE_SIZE)), max(offset, 0)


@router.get('/dashboard')
def dashboard(user=Depends(require_admin)):
    from app.shared.db_orm import SessionLocal
    from app.shared.models.user import User
    from app.shared.models.patient import Patient
    from app.shared.models.session import Session
    from sqlalchemy import func

    with SessionLocal() as db:
        total_users = db.query(func.count(User.id)).scalar() or 0
        total_doctors = db.query(func.count(User.id)).filter(User.role.in_(['doctor', 'clinician'])).scalar() or 0
        total_patients = db.query(func.count(Patient.id)).scalar() or 0
        total_analyses = db.query(func.count(Session.id)).scalar() or 0

        # Efficient SQL aggregation for stage counts without loading all session JSONs into memory
        effective_stage = func.coalesce(Session.final_stage, Session.mri_stage, 'Unknown')
        stage_rows = db.query(effective_stage, func.count(Session.id)).group_by(effective_stage).all()
        stage_counts = {stage: count for stage, count in stage_rows if stage}

    return {
        'total_users': total_users,
        'total_doctors': total_doctors,
        'total_patients': total_patients,
        'total_analyses': total_analyses,
        'stage_distribution': stage_counts,
    }


@router.get('/doctors')
def list_doctors(user=Depends(require_admin)):
    from app.shared.db_orm import SessionLocal
    from app.shared.models.user import User
    from app.shared.models.patient import Patient
    from sqlalchemy import func

    with SessionLocal() as db:
        # Avoid N+1: aggregate patient counts per doctor in a single GROUP BY query
        counts = dict(
            db.query(Patient.created_by, func.count(Patient.id))
            .filter(Patient.created_by.isnot(None))
            .group_by(Patient.created_by)
            .all()
        )
        doctors = db.query(User).filter(User.role.in_(['doctor', 'clinician'])).order_by(User.id).all()
        doctors_list = []
        for d in doctors:
            d_dict = d.to_dict()
            d_dict['patient_count'] = counts.get(d.id, 0)
            doctors_list.append(d_dict)

    return {'doctors': doctors_list}


@router.get('/doctors/{doctor_id}/patients')
def list_doctor_patients(doctor_id: int, user=Depends(require_admin)):
    user_repo = UserRepository()
    doctor = user_repo.get_by_id(doctor_id)
    if not doctor:
        return JSONResponse({'success': False, 'message': 'Doctor not found'}, status_code=404)

    patient_repo = PatientRepository()
    patients = patient_repo.get_all(created_by=doctor_id)
    return {'patients': patients}


@router.delete('/doctors/{user_id}')
def delete_doctor(user_id: int, request: Request, user=Depends(require_admin)):
    from app.shared.storage import StorageManager
    from app.features.admin.repository import AuditRepository

    current_admin = get_current_user(request)
    user_repo = UserRepository()
    target = user_repo.get_by_id(user_id)

    if not target:
        return JSONResponse({'success': False, 'message': 'Doctor not found'}, status_code=404)

    if target.role == 'admin':
        return JSONResponse({'success': False, 'message': 'Cannot delete admin'}, status_code=403)

    doc_name = target.full_name or target.username
    patient_repo = PatientRepository()
    session_repo = SessionRepository()

    doctor_patients = patient_repo.get_all(created_by=user_id)

    # Collect patient IDs before deleting from DB so we can clean up files after
    patient_ids = [p['patient_id'] for p in doctor_patients]

    # Delete all DB records in ONE transaction (sessions, then patients, then user)
    from app.shared.db_orm import session_scope
    with session_scope() as session:
        for patient_id in patient_ids:
            session_repo.delete_patient(patient_id, session=session)
        session_repo.delete_created_by(user_id, session=session)
        patient_repo.delete_by_creator(user_id, session=session)
        user_repo.delete(user_id, session=session)

    # Delete all file artifacts for each patient
    for patient_id in patient_ids:
        StorageManager.delete_patient_directory(user_id, patient_id)

    # Delete the entire doctor directory (catches any remaining artifacts)
    StorageManager.delete_doctor_directory(user_id)
    logger.info("Admin deleted doctor %d and all associated data/files", user_id)

    try:
        AuditRepository().log(
            action='DELETE_DOCTOR',
            resource_type='doctor',
            actor_id=getattr(current_admin, 'id', None),
            actor_username=getattr(current_admin, 'username', None),
            actor_role=getattr(current_admin, 'role', None) or 'admin',
            resource_id=str(user_id),
            resource_name=doc_name,
            details={'deleted_patient_count': len(patient_ids)},
        )
    except Exception:
        # The deletion already succeeded; never turn a completed destructive
        # operation into a 500 because the audit write failed.
        logger.exception("Failed to audit DELETE_DOCTOR for user %s", user_id)

    from app.shared.bootstrap import bump_data_version
    bump_data_version()

    return {'success': True, 'message': 'Doctor and all associated data deleted successfully'}


@router.get('/patients')
def list_all_patients(
    user=Depends(require_admin),
    limit: int = Query(DEFAULT_PAGE_SIZE, description='Page size (1-200)'),
    offset: int = Query(0, ge=0, description='Rows to skip'),
):
    patient_repo = PatientRepository()
    limit, offset = _page_params(limit, offset)
    patients = patient_repo.get_all(limit=limit, offset=offset)
    total = patient_repo.count_all()
    return {'patients': patients, 'total': total, 'limit': limit, 'offset': offset}


@router.delete('/patients/{patient_id}')
def delete_patient(patient_id: str, request: Request, user=Depends(require_admin)):
    from app.shared.storage import StorageManager
    from app.features.admin.repository import AuditRepository

    current_admin = get_current_user(request)
    patient_repo = PatientRepository()
    patient = patient_repo.get_by_patient_id(patient_id)

    if not patient:
        return JSONResponse({'success': False, 'message': 'Patient not found'}, status_code=404)

    doctor_id = patient.get('created_by')
    pat_name = patient.get('name')

    session_repo = SessionRepository()
    from app.shared.db_orm import session_scope
    with session_scope() as session:
        session_repo.delete_patient(patient_id, session=session)
        deleted = patient_repo.delete(patient_id, session=session)

    if not deleted:
        return JSONResponse({'success': False, 'message': 'Patient not found'}, status_code=404)

    # Delete all file artifacts (photos, PDFs, MRI uploads) for this patient
    StorageManager.delete_patient_directory(doctor_id, patient_id)
    logger.info("Admin deleted patient %s and all associated files", patient_id)

    try:
        AuditRepository().log(
            action='DELETE_PATIENT',
            resource_type='patient',
            actor_id=getattr(current_admin, 'id', None),
            actor_username=getattr(current_admin, 'username', None),
            actor_role=getattr(current_admin, 'role', None) or 'admin',
            resource_id=patient_id,
            resource_name=pat_name,
            details={'doctor_id': doctor_id},
        )
    except Exception:
        logger.exception("Failed to audit DELETE_PATIENT for %s", patient_id)

    from app.shared.bootstrap import bump_data_version
    bump_data_version()

    return {'success': True, 'message': 'Patient and all associated data deleted successfully'}


@router.get('/sessions')
def list_all_sessions(
    user=Depends(require_admin),
    limit: int = Query(DEFAULT_PAGE_SIZE, description='Page size (1-200)'),
    offset: int = Query(0, ge=0, description='Rows to skip'),
):
    session_repo = SessionRepository()
    limit, offset = _page_params(limit, offset)
    sessions = session_repo.get_all(limit=limit, offset=offset)
    total = session_repo.count_all()
    return {'sessions': sessions, 'total': total, 'limit': limit, 'offset': offset}


@router.delete('/sessions/{session_id}')
def delete_session(session_id: int, request: Request, user=Depends(require_admin)):
    from app.shared.storage import StorageManager
    from app.features.admin.repository import AuditRepository
    from app.shared.db_orm import SessionLocal
    from app.shared.models.session import Session as SessionModel

    current_admin = get_current_user(request)
    session_repo = SessionRepository()
    session = session_repo.get_session_detail(session_id)

    if not session:
        return JSONResponse({'success': False, 'message': 'Session not found'}, status_code=404)

    patient_id = session.get('patient_id')
    patient_name = session.get('patient_name')
    doctor_id = session.get('created_by')

    # Delete session row from DB
    with SessionLocal() as db:
        sess_obj = db.query(SessionModel).filter(SessionModel.id == session_id).first()
        if sess_obj:
            db.delete(sess_obj)
            db.commit()

    # Remove session files from disk
    if patient_id:
        StorageManager.delete_session_directory(doctor_id, patient_id, session_id)
        logger.info("Admin deleted session %d and its files for patient %s", session_id, patient_id)

    AuditRepository().log(
        action='DELETE_SESSION',
        resource_type='session',
        actor_id=getattr(current_admin, 'id', None),
        actor_username=getattr(current_admin, 'username', None),
        actor_role=getattr(current_admin, 'role', None) or 'admin',
        resource_id=str(session_id),
        resource_name=f"Session #{session_id} ({patient_name})",
        details={'patient_id': patient_id, 'doctor_id': doctor_id},
    )

    from app.shared.bootstrap import bump_data_version
    bump_data_version()

    return {'success': True, 'message': 'Session deleted successfully'}


@router.get('/audit-log')
def list_audit_logs(
    request: Request,
    limit: int = Query(50),
    offset: int = Query(0),
    action: Optional[str] = Query(None),
    resource_type: Optional[str] = Query(None),
    user=Depends(require_admin),
):
    from app.features.admin.repository import AuditRepository

    # Clamp: SQLite treats LIMIT -1 as unlimited and huge limits allow a
    # trivial dump-the-table request.
    limit = max(1, min(limit, 500))
    offset = max(0, offset)

    audit_repo = AuditRepository()
    logs = audit_repo.get_logs(limit=limit, offset=offset, action=action, resource_type=resource_type)
    total = audit_repo.count(action=action, resource_type=resource_type)

    return {'logs': logs, 'total': total, 'limit': limit, 'offset': offset}


class EnvUpdatePayload(BaseModel):
    key: str
    value: str


@router.get('/env')
def list_env_vars(user=Depends(require_admin)):
    from app.features.admin.env_service import EnvManagerService
    return EnvManagerService().list_vars()


@router.put('/env')
@limiter.limit("20/minute")
def upsert_env_var(request: Request, payload: EnvUpdatePayload, user=Depends(require_admin)):
    from app.features.admin.env_service import EnvManagerService
    from app.features.admin.repository import AuditRepository

    current_admin = get_current_user(request)
    try:
        res = EnvManagerService().set_var(payload.key, payload.value)
    except PermissionError as exc:
        return JSONResponse({'success': False, 'message': str(exc)}, status_code=403)
    except ValueError as exc:
        return JSONResponse({'success': False, 'message': str(exc)}, status_code=400)

    AuditRepository().log(
        action='UPDATE_ENV',
        resource_type='env',
        actor_id=getattr(current_admin, 'id', None),
        actor_username=getattr(current_admin, 'username', None),
        actor_role=getattr(current_admin, 'role', None) or 'admin',
        resource_id=res['key'],
        resource_name=res['key'],
        details={'hot_reload': res['hot_reload'], 'is_secret': res['is_secret']},
    )
    return res


@router.delete('/env/{key}')
@limiter.limit("20/minute")
def delete_env_var(key: str, request: Request, user=Depends(require_admin)):
    from app.features.admin.env_service import EnvManagerService
    from app.features.admin.repository import AuditRepository

    current_admin = get_current_user(request)
    try:
        res = EnvManagerService().delete_var(key)
    except PermissionError as exc:
        return JSONResponse({'success': False, 'message': str(exc)}, status_code=403)
    except ValueError as exc:
        return JSONResponse({'success': False, 'message': str(exc)}, status_code=400)

    AuditRepository().log(
        action='DELETE_ENV',
        resource_type='env',
        actor_id=getattr(current_admin, 'id', None),
        actor_username=getattr(current_admin, 'username', None),
        actor_role=getattr(current_admin, 'role', None) or 'admin',
        resource_id=res['key'],
        resource_name=res['key'],
        details={},
    )
    return res


@router.post('/env/test-groq')
@limiter.limit("10/minute")
def test_groq_env_key(request: Request, user=Depends(require_admin)):
    from app.features.admin.env_service import EnvManagerService
    return EnvManagerService().test_groq_key()


@router.post('/env/test-smtp')
@limiter.limit("10/minute")
def test_smtp_env_settings(request: Request, user=Depends(require_admin)):
    from app.shared.email_service import test_smtp_connection
    return test_smtp_connection()


class FactoryResetPayload(BaseModel):
    confirm_phrase: str
    admin_password: str


@router.post('/factory-reset')
@limiter.limit("3/hour")
def factory_reset(request: Request, payload: FactoryResetPayload, user=Depends(require_admin)):
    """Irreversibly wipe all non-admin users, patients, sessions, audit logs, and uploads."""
    import os
    import shutil
    from app.config.settings import Config
    from app.features.admin.repository import AuditRepository
    from app.shared.bootstrap import bump_data_version
    from app.shared.db_orm import SessionLocal
    from app.shared.models.audit_log import AuditLog
    from app.shared.models.patient import Patient
    from app.shared.models.session import AnalysisSession
    from app.shared.models.user import User

    if Config.IS_PRODUCTION and os.environ.get('ALLOW_FACTORY_RESET', '').strip().lower() not in ('1', 'true', 'yes'):
        return JSONResponse(
            {
                'success': False,
                'message': 'Factory reset is disabled in production unless ALLOW_FACTORY_RESET=true is set.',
            },
            status_code=403,
        )

    if (payload.confirm_phrase or '').strip() != 'DELETE ALL DATA':
        return JSONResponse(
            {'success': False, 'message': 'Confirmation phrase must be exactly "DELETE ALL DATA".'},
            status_code=400,
        )

    current_admin = get_current_user(request)
    if not current_admin or not current_admin.check_password(payload.admin_password or ''):
        return JSONResponse(
            {'success': False, 'message': 'Incorrect administrator password.'},
            status_code=403,
        )

    with SessionLocal() as db:
        deleted_sessions = db.query(AnalysisSession).delete()
        deleted_patients = db.query(Patient).delete()
        db.query(AuditLog).delete()
        deleted_doctors = db.query(User).filter(User.role != 'admin').delete()
        db.commit()

    doctors_root = Config.UPLOAD_FOLDER / 'doctors'
    if doctors_root.exists():
        shutil.rmtree(doctors_root, ignore_errors=True)

    AuditRepository().log(
        action='SYSTEM_FACTORY_RESET',
        resource_type='system',
        actor_id=getattr(current_admin, 'id', None),
        actor_username=getattr(current_admin, 'username', None) or 'admin',
        actor_role='admin',
        resource_id='all',
        resource_name='Full System Reset',
        details={
            'deleted_doctors': deleted_doctors,
            'deleted_patients': deleted_patients,
            'deleted_sessions': deleted_sessions,
        },
    )
    bump_data_version()
    logger.warning(
        "Admin '%s' executed SYSTEM_FACTORY_RESET (doctors=%d, patients=%d, sessions=%d)",
        getattr(current_admin, 'username', 'admin'),
        deleted_doctors,
        deleted_patients,
        deleted_sessions,
    )
    return {
        'success': True,
        'message': 'All clinical data, clinician accounts, and uploads have been wiped.',
        'deleted': {
            'doctors': deleted_doctors,
            'patients': deleted_patients,
            'sessions': deleted_sessions,
        },
    }


def _schedule_process_restart(delay_seconds: float = 0.6) -> None:
    """Send SIGTERM to the current process after flushing the HTTP response.

    In Docker (`restart: unless-stopped`), exiting causes the container runtime
    to cleanly restart the `api` service and reload persisted env overrides.
    """
    import os
    import signal
    import threading

    def _terminate():
        logger.warning("Executing scheduled API process restart (PID=%d)", os.getpid())
        os.kill(os.getpid(), signal.SIGTERM)

    timer = threading.Timer(delay_seconds, _terminate)
    timer.daemon = True
    timer.start()


@router.post('/restart', status_code=202)
@limiter.limit("2/minute")
def restart_server(request: Request, user=Depends(require_admin)):
    """Gracefully restart the API process so non-hot-reload env changes take effect."""
    from app.features.admin.repository import AuditRepository

    current_admin = get_current_user(request)
    actor_name = getattr(current_admin, 'username', None) or 'admin'

    AuditRepository().log(
        action='SYSTEM_RESTART',
        resource_type='system',
        actor_id=getattr(current_admin, 'id', None),
        actor_username=actor_name,
        actor_role='admin',
        resource_id='api',
        resource_name='API Server Restart',
        details={'initiated_by': actor_name},
    )
    logger.warning("Admin '%s' initiated API server restart", actor_name)

    _schedule_process_restart(delay_seconds=0.6)
    return JSONResponse(
        {
            'success': True,
            'message': 'API server is restarting. Reconnecting automatically...',
        },
        status_code=202,
    )

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  User, Brain, MessageSquare, Mic, HeartPulse,
  ChevronRight, ChevronLeft, ShieldCheck,
  Save, Check, ArrowLeft, FileSpreadsheet, Zap, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import { requestAnalysisNotifyPermission, notifyAnalysisSuccess, notifyAnalysisFailure } from './notify';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { useReducedMotionPref } from '../../shared/motion';
import Modal from '../../shared/components/ui/Modal';
import { setAnalysisResults } from '../../context/ResultsStore';
import { PatientStep } from './patient/PatientStep';
import { MRIStep } from './mri/MRIStep';
import { CognitiveStep } from './cognitive/CognitiveStep';
import { SpeechStep } from './speech/SpeechStep';
import { RiskStep } from './risk/RiskStep';
import { ReviewStep } from './review/ReviewStep';
import { analysisApi, runAnalysisWithProgress } from './api/analysisApi';
import { patientsApi } from '../patients/api/patientsApi';
import { useAuth } from '../../providers/AuthProvider';
import { AnalysisLoader, useAnalysisProgress } from './AnalysisLoader';
import {
  SAMPLE_PATIENT, SAMPLE_PATIENT_TEXT, SAMPLE_SPEECH_TEXT,
  buildSampleCognitive, loadSampleMriFile, loadSampleAudioFile,
} from './sampleData';

const STEPS = [
  { id: 'patient',   label: 'Patient',           icon: User,          required: true },
  { id: 'mri',       label: 'Brain scan',        icon: Brain,         required: false },
  { id: 'cognitive', label: 'Memory & thinking', icon: MessageSquare, required: false },
  { id: 'speech',    label: 'Speech sample',     icon: Mic,           required: false },
  { id: 'risk',      label: 'Health risks',      icon: HeartPulse,    required: false },
  { id: 'review',    label: 'Review & run',      icon: ShieldCheck,   required: true },
];

const DRAFT_STORAGE_KEY = 'neurosense_analysis_draft';
const perPatientDraftKey = (patientId) => `${DRAFT_STORAGE_KEY}_${patientId}`;

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies a quiet step crossfade. */
const MotionVStack = Motion.create(VStack);

export default function AnalysisPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const reduced = useReducedMotionPref();
  const [step, setStep] = useState(0);
  // Final verification checkbox on the Review step — gates submission.
  const [confirmChecked, setConfirmChecked] = useState(false);
  // Leaving the Review step always re-arms the confirmation.
  useEffect(() => {
    if (step !== STEPS.length - 1) setConfirmChecked(false);
  }, [step]);
  const [loading, setLoading] = useState(false);
  const [jobProgress, setJobProgress] = useState(null); // {stage, progress} from the background job
  const loadingRef = useRef(false);
  const { isAnalyzing, startAnalysis, stopAnalysis } = useAnalysisProgress();

  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);

  const [patient, setPatient] = useState({ name: '', age: '', sex: 'M', patient_id: '', education_years: '', photo: null });
  const [mriFile, setMriFile] = useState(null);
  const [cognData, setCognData] = useState({});
  const [speechText, setSpeechText] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [risk, setRisk] = useState({});
  const [patientText, setPatientText] = useState('');

  const [lastSavedTime, setLastSavedTime] = useState(null);

  /* ── Prefill Patient info if passed via location state ─────────── */
  useEffect(() => {
    const prefill = location.state?.patient_info || location.state?.prefillPatient;
    if (prefill) {
      setPatient({
        name: prefill.name || '',
        age: prefill.age || '',
        sex: prefill.sex || 'M',
        patient_id: prefill.patient_id || '',
        education_years: prefill.education_years || '',
        photo: null
      });
      setSelectedPatient(prefill);
      toast.success(`Loaded patient profile: ${prefill.name || prefill.patient_id}`);
    }
  }, [location.state]);

  /* ── Load Patient Roster ────────────────────────────────────────────── */
  // Fresh fetch every time the roster modal opens — a patient deleted (or
  // added) in another tab/session must never appear in the picker.
  useEffect(() => {
    if (!rosterModalOpen) return;
    setPatientsLoading(true);
    patientsApi.getAll()
      .then(d => {
        setPatients(d.patients || []);
        setPatientsLoading(false);
      })
      .catch(() => setPatientsLoading(false));
  }, [rosterModalOpen]);

  /* ── Load draft from localStorage (keyed by patient when one is selected) ──
     When a patient arrives via location.state, only a draft belonging to that
     same patient_id may be restored — a stale draft from another patient must
     never silently attach to a newly selected patient. The prefilled registry
     demographics always take precedence over draft demographics. */
  useEffect(() => {
    try {
      const prefill = location.state?.patient_info || location.state?.prefillPatient;
      const draftKey = prefill?.patient_id ? perPatientDraftKey(prefill.patient_id) : DRAFT_STORAGE_KEY;
      const savedDraft = localStorage.getItem(draftKey) || (prefill ? localStorage.getItem(DRAFT_STORAGE_KEY) : null);
      if (!savedDraft) return;
      const parsed = JSON.parse(savedDraft);
      const draftBelongsToOtherPatient =
        prefill?.patient_id && parsed.patient?.patient_id && parsed.patient.patient_id !== prefill.patient_id;
      if (draftBelongsToOtherPatient) return;

      if (!prefill && (parsed.patient?.patient_id || parsed.patient?.name)) {
        setPatient(parsed.patient || {});
      }
      setPatientText(parsed.patientText || '');
      setCognData(parsed.cognData || {});
      setSpeechText(parsed.speechText || '');
      setRisk(parsed.risk || {});
      if (parsed.savedAt) setLastSavedTime(parsed.savedAt);
    } catch {
      // Ignore draft parse errors
    }
  }, [location.state]);

  /* ── Auto-save draft (per-patient key when a patient is selected) ──────── */
  const saveDraft = useCallback((quiet = false) => {
    try {
      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const draft = { patient, patientText, cognData, speechText, risk, savedAt: nowStr };
      const draftKey = patient.patient_id ? perPatientDraftKey(patient.patient_id) : DRAFT_STORAGE_KEY;
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setLastSavedTime(nowStr);
      if (!quiet) toast.success(`Draft saved at ${nowStr}`);
    } catch {
      if (!quiet) toast.error('Failed to save draft');
    }
  }, [patient, patientText, cognData, speechText, risk]);

  const hasUnsavedChanges = useCallback(() => {
    if (patient.name || patient.patient_id || patient.age) return true;
    if (mriFile) return true;
    if (Object.keys(cognData).length > 0) return true;
    if (speechText || audioFile) return true;
    if (Object.keys(risk).length > 0) return true;
    if (patientText) return true;
    return false;
  }, [patient, mriFile, cognData, speechText, audioFile, risk, patientText]);

  /* Warn before closing/refreshing window if unsaved changes exist */
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = 'Unsaved changes in active assessment.';
        return 'Unsaved changes in active assessment.';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleBackOrExit = () => {
    if (hasUnsavedChanges()) {
      setLeaveModalOpen(true);
    } else {
      confirmLeave();
    }
  };

  const confirmLeave = (targetPath) => {
    setLeaveModalOpen(false);
    const target = typeof targetPath === 'string' ? targetPath : (location.state?.from || '/dashboard');
    navigate(target, { replace: true });
  };

  /* ── Submit Handler ────────────────────────────────────────────────── */
  const handleSubmit = useCallback(async () => {
    let currentPatient = { ...patient };
    if (!currentPatient.patient_id || !currentPatient.name) {
      toast.error('Patient name and patient ID are required before analysis.');
      return;
    }
    // The Review step's verification checkbox is the deliberate final gate —
    // it guards the submit button AND this handler (Ctrl+Enter path).
    if (step === STEPS.length - 1 && !confirmChecked) {
      toast.error('Please verify the patient identity and data, then tick the confirmation box.');
      return;
    }

    // Re-entrancy guard: keyboard shortcut + button can fire while a request
    // is already in flight — never submit twice.
    if (loadingRef.current) return;
    loadingRef.current = true;

    setLoading(true);
    setJobProgress(null);
    startAnalysis();
    requestAnalysisNotifyPermission();
    const tid = toast.loading('Executing Clinical Analysis…');
    try {
      const fd = new FormData();
      Object.entries(currentPatient).forEach(([k, v]) => {
        if (k === 'photo' && v) {
          fd.append('photo', v);
        } else if (k === 'safety_flags' && Array.isArray(v)) {
          fd.append('safety_flags', JSON.stringify(v));
        } else if (v !== null && v !== undefined && v !== '') {
          fd.append(k, v);
        }
      });
      if (patientText) fd.append('patient_text', patientText);
      if (mriFile) fd.append('mri_image', mriFile);
      if (Object.keys(cognData).length) {
        // Strip any mmse/moca inherited from old localStorage drafts — the
        // backend treats those keys as clinician-administered instrument
        // scores, which this screening workflow never performs.
        const cleanCogn = { ...cognData };
        delete cleanCogn.mmse;
        delete cleanCogn.moca;
        fd.append('cognitive_tests', JSON.stringify(cleanCogn));
      }
      if (audioFile) fd.append('audio_file', audioFile);
      else if (speechText) fd.append('audio_text', speechText);
      // Unticked risk factors are stored as `false` — only serialize the
      // factors actually asserted (true / non-empty values)
      const activeRiskFactors = Object.fromEntries(
        Object.entries(risk).filter(([, v]) => v !== false && v !== null && v !== undefined)
      );
      if (Object.keys(activeRiskFactors).length) fd.append('risk_factors', JSON.stringify(activeRiskFactors));

      // Prefer the background-job API: submit once, poll real pipeline
      // progress. Falls back to the sync endpoint only when the async API is
      // unavailable (nothing started server-side in that case).
      let data;
      try {
        data = await runAnalysisWithProgress(fd, (stage, progress) => {
          setJobProgress({ stage, progress });
        });
      } catch (err) {
        if (!err.fallback) throw err;
        data = await analysisApi.runFullAnalysis(fd);
      }
      setJobProgress(null);
      setAnalysisResults(data);

      stopAnalysis();
      // Clear the completed assessment's draft (per-patient + legacy generic key)
      localStorage.removeItem(perPatientDraftKey(currentPatient.patient_id));
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      toast.dismiss(tid);
      notifyAnalysisSuccess(currentPatient.name);
      navigate(data.session_id ? `/results/${data.session_id}` : '/results', { state: { autoView: true, fromAssessment: true, results: data } });
    } catch (err) {
      stopAnalysis();
      setJobProgress(null);
      toast.dismiss(tid);
      notifyAnalysisFailure(currentPatient.name, err.message);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }, [patient, patientText, mriFile, cognData, audioFile, speechText, risk, confirmChecked, step, startAnalysis, stopAnalysis, navigate]);

  /* ── Step Progression Guard ───────────────────────────────────────── */
  const handleNextStep = useCallback(() => {
    if (step === 0 && (!patient.name?.trim() || !patient.patient_id?.trim())) {
      toast.error('Patient Name and Medical ID are required before proceeding.');
      return;
    }
    if (step < STEPS.length - 1) {
      setStep(s => s + 1);
    }
  }, [step, patient.name, patient.patient_id]);

  /* ── Keyboard Shortcuts (Arrow Left/Right, Ctrl+S, Ctrl+Enter) ────── */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (loadingRef.current) return; // ignore shortcut while submitting
        if (step < STEPS.length - 1) {
          handleNextStep();
        } else {
          handleSubmit();
        }
      } else if (e.key === 'ArrowRight' && step < STEPS.length - 1) {
        handleNextStep();
      } else if (e.key === 'ArrowLeft' && step > 0) {
        setStep(s => s - 1);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveDraft();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [step, saveDraft, handleSubmit, handleNextStep]);

  /* ── Sample Case Loader ─────────────────────────────────────────────── */
  const loadSampleClinicalCase = async () => {
    const toastId = toast.loading('Preparing sample patient…');
    try {
      // Bundled illustrative MRI so the demo showcases the full pipeline,
      // including Grad-CAM, without any real patient material.
      const [mri, audio] = await Promise.all([
        loadSampleMriFile(),
        loadSampleAudioFile().catch(() => null),
      ]);
      const samplePatientId = user?.id
        ? `SAMPLE-${String(user.id).padStart(3, '0')}`
        : SAMPLE_PATIENT.patient_id;
      setMriFile(mri);
      setAudioFile(audio);
      setPatient({ ...SAMPLE_PATIENT, patient_id: samplePatientId, handedness: 'Right' });
      setPatientText(SAMPLE_PATIENT_TEXT);
      // Fully derived cognitive profile — fields mirror CognitiveStep's own
      // computation so the report is consistent even if the step is skipped.
      setCognData(buildSampleCognitive());
      // Keep transcript as fallback when no real sample audio file is present.
      setSpeechText(audio ? '' : SAMPLE_SPEECH_TEXT);
      // Risk values must be booleans matching RiskStep's toggle ids — the
      // step UI cannot produce strings or numbers (a stale/foreign sample
      // used 'moderate' / 6 here once).
      setRisk({ hypertension: true, family_history: true, sleep_issues: true, physical_inactivity: false });
      toast.success('Sample patient loaded — every step is pre-filled. Press Analyze to run it!', { id: toastId, duration: 5000 });
    } catch (err) {
      console.warn('Failed to load sample MRI asset:', err);
      // Text-only fallback still demonstrates the full workflow.
      setPatient(SAMPLE_PATIENT);
      setPatientText(SAMPLE_PATIENT_TEXT);
      setCognData(buildSampleCognitive());
      setSpeechText(SAMPLE_SPEECH_TEXT);
      setRisk({ hypertension: true, family_history: true, sleep_issues: true, physical_inactivity: false });
      toast.error('Sample scan could not be loaded — loaded the text-only sample instead.', { id: toastId });
    }
  };

  /* ── "Load Sample Case" deep link from the dashboard empty state ──────── */
  const sampleLoadedRef = useRef(false);
  useEffect(() => {
    if (!location.state?.loadSample || sampleLoadedRef.current) return;
    sampleLoadedRef.current = true;
    loadSampleClinicalCase();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot load on route state
  }, [location.state]);

  const handleSelectPatient = (p) => {
    setSelectedPatient(p);
    setPatient({
      name: p.name || '',
      age: p.age?.toString() || '',
      sex: p.sex || 'M',
      patient_id: p.patient_id || '',
      education_years: p.education_years?.toString() || '',
      photo: p.photo || null
    });
    setRosterModalOpen(false);
    toast.success(`Selected patient file: ${p.name}`);
  };

  const isStepComplete = (index) => {
    switch (index) {
      case 0: return !!(patient.name && patient.patient_id);
      case 1: return !!mriFile;
      case 2: return Object.keys(cognData).length > 0;
      case 3: return !!(audioFile || speechText);
      case 4: return Object.keys(risk).length > 0;
      case 5: return step === 5 && !!(patient.name && patient.patient_id);
      default: return false;
    }
  };

  const completedCount = STEPS.filter((_, i) => isStepComplete(i)).length;

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <PatientStep
            patient={patient}
            setPatient={setPatient}
            patientText={patientText}
            setPatientText={setPatientText}
            onSelectRoster={() => setRosterModalOpen(true)}
            onLoadSample={loadSampleClinicalCase}
          />
        );
      case 1: return <MRIStep mriFile={mriFile} setMriFile={setMriFile} />;
      case 2: return <CognitiveStep cognData={cognData} setCognData={setCognData} />;
      case 3: return <SpeechStep speechText={speechText} setSpeechText={setSpeechText} audioFile={audioFile} setAudioFile={setAudioFile} />;
      case 4: return <RiskStep risk={risk} setRisk={setRisk} />;
      case 5:
        return (
          <ReviewStep
            patient={patient}
            mriFile={mriFile}
            cognData={cognData}
            speechText={speechText}
            audioFile={audioFile}
            risk={risk}
            patientText={patientText}
            confirmChecked={confirmChecked}
            onConfirmChange={setConfirmChecked}
            onGoToStep={setStep}
          />
        );
      default: return null;
    }
  };

  const selectedModalities = [
    patient.patient_id && 'Demographics',
    mriFile && 'MRI Scan',
    Object.keys(cognData).length > 0 && 'Cognition',
    (audioFile || speechText) && 'Speech Analysis',
    Object.keys(risk).length > 0 && 'Clinical Risk',
  ].filter(Boolean);

  const activePatientName = patient.name || selectedPatient?.name;

  return (
    <>
      <AnalysisLoader
        isLoading={isAnalyzing}
        patientName={activePatientName || 'current patient'}
        modalities={selectedModalities}
        job={jobProgress}
      />

      {/* ── Patient Roster Modal ────────────────────────────────────────── */}
      <Modal open={rosterModalOpen} onClose={() => setRosterModalOpen(false)} title="Select Registered Patient File" maxWidth={540}>
        <VStack gap={3}>
          <Text type="supporting" color="secondary">
            Select a registered clinical patient file to auto-populate demographic records:
          </Text>
          {patientsLoading ? (
            <Text type="supporting" color="secondary" className="py-8 text-center">Loading patient roster...</Text>
          ) : patients.length === 0 ? (
            <Text type="supporting" color="secondary" className="py-8 text-center">No patient files registered in database.</Text>
          ) : (
            <VStack gap={2} className="max-h-80 overflow-y-auto pr-1">
              {patients.map((p) => (
                <HStack
                  key={p.patient_id}
                  as="button"
                  type="button"
                  onClick={() => handleSelectPatient(p)}
                  gap={3}
                  vAlign="center"
                  justify="between"
                  className="w-full cursor-pointer rounded-lg border border-border bg-surface p-3 text-left transition-colors duration-150 hover:bg-surface-hover"
                >
                  <HStack gap={3} vAlign="center" className="min-w-0">
                    <VStack gap={0} className="h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                      <Text type="label" weight="bold">{(p.name || '?')[0].toUpperCase()}</Text>
                    </VStack>
                    <VStack gap={0} className="min-w-0">
                      <Text type="label" weight="semibold" className="truncate text-foreground">{p.name}</Text>
                      <Text type="code" className="truncate font-mono text-subtle">ID: {p.patient_id} {p.age && `· ${p.age} yrs`}</Text>
                    </VStack>
                  </HStack>
                  <ChevronRight size={16} className="shrink-0 text-subtle" aria-hidden="true" />
                </HStack>
              ))}
            </VStack>
          )}
        </VStack>
      </Modal>

      {/* ── Unsaved Changes Dialog ──────────────────────────────────────── */}
      <Modal open={leaveModalOpen} onClose={() => setLeaveModalOpen(false)} title="Leave Assessment?" maxWidth={480}>
        <VStack gap={4} className="pt-1">
          <AstryxBanner
            status="warning"
            title="Leave assessment?"
            description="Unsaved changes will be lost. Select destination:"
          />
          <HStack gap={2} wrap="wrap" justify="end" className="border-t border-border pt-2">
            <AstryxButton variant="ghost" size="sm" label="Diagnostic Results" onClick={() => confirmLeave('/results')} />
            <AstryxButton variant="destructive" size="sm" label="Leave to Dashboard" onClick={() => confirmLeave('/dashboard')} />
            <AstryxButton variant="primary" size="sm" label="Continue Assessment" onClick={() => setLeaveModalOpen(false)} />
          </HStack>
        </VStack>
      </Modal>

      {/* ── Clinical Workspace Shell ────────────────────────────────────── */}
      <VStack gap={0} className="h-screen w-screen overflow-hidden bg-background text-foreground">

        {/* Top Header */}
        <VStack as="header" gap={0} className="z-10 flex-shrink-0 border-b border-border bg-background">
          <HStack gap={4} vAlign="center" justify="between" className="px-6 py-3.5">
            <HStack gap={4} vAlign="center" className="min-w-0">
              <HStack
                as="button"
                type="button"
                onClick={handleBackOrExit}
                gap={1.5}
                vAlign="center"
                className="cursor-pointer rounded-lg border border-border bg-surface px-3.5 py-1.5 transition-colors duration-150 hover:bg-surface-hover"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <Text type="label" weight="semibold">Back</Text>
              </HStack>

              <VStack className="h-5 w-px bg-border" gap={0} />

              <HStack gap={3} vAlign="center" className="min-w-0">
                <Heading level={1} className="font-editorial text-xl tracking-tight text-foreground">
                  New assessment
                </Heading>

                {activePatientName && (
                  <HStack gap={1.5} vAlign="center" className="min-w-0 rounded-full border border-accent/30 bg-accent/10 px-3.5 py-1">
                    <User size={14} className="shrink-0 text-accent" aria-hidden="true" />
                    <Text type="label" weight="semibold" className="truncate text-accent">{activePatientName}</Text>
                    {patient.patient_id && <Text type="code" className="font-mono text-accent/80">({patient.patient_id})</Text>}
                  </HStack>
                )}
              </HStack>
            </HStack>

            {/* Stepper status — quiet editorial index */}
            <HStack gap={3} vAlign="center" className="hidden md:flex">
              <HStack gap={2} vAlign="center" className="rounded-lg border border-border bg-surface px-4 py-1.5">
                <Text type="code" className="font-mono text-subtle">Step {step + 1} of {STEPS.length}</Text>
                <Text type="label" className="text-subtle">·</Text>
                <Text type="label" weight="semibold" className="text-foreground">{STEPS[step].label}</Text>
              </HStack>

              {lastSavedTime && (
                <HStack gap={1.5} vAlign="center" className="rounded-full border border-success/20 bg-success/10 px-3 py-1">
                  <Check size={13} className="shrink-0 text-success" aria-hidden="true" />
                  <Text type="code" className="font-mono text-success">Draft saved: {lastSavedTime}</Text>
                </HStack>
              )}
            </HStack>

            {/* Header Action Buttons */}
            <HStack gap={2} vAlign="center">
              <AstryxButton
                variant="ghost"
                size="md"
                label="Results"
                icon={<FileSpreadsheet size={15} />}
                onClick={() => navigate('/results')}
                className="hidden lg:inline-flex"
              />
              <AstryxButton
                variant="secondary"
                size="md"
                label="Save Draft"
                icon={<Save size={15} />}
                onClick={() => saveDraft()}
                className="hidden sm:inline-flex"
              />
              <AstryxButton
                variant="destructive"
                size="md"
                label="Exit"
                icon={<X size={15} />}
                onClick={handleBackOrExit}
              />
            </HStack>
          </HStack>
        </VStack>

        {/* Mobile Horizontal Stepper Strip (< md) */}
        <VStack as="nav" gap={2} className="flex-shrink-0 border-b border-border bg-surface px-4 py-2.5 md:hidden">
          <HStack gap={2} justify="between" vAlign="center">
            <HStack gap={1.5} vAlign="center">
              <Text type="code" weight="bold" className="rounded bg-primary px-1.5 py-0.5 font-mono text-primary-foreground">
                {step + 1}/{STEPS.length}
              </Text>
              <Text type="label" weight="semibold" className="text-foreground">{STEPS[step].label}</Text>
            </HStack>
            <Text type="code" className="font-mono text-subtle">
              {completedCount}/{STEPS.length} completed
            </Text>
          </HStack>

          {/* Touch-Friendly Horizontal Scrollable Step Index */}
          <HStack gap={1.5} className="scrollbar-none overflow-x-auto pb-1" role="tablist" aria-label="Assessment Steps">
            {STEPS.map((s, idx) => {
              const Icon = s.icon;
              const active = step === idx;
              const complete = isStepComplete(idx);
              return (
                <HStack
                  key={s.id}
                  as="button"
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStep(idx)}
                  gap={1.5}
                  vAlign="center"
                  className={`min-h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-lg border px-2.5 py-1.5 transition-colors duration-150 ${
                    active
                      ? 'border-accent bg-accent/10 text-accent'
                      : complete
                      ? 'border-border bg-surface text-foreground'
                      : 'border-border bg-surface text-subtle'
                  }`}
                >
                  <Icon size={13} aria-hidden="true" />
                  <Text type="label" weight="semibold">{s.label}</Text>
                  {complete && !active && <Check size={12} className="text-success" aria-hidden="true" />}
                </HStack>
              );
            })}
          </HStack>
        </VStack>

        {/* Workspace Body Grid */}
        <HStack gap={0} className="w-full flex-1 overflow-hidden">

          {/* Left Navigation Sidebar */}
          <VStack as="aside" gap={4} className="hidden w-64 flex-shrink-0 overflow-y-auto border-r border-border bg-surface p-4 md:flex">
            <VStack gap={1.5}>
              <HStack gap={2} justify="between" vAlign="center" className="mb-2 px-2 py-1">
                <Text type="label" weight="semibold" className="uppercase tracking-widest text-subtle">Assessment steps</Text>
                <AstryxBadge variant="neutral" label={`${completedCount}/${STEPS.length} Completed`} />
              </HStack>
              <VStack gap={1} className="mb-3 rounded-xl border border-border bg-card px-3 py-2.5">
                <HStack gap={2} justify="between" vAlign="center">
                  <Text type="label" weight="semibold" className="text-muted">Readiness</Text>
                  <Text type="code" className="font-mono text-accent">{Math.round((completedCount / STEPS.length) * 100)}%</Text>
                </HStack>
                <ProgressBar
                  label="Assessment readiness"
                  value={Math.round((completedCount / STEPS.length) * 100)}
                  max={100}
                  variant="accent"
                  size="sm"
                  isLabelHidden
                />
              </VStack>

              {STEPS.map((s, idx) => {
                const Icon = s.icon;
                const active = step === idx;
                const complete = isStepComplete(idx);

                return (
                  <HStack
                    key={s.id}
                    as="button"
                    type="button"
                    onClick={() => setStep(idx)}
                    gap={3}
                    vAlign="center"
                    className={`w-full rounded-lg border px-3.5 py-3 text-left transition-colors duration-150 ${
                      active
                        ? 'border-accent/40 bg-accent/10'
                        : complete
                        ? 'border-border bg-surface hover:bg-surface-hover'
                        : 'border-transparent hover:bg-surface-hover'
                    }`}
                  >
                    <VStack
                      gap={0}
                      className={`h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        active
                          ? 'border-accent bg-accent text-primary-foreground'
                          : complete
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-border bg-surface text-subtle'
                      }`}
                    >
                      <Icon size={16} aria-hidden="true" />
                    </VStack>
                    <Text
                      type="label"
                      weight={active ? 'bold' : 'semibold'}
                      className={`min-w-0 flex-1 truncate ${active ? 'text-accent' : 'text-foreground'}`}
                    >
                      {s.label}
                    </Text>
                    <Text type="code" className={`shrink-0 font-mono ${active ? 'text-accent' : complete ? 'text-success' : 'text-subtle'}`}>
                      {active ? '● Active' : complete ? '✓ Done' : '○ Pending'}
                    </Text>
                  </HStack>
                );
              })}
            </VStack>
          </VStack>

          {/* Primary Viewport Canvas */}
          <VStack as="main" gap={0} className="w-full min-w-0 flex-1 overflow-y-auto px-6 py-6 lg:px-10">
            <VStack gap={6} className="mx-auto w-full max-w-5xl">
              {/* Dynamic Step View */}
              <AnimatePresence mode="wait">
                <MotionVStack
                  key={step}
                  gap={0}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                >
                  {renderStep()}
                </MotionVStack>
              </AnimatePresence>
            </VStack>
          </VStack>
        </HStack>

        {/* Footer Navigation */}
        <VStack as="footer" gap={0} className="z-10 flex-shrink-0 border-t border-border bg-background">
          <HStack gap={4} vAlign="center" justify="between" className="px-6 py-4">
            <AstryxButton
              variant="secondary"
              size="md"
              label="Previous Step"
              icon={<ChevronLeft size={16} />}
              isDisabled={step === 0 || loading}
              onClick={() => setStep(s => s - 1)}
            />

            {/* Dots with accessible tap targets & aria-labels */}
            <HStack gap={1.5} role="group" aria-label="Step progress indicator">
              {STEPS.map((s, i) => (
                <HStack
                  key={i}
                  as="button"
                  type="button"
                  onClick={() => setStep(i)}
                  aria-label={`Step ${i + 1}: ${s.label} (${i === step ? 'Current' : isStepComplete(i) ? 'Completed' : 'Pending'})`}
                  gap={0}
                  vAlign="center"
                  justify="center"
                  className="min-h-8 min-w-8 cursor-pointer rounded-full p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <VStack
                    className={`h-2 rounded-full transition-all duration-150 ${
                      i === step ? 'w-5 bg-primary' : isStepComplete(i) ? 'w-2 bg-success' : 'w-2 bg-border'
                    }`}
                    gap={0}
                  />
                </HStack>
              ))}
            </HStack>

            <HStack gap={3}>
              {step < STEPS.length - 1 ? (
                <AstryxButton
                  variant="primary"
                  size="md"
                  label="Next Step"
                  endContent={<ChevronRight size={16} />}
                  onClick={handleNextStep}
                  isDisabled={loading}
                />
              ) : (
                <AstryxButton
                  variant="primary"
                  size="md"
                  isLoading={loading}
                  onClick={handleSubmit}
                  isDisabled={!confirmChecked}
                  icon={<Zap size={16} />}
                  label="Run assessment & generate report"
                />
              )}
            </HStack>
          </HStack>
        </VStack>
      </VStack>
    </>
  );
}

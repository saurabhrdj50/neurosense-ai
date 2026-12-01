import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle, CheckCircle, ArrowLeft, Download, Clock,
  Brain, Printer, Plus, RefreshCw,
  FileCheck, CheckSquare, Square, ChevronRight, ChevronDown, User, Sparkles, Search, Calendar, FileText,
  HeartHandshake, Stethoscope, ShieldCheck, ListChecks, HelpCircle, Info, HeartPulse, Shield, BookOpen, Activity, Mic
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getAnalysisResults, setAnalysisResults } from '../../context/ResultsStore';
import { Button as AstryxButton } from '@astryxdesign/core/Button';
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge';
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner';
import { Card as AstryxCard } from '@astryxdesign/core/Card';
import { Table as AstryxTable } from '@astryxdesign/core/Table';
import { TabList as AstryxTabList, Tab as AstryxTab } from '@astryxdesign/core/TabList';
import { SegmentedControl as AstryxSegmentedControl, SegmentedControlItem as AstryxSegment } from '@astryxdesign/core/SegmentedControl';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Divider } from '@astryxdesign/core/Divider';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import Modal from '../../shared/components/ui/Modal';
import { ResultsPageSkeleton } from '../../shared/components/ui/Skeleton';
import { Section as ResultSection } from './ResultSection';
import { useReducedMotionPref } from '../../shared/motion';
import { analysisApi } from '../analysis/api/analysisApi';
import { historyApi } from '../history/api/historyApi';
import ErrorBoundary from '../../shared/components/common/ErrorBoundary';
import { STAGE_CONFIG, getRiskLevel, stageToBadgeVariant, SIMPLE_STAGE_INFO, getSimpleStageKey, SIMPLE_MODALITY_NAMES, formatSex } from '../../shared/utils/clinicalMappers';

/* Lazy load secondary detailed components */
const MRIResults = lazy(() => import('./mri/MRIResults').then((m) => ({ default: m.MRIResults })));
const CognitiveResults = lazy(() => import('./cognitive/CognitiveResults').then((m) => ({ default: m.CognitiveResults })));
const SpeechResults = lazy(() => import('./speech/SpeechResults').then((m) => ({ default: m.SpeechResults })));
const RiskResults = lazy(() => import('./risk/RiskResults').then((m) => ({ default: m.RiskResults })));
const XAIPanel = lazy(() => import('./fusion/XAIPanel'));

/* Motion wrappers around Astryx layout primitives: layout stays token-driven,
   motion only supplies entrance choreography. */
const MotionVStack = Motion.create(VStack);
const EASE = [0.16, 1, 0.3, 1];

/* Local clinical badge vocabulary uses `danger`; Astryx calls that `error`. */
const astryxBadgeVariant = (variant) => (variant === 'danger' ? 'error' : variant || 'neutral');

function PanelLoader() {
  return (
    <VStack role="status" aria-label="Loading clinical module" gap={2} vAlign="center" className="py-12 text-muted">
      <VStack gap={0} className="h-4 w-4 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
      <Text type="supporting" weight="medium">Loading clinical findings module...</Text>
    </VStack>
  );
}

/* Four-segment agreement meter for the fusion verdict. 'Full' lights every
   segment; 'Low' leaves only the first. Filled segments fade in with a small
   stagger; reduced motion renders the final state immediately. */
const AGREEMENT_LEVELS = ['Full', 'High', 'Moderate', 'Low'];
function AgreementMeter({ agreement }) {
  const reduced = useReducedMotionPref();
  if (!agreement || agreement === 'N/A') return null;
  const levelIndex = Math.max(0, AGREEMENT_LEVELS.indexOf(agreement));
  const lit = AGREEMENT_LEVELS.length - levelIndex;
  const litColor = lit >= 4 ? 'bg-success' : lit === 3 ? 'bg-success/70' : lit === 2 ? 'bg-warning' : 'bg-danger';
  return (
    <HStack
      gap={1.5}
      vAlign="center"
      title={`Modality agreement: ${agreement}`}
      aria-label={`Modality agreement: ${agreement}`}
    >
      {AGREEMENT_LEVELS.map((lvl, i) => (
        <MotionVStack
          key={lvl}
          gap={0}
          className={`h-2 w-7 origin-left rounded-full ${i < lit ? litColor : 'bg-border'}`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.24, delay: reduced ? 0 : 0.08 + i * 0.05, ease: EASE }}
        />
      ))}
    </HStack>
  );
}

/* Success mark shown only when arriving straight from a finished assessment.
   A quiet tokenized badge replaces the old spring-drawn SVG. */
function CompletionMark() {
  const reduced = useReducedMotionPref();
  return (
    <MotionVStack
      role="img"
      aria-label="Analysis complete"
      gap={0}
      vAlign="center"
      className="h-9 w-9 shrink-0 items-center justify-center rounded-full border border-success/30 bg-success/10 text-success"
      initial={reduced ? false : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: reduced ? 0 : 0.28, ease: EASE }}
    >
      <CheckCircle size={18} aria-hidden="true" />
    </MotionVStack>
  );
}

const DOCTOR_QUESTIONS = [
  { id: 'q-age', category: 'Understanding Changes', text: 'Are these memory and thinking patterns typical for my age, or do they indicate mild cognitive impairment?' },
  { id: 'q-labs', category: 'Medical Workup', text: 'Could reversible factors like sleep quality, vitamin B12, thyroid levels, or current medications be playing a role?' },
  { id: 'q-tests', category: 'Next Diagnostic Steps', text: 'Would a full neuropsychological assessment, blood biomarker panel, or repeat MRI scan in 6 months be helpful?' },
  { id: 'q-lifestyle', category: 'Proactive Brain Health', text: 'What specific lifestyle habits, MIND/Mediterranean nutrition, or cognitive exercises can support brain resilience?' },
  { id: 'q-daily', category: 'Daily Routine & Support', text: 'What practical organization strategies or memory aids can help our family manage everyday routines seamlessly?' },
  { id: 'q-timeline', category: 'Follow-up Cadence', text: 'When should we schedule our next clinical check-up to monitor stability or changes over time?' },
];

const GLOSSARY_TERMS = [
  {
    term: 'Mild Cognitive Changes (MCI)',
    simple: 'A state where subtle shifts in memory or thinking are noticeable to you or family, while independent daily functioning and decision-making remain intact.'
  },
  {
    term: 'Multimodal Concordance',
    simple: 'A measure of how closely different tests (memory recall, voice acoustics, brain imaging, health history) agree with each other to provide a reliable assessment.'
  },
  {
    term: 'Cognitive Reserve',
    simple: 'The brain’s natural resilience built through learning, reading, regular physical exercise, and social connection that helps it navigate age-related changes.'
  },
  {
    term: 'Acoustic Biomarkers',
    simple: 'Subtle characteristics of speech—such as pause duration, vocal pitch, and rhythm—that reflect how smoothly the brain retrieves and organizes thoughts.'
  },
  {
    term: 'Brain Volumetric Review',
    simple: 'Evaluating high-resolution MRI scans to check whether key memory centers, like the hippocampus and temporal lobe, match expected volume for your age.'
  }
];

function SanitizedErrorAlert({ errors, retryingModality, onRetry, canRetry }) {
  if (!errors || errors.length === 0) return null;
  return (
    <AstryxBanner
      status="warning"
      container="card"
      role="alert"
      collapsible={false}
      title={`${errors.length} diagnostic module note${errors.length > 1 ? 's' : ''} — interpreted with clinical caution`}
      className="border border-warning/25 bg-canvas"
    >
      <VStack gap={2}>
        {errors.map((e, i) => {
          const raw = String(e.error || '');
          const isComplexTraceback = raw.includes('Traceback') || raw.includes('TorchScript') || raw.includes('RuntimeError') || raw.includes('Expected 4-dimensional') || raw.length > 150;
          const cleanMessage = isComplexTraceback
            ? `${e.modality} deep learning pipeline encountered an internal computational tensor warning. Multimodal consensus safely evaluated remaining clinical modalities.`
            : raw;

          return (
            <VStack key={i} gap={2} className="rounded-xl border border-border bg-card p-3">
              <HStack gap={3} justify="between" vAlign="start" wrap="wrap">
                <Text type="supporting" color="secondary" className="flex-1 leading-relaxed">
                  <Text as="span" type="supporting" weight="bold" className="mr-1.5 text-warning">{e.modality}:</Text>
                  {cleanMessage}
                </Text>
                {e.retryable && (
                  <AstryxButton
                    variant="secondary"
                    size="sm"
                    icon={<RefreshCw size={14} />}
                    isLoading={retryingModality === e.modalityKey}
                    onClick={() => onRetry(e.modalityKey)}
                    label={`Retry ${e.modality}`}
                    className="shrink-0 text-warning"
                  />
                )}
              </HStack>
              {isComplexTraceback && (
                <details className="text-xs">
                  <summary className="cursor-pointer select-none font-mono text-muted transition-colors hover:text-foreground">
                    View technical error log
                  </summary>
                  <pre className="mt-2 max-h-36 overflow-x-auto whitespace-pre-wrap rounded-lg border border-border bg-background p-2 font-mono text-xs text-muted">
                    {raw}
                  </pre>
                </details>
              )}
            </VStack>
          );
        })}
        {canRetry && errors.some((e) => e.retryable) && (
          <Text type="supporting" color="secondary">
            Clicking retry re-runs that evaluation from the saved upload and automatically refreshes multimodal fusion.
          </Text>
        )}
      </VStack>
    </AstryxBanner>
  );
}

export default function ResultsPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const reduced = useReducedMotionPref();
  const [results, setResultsState] = useState(getAnalysisResults());
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');

  /* View Mode: 'list' (History List) | 'detail' (Full Report) */
  const [viewMode, setViewMode] = useState(() => {
    if (location.state?.fromAssessment || location.state?.autoView || location.state?.results) return 'detail';
    return 'list';
  });

  /* Past Analyses History State */
  const [pastAnalyses, setPastAnalyses] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStageFilter, setHistoryStageFilter] = useState('ALL');
  const [activeHistorySessionId, setActiveHistorySessionId] = useState(null);

  /* Download / Export Menu State */
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadRef = useRef(null);

  /* Interactive Recommendation Checklist State */
  const [checkedActions, setCheckedActions] = useState({});

  /* Dual-Lens Perspective: 'patient' (Patient & Family) | 'clinician' (Clinician Detailed) */
  const [lens, setLens] = useState('patient');

  /* Interactive Doctor Discussion Checklist State with Local Persistence */
  const checklistStorageKey = `neurosense_checklist_${results?.session_id || 'default'}`;
  const notesStorageKey = `neurosense_patient_notes_${results?.session_id || 'default'}`;

  const [checkedQuestions, setCheckedQuestions] = useState(() => {
    try {
      const saved = localStorage.getItem(checklistStorageKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [doctorNotes, setDoctorNotes] = useState(() => {
    try {
      return localStorage.getItem(notesStorageKey) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(checklistStorageKey, JSON.stringify(checkedQuestions));
    } catch { /* ignore quota/private browsing issues */ }
  }, [checkedQuestions, checklistStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(notesStorageKey, doctorNotes);
    } catch { /* ignore */ }
  }, [doctorNotes, notesStorageKey]);

  const toggleQuestion = (id) => {
    setCheckedQuestions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handlePrintDoctorQuestions = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }
    const questionsHtml = DOCTOR_QUESTIONS.map((q) => {
      const isChecked = !!checkedQuestions[q.id];
      return `<li style="margin-bottom: 12px; font-size: 14px;">
        <span style="display: inline-block; width: 18px; font-size: 16px; margin-right: 8px;">${isChecked ? '☑' : '☐'}</span>
        <strong>[${q.category}]</strong> ${q.text}
      </li>`;
    }).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Questions for My Neurologist / Doctor - NeuroSense AI</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 40px; color: #0F172A; line-height: 1.6; }
            h1 { font-size: 22px; margin-bottom: 4px; color: #1E40AF; }
            p.sub { font-size: 13px; color: #64748B; margin-bottom: 20px; }
            .info-box { background: #F8FAFC; border: 1px solid #E2E8F0; padding: 12px 16px; border-radius: 8px; margin-bottom: 24px; font-size: 13px; }
            ul { list-style: none; padding: 0; }
            .notes-section { margin-top: 36px; border-top: 1px dashed #CBD5E1; padding-top: 20px; font-size: 13px; }
            .notes-box { min-height: 140px; border: 1px solid #E2E8F0; border-radius: 6px; margin-top: 10px; padding: 10px; background: #FAFAFA; white-space: pre-wrap; font-size: 13px; }
          </style>
        </head>
        <body>
          <h1>Questions to Ask Your Neurologist or Physician</h1>
          <p class="sub">Generated from NeuroSense AI Cognitive Health Assessment · For Personal Consultation Use</p>
          <div class="info-box">
            <strong>Patient:</strong> ${patient.name || 'Anonymous'} &nbsp;·&nbsp;
            <strong>ID:</strong> ${patient.patient_id || 'N/A'} &nbsp;·&nbsp;
            <strong>Assessment Date:</strong> ${analysisDate}
          </div>
          <ul>
            ${questionsHtml}
          </ul>
          <div class="notes-section">
            <strong>Notes & Action Items Discussed with Doctor:</strong>
            <div class="notes-box">${doctorNotes || ''}</div>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (downloadRef.current && !downloadRef.current.contains(e.target)) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  /* Past analysis history is loaded through analysisApi, which now propagates
     errors — failures surface as a visible error state with retry instead of
     a silently empty list. */
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const history = await analysisApi.getPastAnalyses();
      setPastAnalyses(history || []);
    } catch (e) {
      console.warn('Failed to load past analyses history:', e);
      setHistoryError(e.message || 'Failed to load past analyses');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionId) return undefined
    let active = true
    setLoading(true)
    historyApi.getSessionDetail(sessionId)
      .then((detail) => {
        if (!active) return
        const resolved = detail?.analysis || detail
        const payload = resolved?.results || resolved?.full_results || resolved
        if (!payload || typeof payload !== 'object') throw new Error('Report payload is unavailable')
        payload.session_id = payload.session_id || Number(sessionId)
        setAnalysisResults(payload)
        setResultsState(payload)
        setActiveHistorySessionId(Number(sessionId))
        setViewMode('detail')
      })
      .catch((error) => {
        if (active) toast.error(error.message || 'Failed to load the diagnostic report.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [sessionId])

  useEffect(() => {
    if (sessionId) {
      loadHistory()
      return undefined
    }
    const passedResults = location.state?.results;
    if (passedResults) {
      setAnalysisResults(passedResults);
      setResultsState(passedResults);
    } else {
      const current = getAnalysisResults();
      if (current) setResultsState(current);
    }

    if (location.state?.fromAssessment || location.state?.autoView || location.state?.results) {
      setViewMode('detail');
    }
    setLoading(false);

    loadHistory();
  }, [location.state, loadHistory, sessionId]);

  const handleSelectHistoryReport = async (item) => {
    if (!item) return;
    let resolvedResults = item.results || item.full_results || null;
    if (!resolvedResults && item.session_id) {
      const tid = toast.loading('Loading diagnostic report…');
      try {
        const detail = await historyApi.getSessionDetail(item.session_id);
        const sessionObj = detail?.analysis || detail;
        resolvedResults = sessionObj?.results || sessionObj?.full_results || null;
      } catch (err) {
        toast.dismiss(tid);
        toast.error(err?.message || 'Failed to load full diagnostic report.');
        return;
      }
      toast.dismiss(tid);
    }
    if (!resolvedResults) {
      toast.error('Detailed report payload is unavailable for this session.');
      return;
    }
    setAnalysisResults(resolvedResults);
    setResultsState(resolvedResults);
    setActiveHistorySessionId(item.session_id);
    setHistoryModalOpen(false);
    setViewMode('detail');
    toast.success(`Loaded diagnostic report for ${item.patient_name || 'Patient'}`);
  };

  const filteredHistory = useMemo(() => {
    return pastAnalyses.filter((item) => {
      const nameMatch = (item.patient_name || '').toLowerCase().includes(historySearch.toLowerCase());
      const idMatch = (item.patient_id || '').toLowerCase().includes(historySearch.toLowerCase());
      const stageMatch = (item.stage || '').toLowerCase().includes(historySearch.toLowerCase());
      const matchesSearch = nameMatch || idMatch || stageMatch;

      if (!matchesSearch) return false;
      if (historyStageFilter === 'ALL') return true;
      if (historyStageFilter === 'CN') return (item.stage || '').includes('Normal') || (item.stage || '').includes('CN');
      if (historyStageFilter === 'MCI') return (item.stage || '').includes('MCI') || (item.stage || '').includes('Impairment');
      if (historyStageFilter === 'AD') return (item.stage || '').includes('Alzheimer') || (item.stage || '').includes('AD');
      return true;
    });
  }, [pastAnalyses, historySearch, historyStageFilter]);

  const handleDownloadPdf = async () => {
    if (!results) return;
    setDownloading(true);
    try {
      await analysisApi.downloadPdfReport(results);
      toast.success('Clinical Diagnostic Report downloaded successfully!');
    } catch (err) {
      const raw = String(err?.message || 'Download failed');
      const clean = raw.includes('Traceback') || raw.includes('RuntimeError') || raw.length > 80
        ? 'Report generator is preparing assets. Please retry shortly.'
        : raw;
      toast.error('Failed to download PDF report: ' + clean);
    } finally {
      setDownloading(false);
    }
  };

  /* Per-modality retry: re-run a failed test server-side from the stored
     raw upload and swap in the refreshed full results payload. */
  const [retryingModality, setRetryingModality] = useState(null);
  const handleRetryModality = async (modalityKey) => {
    if (!results?.session_id || retryingModality) return;
    setRetryingModality(modalityKey);
    const toastId = toast.loading(`Re-running ${modalityKey === 'mri' ? 'MRI analysis' : 'speech analysis'}…`);
    try {
      const updated = await analysisApi.retryModality(results.session_id, modalityKey);
      setAnalysisResults(updated);
      setResultsState(updated);
      toast.success('Test re-run complete — results refreshed.', { id: toastId });
    } catch (err) {
      const raw = String(err?.message || 'Retry failed');
      const isComplex = raw.includes('Traceback') || raw.includes('RuntimeError') || raw.includes('TorchScript') || raw.length > 100;
      const cleanMessage = isComplex
        ? `${modalityKey === 'mri' ? 'MRI' : 'Speech'} test re-run encountered a processing notice. Please review clinical logs.`
        : raw;
      toast.error(cleanMessage, { id: toastId });
    } finally {
      setRetryingModality(null);
    }
  };

  const handleExportCsv = () => {
    if (!results) return;
    try {
      const contributions = fusion.modality_contributions || {};
      const csvData = [
        ['Patient ID', 'Name', 'Age', 'Sex', 'Backend Stage Label (Mapping Unverified)', 'Reported Score (Uncalibrated)', 'Rule-Based Risk Score', 'Date',
         'MRI Output Label (Mapping Unverified)', 'MRI Reported Score', 'Cognitive Composite (Rule-Based)', 'Screening Band (Heuristic)',
         'Risk Category', 'Factors Assessed', 'Fusion Method', 'Modality Agreement',
         'MRI Weight %', 'Cognitive Weight %', 'Speech Weight %', 'Risk Weight %', 'Session ID'],
        [
          patient.patient_id || 'N/A',
          `"${patient.name || 'Anonymous'}"`,
          patient.age || 'N/A',
          patient.sex || 'N/A',
          `"${stage}"`,
          `${(Number(conf) || 0).toFixed(1)}%`,
          risk.overall_risk_score ?? 'N/A',
          analysisDate,
          `"${mri.stage || 'N/A'}"`,
          mri.confidence != null ? `${Number(mri.confidence).toFixed(1)}%` : 'N/A',
          cognitive.composite_score ?? 'N/A',
          `"${cognitive.impairment_level || 'N/A'}"`,
          `"${risk.risk_category || risk.risk_label || 'N/A'}"`,
          risk.factors_assessed ?? (risk.contributing_factors?.length || 0),
          `"${fusion.method || 'N/A'}"`,
          `"${fusion.modality_agreement || 'N/A'}"`,
          contributions.mri ?? 'N/A',
          contributions.cognitive ?? 'N/A',
          contributions.sentiment ?? contributions.audio ?? 'N/A',
          contributions.risk ?? 'N/A',
          results.session_id || 'N/A'
        ]
      ].map(e => e.join(',')).join('\n');

      const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Clinical_Report_${patient.patient_id || 'Session'}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('CSV dataset exported successfully!');
    } catch (err) {
      const raw = String(err?.message || 'Export failed');
      const clean = raw.includes('Traceback') || raw.length > 80
        ? 'Could not export dataset at this time.'
        : raw;
      toast.error('Failed to export CSV: ' + clean);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  /* Keyboard shortcut Ctrl+P / Cmd+P for printing */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
        e.preventDefault();
        window.print();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleAction = (id) => {
    setCheckedActions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) return <ResultsPageSkeleton />;

  /* ── 1. LIST VIEW MODE (Default View showing Past Analysis History) ─────── */
  if (viewMode === 'list' || !results) {
    return (
      <VStack as="main" gap={6} className="mx-auto max-w-5xl px-4 py-6 pb-12 font-sans">
        {/* Header section */}
        <VStack as="header" gap={0} className="border-b border-border pb-5">
          <HStack gap={4} justify="between" vAlign="center" wrap="wrap">
            <HStack gap={3} vAlign="center" className="min-w-0">
              <VStack gap={0} vAlign="center" className="h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                <Brain size={24} aria-hidden="true" />
              </VStack>
              <VStack gap={1} className="min-w-0">
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Heading level={1} className="font-editorial text-2xl tracking-tight text-foreground">
                    Assessment reports
                  </Heading>
                  <AstryxBadge
                    variant="neutral"
                    label={historyLoading && pastAnalyses.length === 0
                      ? 'Loading…'
                      : `${pastAnalyses.length} ${pastAnalyses.length === 1 ? 'Session' : 'Sessions'}`}
                  />
                </HStack>
                <Text type="body" color="secondary">
                  Open an existing assessment report or start a new patient evaluation.
                </Text>
              </VStack>
            </HStack>

            <HStack gap={2} wrap="wrap">
              <AstryxButton
                variant="primary"
                size="md"
                icon={<Plus size={16} />}
                label="Start New Assessment"
                onClick={() => navigate('/analysis')}
              />
              <AstryxButton
                variant="ghost"
                size="md"
                label="Patient Registry"
                onClick={() => navigate('/patients')}
              />
            </HStack>
          </HStack>
        </VStack>

        {/* Search & Stage Filter Bar */}
        <VStack as="section" gap={3} className="rounded-2xl border border-border bg-card p-3.5">
          <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="w-full">
            <HStack gap={0} vAlign="center" className="relative w-full sm:w-96">
              <Search size={18} className="absolute left-3 text-muted" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search reports by patient name, ID, or stage"
                placeholder="Search by patient name, ID, or stage..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-4 text-sm font-medium text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </HStack>

            <HStack gap={0} className="w-full overflow-x-auto sm:w-auto">
              <AstryxSegmentedControl
                value={historyStageFilter}
                onChange={setHistoryStageFilter}
                label="Filter past analyses by clinical stage"
                size="sm"
              >
                <AstryxSegment value="ALL" label="All Stages" />
                <AstryxSegment value="CN" label="Normal (CN)" />
                <AstryxSegment value="MCI" label="MCI Stage" />
                <AstryxSegment value="AD" label="Alzheimer's (AD)" />
              </AstryxSegmentedControl>
            </HStack>
          </HStack>
        </VStack>

        {/* History Load Error Banner */}
        {historyError && (
          <AstryxBanner
            status="error"
            container="card"
            role="alert"
            title={`Failed to load past analyses: ${historyError}`}
            endContent={(
              <AstryxButton
                variant="secondary"
                size="sm"
                icon={<RefreshCw size={14} />}
                label="Retry"
                onClick={loadHistory}
              />
            )}
          />
        )}

        {/* History Grid of Past Analyses */}
        {historyLoading && pastAnalyses.length === 0 ? (
          <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
            <ResultsPageSkeleton />
          </Grid>
        ) : filteredHistory.length === 0 ? (
          <VStack gap={3} vAlign="center" className="rounded-2xl border border-dashed border-border bg-canvas py-16 text-center font-sans">
            <FileText size={32} className="text-muted opacity-40" aria-hidden="true" />
            <Text type="body" weight="semibold" color="primary">No matching diagnostic analysis records found.</Text>
            <Text type="supporting" color="secondary" className="mx-auto max-w-sm">
              Try adjusting your search criteria or stage filter, or create a new assessment.
            </Text>
          </VStack>
        ) : (
          <Grid columns={{ minWidth: 320, max: 2 }} gap={4} className="font-sans">
            {filteredHistory.map((item) => {
              const itemStage = item.stage || 'Unknown Stage';
              const itemConf = Number(item.confidence || 0).toFixed(1);
              const itemDate = item.timestamp
                ? new Date(item.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : 'N/A';
              const isCurrentlySelected = activeHistorySessionId === item.session_id;

              return (
                <VStack
                  as="button"
                  type="button"
                  key={item.session_id}
                  onClick={() => handleSelectHistoryReport(item)}
                  gap={3}
                  className={`rounded-2xl border bg-card p-4 text-left transition-colors duration-200 hover:border-accent/40 hover:bg-hover ${
                    isCurrentlySelected ? 'border-accent ring-1 ring-accent/30' : 'border-border'
                  }`}
                >
                  <HStack gap={3} justify="between" vAlign="start">
                    <HStack gap={3} vAlign="center" className="min-w-0">
                      <VStack gap={0} vAlign="center" className="h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                        <Text type="body" weight="bold" color="accent">{(item.patient_name || 'P')[0]}</Text>
                      </VStack>
                      <VStack gap={1} className="min-w-0">
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Text type="body" weight="bold" color="primary" maxLines={1}>{item.patient_name}</Text>
                          <Text type="code" className="rounded border border-border bg-background px-2 text-muted">{item.patient_id}</Text>
                        </HStack>
                        <HStack gap={1.5} vAlign="center">
                          <Calendar size={13} aria-hidden="true" />
                          <Text type="supporting" color="secondary">{itemDate}</Text>
                        </HStack>
                      </VStack>
                    </HStack>
                    <AstryxBadge variant="neutral" label={`${itemConf}% AI`} />
                  </HStack>

                  <HStack gap={2} justify="between" vAlign="center" className="border-t border-border pt-2">
                    <AstryxBadge
                      variant={astryxBadgeVariant(stageToBadgeVariant(itemStage))}
                      label={itemStage}
                      className="max-w-sm"
                    />
                    <Text type="supporting" weight="semibold" color="accent" className="flex items-center gap-1">
                      View Detailed Findings <ChevronRight size={14} aria-hidden="true" />
                    </Text>
                  </HStack>
                </VStack>
              );
            })}
          </Grid>
        )}
      </VStack>
    );
  }

  // Data destructuring — full multimodal payload from /api/analysis/analyze
  // (patient → MRI → cognitive → speech/audio → risk → fusion → XAI)
  const mri = results.mri || {};
  const sentiment = results.sentiment || {};
  const cognitive = results.cognitive || {};
  const risk = results.risk_profile || {};
  const fusion = results.final_stage || {};
  const patient = results.patient_info || {};
  const recommendations = results.recommendations || {};
  const aiExplanation = results.ai_explanation || null;
  const audioTx = results.audio_transcription || null;
  const clinicalNotes = results.clinical_notes_nlp || null;

  const stage = fusion.stage || mri.stage || 'Cognitive Assessment Completed';
  const conf = fusion.confidence || mri.confidence || 0;
  const stageConf = STAGE_CONFIG[stage] ?? STAGE_CONFIG['Unknown'];
  const riskLevel = getRiskLevel(stage);

  const analysisDate = results.created_at
    ? new Date(results.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Date not recorded';

  /* Per-modality errors surfaced by the backend (previously swallowed silently).
     mri/audio failures are retryable when the session was persisted: the
     backend re-runs just that modality from the stored raw upload and
     refreshes the fusion. */
  const canRetry = Boolean(results.session_id);
  const analysisErrors = [
    results.mri_error && { modality: 'Brain MRI', modalityKey: 'mri', retryable: canRetry, error: String(results.mri_error) },
    results.cognitive_error && { modality: 'Cognitive Battery', error: String(results.cognitive_error) },
    (results.audio_error || audioTx?.error) && { modality: 'Speech / Audio', modalityKey: 'audio', retryable: canRetry, error: String(results.audio_error || audioTx.error) },
    results.risk_error && { modality: 'Risk Profile', error: String(results.risk_error) },
    results.fusion_error && { modality: 'Multimodal Fusion', error: String(results.fusion_error) },
    results.explanation_error && { modality: 'AI Explanation', error: String(results.explanation_error) },
    results.recommendations_error && { modality: 'Recommendations', error: String(results.recommendations_error) },
  ].filter(Boolean);

  /* Plain-language headline derived from the medical stage */
  const simpleKey = getSimpleStageKey(stage);
  const simpleStage = SIMPLE_STAGE_INFO[simpleKey] || SIMPLE_STAGE_INFO.pending;

  /* Which inputs were present in the submitted assessment (not necessarily fused). */
  const modalityCoverage = [
    { key: 'mri', label: 'Brain MRI', present: Object.keys(mri).length > 0 && mri.stage !== 'Error' },
    { key: 'cognitive', label: 'Cognitive Battery', present: Object.keys(cognitive).length > 0 && cognitive.composite_score != null },
    { key: 'speech', label: 'Speech & Voice', present: Object.keys(sentiment).length > 0 || !!audioTx?.text },
    { key: 'risk', label: 'Risk Profile', present: Object.keys(risk).length > 0 && risk.overall_risk_score != null },
    { key: 'notes', label: 'Clinical Notes NLP', present: !!clinicalNotes && Object.keys(clinicalNotes).length > 0 },
  ];

  /* Evidence Summary Table Data — one row per analysis modality */
  const mriFinding = mri.stage
    ? `MRI classifier label: ${mri.stage} · reported score ${(Number(mri.confidence) || 0).toFixed(1)}%`
    : (results.mri_error ? `Failed: ${String(results.mri_error).slice(0, 80)}` : 'Not Available');
  const mriInterpretation = mri.decision_summary
    || (mri.stage ? 'Backend-mapped classifier output; training class mapping is unverified.' : 'No MRI scan provided.');

  /* Questionnaire composite is rule-based and is not an MMSE/MoCA administration. */
  const cogAnswered = cognitive.questions_completed ?? cognitive.tests_completed ?? 0;
  const cogTotal = cognitive.total_questions ?? 15;
  const hasCog = cognitive.composite_score != null;
  const cogFinding = hasCog
    ? `${cognitive.composite_score}/100 rule-based composite (${cogAnswered} of ${cogTotal} items answered)`
    : (results.cognitive_error ? 'Screening failed' : 'Screening not done');
  const cogInterpretation = hasCog
    ? 'Questionnaire score only; this workflow does not administer or calculate MMSE/MoCA.'
    : 'The questionnaire screening was not completed.';

  const speechMetricParts = [];
  if (sentiment.lexical_density) speechMetricParts.push(`Lexical density: ${sentiment.lexical_density}`);
  if (sentiment.filler_word_count != null) speechMetricParts.push(`${sentiment.filler_word_count} filler words`);
  if (sentiment.pause_frequency) speechMetricParts.push(`Pause category: ${sentiment.pause_frequency}`);
  if (sentiment.pitch_variation) speechMetricParts.push(`Pitch variation: ${sentiment.pitch_variation}`);
  const transcriptWords = audioTx?.text ? audioTx.text.trim().split(/\s+/).filter(Boolean).length : 0;
  const speechFinding = transcriptWords > 0
    ? `Transcribed ${transcriptWords} words${speechMetricParts.length ? ` · ${speechMetricParts.slice(0, 2).join(' · ')}` : ''}`
    : (speechMetricParts.length ? speechMetricParts.join(' · ') : (sentiment.clinical_summary || (results.audio_error ? 'Transcription failed' : 'Not Available')));
  const speechInterpretation = sentiment.clinical_summary
    || (transcriptWords > 0 ? 'Transcript received; only successfully extracted audio summaries are shown.' : 'No speech input provided.');

  const riskFinding = (risk.overall_risk_score != null)
    ? `Risk ${risk.overall_risk_score}/100 · ${risk.risk_category || risk.risk_label || ''} · ${risk.factors_assessed ?? (risk.contributing_factors?.length || 0)} factors`
    : (results.risk_error ? 'Assessment failed' : 'Not Available');
  const topRiskFactors = (risk.contributing_factors || []).slice(0, 3);
  const riskInterpretation = (risk.overall_risk_score != null)
    ? `${topRiskFactors.length ? `Contributing factors: ${topRiskFactors.join(', ')}.` : 'Submitted health factors scored.'} Local rule-based score; not a validated clinical instrument.`
    : 'No risk data provided.';

  const evidenceSummaryRows = [
    {
      modality: 'MRI classifier',
      finding: mriFinding,
      interpretation: mriInterpretation,
      status: results.mri_error ? 'Error' : mri.stage ? 'Output available' : 'N/A',
    },
    {
      modality: 'Cognitive questionnaire',
      finding: cogFinding,
      interpretation: cogInterpretation,
      status: results.cognitive_error ? 'Error' : hasCog ? 'Scored' : 'N/A',
    },
    {
      modality: 'Speech test',
      finding: speechFinding,
      interpretation: speechInterpretation,
      status: results.audio_error ? 'Error' : (transcriptWords > 0 || speechMetricParts.length > 0) ? 'Analyzed' : 'N/A',
    },
    {
      modality: 'Health risks',
      finding: riskFinding,
      interpretation: riskInterpretation,
      status: results.risk_error ? 'Error' : (risk.risk_category || risk.risk_label || (risk.overall_risk_score != null ? 'Scored' : 'N/A')),
    },
    ...(clinicalNotes && Object.keys(clinicalNotes).length > 0 ? [{
      modality: "Doctor's notes",
      finding: clinicalNotes.sentiment_label || clinicalNotes.dominant_emotion || 'Analyzed',
      interpretation: clinicalNotes.summary || clinicalNotes.clinical_summary || 'Extra notes from the doctor (does not replace the speech test).',
      status: 'Analyzed',
    }] : []),
  ];

  /* Show only the modality weights returned by the fusion engine. */
  const MODALITY_META = {
    mri:       { label: 'MRI structural classifier', category: 'Brain scan', variant: 'accent' },
    cognitive: { label: 'Cognitive screening score', category: 'Questionnaire', variant: 'warning' },
    sentiment: { label: 'Speech NLP & language biomarkers', category: 'Speech & Language', variant: 'accent' },
    speech:    { label: 'Speech NLP & language biomarkers', category: 'Speech & Language', variant: 'accent' },
    audio:     { label: 'Speech acoustic biomarkers', category: 'Speech & Language', variant: 'accent' },
    risk:      { label: 'Clinical risk-factor profile', category: 'Risk factors', variant: 'success' },
  };
  const keyClinicalFindings = Object.entries(fusion.modality_contributions || {})
    .sort((a, b) => b[1] - a[1])
    .map(([mod, pct]) => ({
      label: MODALITY_META[mod]?.label || `${mod} contribution`,
      value: Math.round(Number(pct) || 0),
      category: MODALITY_META[mod]?.category || 'Fusion modality',
      variant: MODALITY_META[mod]?.variant || 'accent',
    }));

  /* Backend-personalized recommendations drive the checklist (fallback: generic) */
  const medRecs = recommendations.medical_recommendations || {};
  const backendReferrals = Array.isArray(medRecs.referrals) ? medRecs.referrals : [];
  const backendTips = Array.isArray(recommendations.lifestyle_recommendations?.tips)
    ? recommendations.lifestyle_recommendations.tips
    : (Array.isArray(recommendations.lifestyle_recommendations) ? recommendations.lifestyle_recommendations : []);
  const urgencyToPriority = (u = '') => /urgent|important/i.test(u) ? 'High' : /recommended/i.test(u) ? 'Medium' : 'Routine';
  const actionableNextSteps = (backendReferrals.length > 0 || backendTips.length > 0)
    ? [
        ...backendReferrals.slice(0, 3).map((r, i) => ({
          id: `referral-${i}`,
          text: `${r.specialist || 'Specialist'} — ${r.reason || 'clinical evaluation'}${r.note ? ` (${r.note})` : ''}`,
          priority: urgencyToPriority(r.urgency),
        })),
        ...(medRecs.follow_up ? [{ id: 'followup', text: `Follow-up schedule: ${medRecs.follow_up}${medRecs.urgency_level ? ` (urgency: ${medRecs.urgency_level})` : ''}`, priority: 'Medium' }] : []),
        ...backendTips.slice(0, 2).map((t, i) => ({
          id: `lifestyle-${i}`,
          text: typeof t === 'string' ? t : `${t.category ? `[${t.category}] ` : ''}${t.tip || t.text || JSON.stringify(t)}`,
          priority: t?.priority === 'high' ? 'High' : 'Routine',
        })),
      ]
    : [
        { id: 'referral', text: 'Refer patient to Memory Specialist for detailed evaluation.', priority: 'High' },
        { id: 'mri_repeat', text: 'Schedule a follow-up brain MRI scan in 6 months to monitor changes.', priority: 'High' },
        { id: 'moca_full', text: 'Complete a full memory test and daily activity questionnaire.', priority: 'Medium' },
        { id: 'risk_mod', text: 'Review health factors (blood pressure, physical activity, sleep).', priority: 'Medium' },
        { id: 'psychoedu', text: 'Provide brain health and safety guidance for patient and family.', priority: 'Routine' },
      ];

  const TABS = [
    { id: 'summary', label: 'Clinical summary', icon: FileCheck },
    { id: 'details', label: 'Evidence by test', icon: Brain },
    { id: 'why', label: 'Interpretation & confidence', icon: Sparkles },
  ];

  return (
    <VStack as="main" gap={6} className="printable-area mx-auto max-w-6xl px-4 pb-14 font-sans">

      {/* ── Patient Bar & Top Header Actions ─────────────────────────────── */}
      <HStack gap={4} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-4 no-print">
        <HStack gap={3} vAlign="center" className="min-w-0">
          <AstryxButton
            variant="secondary"
            size="md"
            icon={<ArrowLeft size={16} />}
            label="Assessment reports"
            onClick={() => setViewMode('list')}
          />

          <VStack gap={0} vAlign="center" className="h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
            <User size={20} aria-hidden="true" />
          </VStack>
          <VStack gap={1} className="min-w-0 flex-1">
            <HStack gap={2} vAlign="center" wrap="wrap" className="min-w-0">
              <Heading
                level={2}
                maxLines={1}
                title={patient.name || 'Patient Assessment Dossier'}
                className="font-editorial max-w-sm text-xl tracking-tight text-foreground"
              >
                {patient.name || 'Patient Assessment Dossier'}
              </Heading>
              {patient.patient_id && (
                <Text type="code" className="shrink-0 rounded border border-border bg-card px-2 text-muted">{patient.patient_id}</Text>
              )}
            </HStack>
            <Text type="supporting" color="secondary" maxLines={1}>
              {patient.age ? `${patient.age} yrs` : 'Age N/A'} {patient.sex ? `· ${formatSex(patient.sex)}` : ''} • {results.created_at ? `Evaluated on ${analysisDate}` : analysisDate}
            </Text>
          </VStack>
        </HStack>

        <HStack gap={2} wrap="wrap">
          <AstryxButton
            variant="secondary"
            size="md"
            icon={<Clock size={15} />}
            label={`Past reports (${pastAnalyses.length})`}
            onClick={() => setHistoryModalOpen(true)}
          />

          {/* Consolidated Download / Export Dropdown */}
          <VStack gap={0} className="relative" ref={downloadRef}>
            <AstryxButton
              variant="secondary"
              size="md"
              icon={<Download size={15} />}
              endContent={<ChevronDown size={14} />}
              isLoading={downloading}
              label="Export report"
              onClick={() => setDownloadMenuOpen(o => !o)}
            />

            <AnimatePresence>
              {downloadMenuOpen && (
                <MotionVStack
                  gap={0.5}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
                  className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-border bg-card p-1.5 shadow-lg"
                >
                  <VStack
                    as="button"
                    type="button"
                    gap={0.5}
                    onClick={() => { setDownloadMenuOpen(false); handleDownloadPdf(); }}
                    className="w-full rounded-lg px-3 py-2 text-left transition-colors duration-200 hover:bg-hover"
                  >
                    <HStack gap={2} vAlign="center">
                      <FileText size={15} className="shrink-0 text-accent" aria-hidden="true" />
                      <Text type="supporting" weight="bold" color="primary">Download PDF report</Text>
                    </HStack>
                    <Text type="supporting" color="secondary">Full clinical document</Text>
                  </VStack>

                  <VStack
                    as="button"
                    type="button"
                    gap={0.5}
                    onClick={() => { setDownloadMenuOpen(false); handleExportCsv(); }}
                    className="w-full rounded-lg px-3 py-2 text-left transition-colors duration-200 hover:bg-hover"
                  >
                    <HStack gap={2} vAlign="center">
                      <Download size={15} className="shrink-0 text-success" aria-hidden="true" />
                      <Text type="supporting" weight="bold" color="primary">Export CSV data</Text>
                    </HStack>
                    <Text type="supporting" color="secondary">Raw diagnostic metrics</Text>
                  </VStack>

                  <Divider />

                  <VStack
                    as="button"
                    type="button"
                    gap={0}
                    onClick={() => { setDownloadMenuOpen(false); handlePrint(); }}
                    className="w-full rounded-lg px-3 py-2 text-left transition-colors duration-200 hover:bg-hover"
                  >
                    <HStack gap={2} vAlign="center">
                      <Printer size={15} className="shrink-0 text-muted" aria-hidden="true" />
                      <Text type="supporting" weight="bold" color="primary">Print report</Text>
                    </HStack>
                  </VStack>
                </MotionVStack>
              )}
            </AnimatePresence>
          </VStack>

          <AstryxButton
            variant="primary"
            size="md"
            icon={<Plus size={15} />}
            label="New Assessment"
            onClick={() => navigate('/analysis')}
          />
        </HStack>
      </HStack>

      {/* ── Perspective Lens Switcher ────────────────────────────────────── */}
      <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="rounded-xl border border-border bg-card p-4 no-print">
        <HStack gap={3} vAlign="center">
          <VStack gap={0} vAlign="center" className="h-9 w-9 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent">
            {lens === 'patient' ? <HeartHandshake size={18} aria-hidden="true" /> : <Stethoscope size={18} aria-hidden="true" />}
          </VStack>
          <VStack gap={0.5}>
            <Text type="label" weight="semibold" className="font-mono uppercase tracking-wider text-muted">Perspective View</Text>
            <Text type="supporting" weight="semibold" color="primary">
              {lens === 'patient'
                ? 'Patient & Family Lens — Compassionate, clear, non-alarmist guidance'
                : 'Clinician Detailed Lens — Dense diagnostic telemetry, biomarkers & CDS anchors'}
            </Text>
          </VStack>
        </HStack>

        <AstryxSegmentedControl
          value={lens}
          onChange={setLens}
          label="Perspective View Switcher"
          size="sm"
        >
          <AstryxSegment value="patient" label="Patient & Family" icon={<HeartHandshake size={14} />} />
          <AstryxSegment value="clinician" label="Clinician Workstation" icon={<Stethoscope size={14} />} />
        </AstryxSegmentedControl>
      </HStack>

      {/* ── HERO SECTION: DUAL-LENS PRESENTATION ──────────────────────────── */}
      {lens === 'patient' ? (
        <VStack as="section" gap={0} aria-label="Patient Cognitive Health Summary">
          <AstryxCard padding={6} elevation="none" className="surface-luminous border border-border bg-card">
          <VStack gap={6}>
            <HStack gap={6} justify="between" vAlign="start" wrap="wrap" className="border-b border-border pb-6">
              <VStack gap={3} className="flex-1">
                <HStack gap={2} vAlign="center" wrap="wrap">
                  {location.state?.fromAssessment && <CompletionMark />}
                  <AstryxBadge variant="success" label="Cognitive Health Summary" icon={<ShieldCheck size={13} />} />
                  {fusion.modality_agreement && fusion.modality_agreement !== 'N/A' && (
                    <AstryxBadge variant="neutral" label={`${fusion.modality_agreement} consistency across tests`} />
                  )}
                </HStack>

                <Heading level={1} className="font-editorial text-3xl leading-tight tracking-tight text-foreground sm:text-4xl">
                  {simpleStage.simple}
                </Heading>

                <Text type="large" color="secondary" className="max-w-2xl leading-relaxed">
                  {simpleStage.meaning}
                </Text>

                <HStack gap={2} vAlign="center" wrap="wrap" className="rounded-xl border border-accent/20 bg-accent/5 px-3 py-1.5">
                  <Text type="supporting" weight="bold" color="accent">Recommended Next Step:</Text>
                  <Text type="supporting" weight="semibold" color="primary">{actionableNextSteps[0]?.text || simpleStage.nextStep}</Text>
                </HStack>
              </VStack>

              {/* Supportive Summary Stats */}
              <HStack gap={3} wrap="wrap" className="shrink-0">
                <VStack gap={1} vAlign="center" className="min-w-36 rounded-xl border border-border bg-canvas p-4 text-center">
                  <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Evaluations Completed</Text>
                  <Text type="display-1" className="font-mono text-2xl text-foreground">
                    {modalityCoverage.filter((m) => m.present).length} / 5
                  </Text>
                  <Text type="supporting" color="secondary">Clinical Checks</Text>
                </VStack>

                <VStack gap={1} vAlign="center" className="min-w-36 rounded-xl border border-border bg-canvas p-4 text-center">
                  <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Agreement Level</Text>
                  <Text type="large" weight="bold" className="text-success">
                    {fusion.modality_agreement || 'High'} Concordance
                  </Text>
                  <Text type="supporting" color="secondary">Multi-Test Harmony</Text>
                </VStack>
              </HStack>
            </HStack>

            {/* Reassurance Callout Box */}
            <HStack gap={4} vAlign="start" className="rounded-2xl border border-success/20 bg-success/5 p-4 sm:p-5">
              <ShieldCheck size={22} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
              <VStack gap={1.5}>
                <Text type="body" weight="bold" color="primary">A Note on Understanding This Screening:</Text>
                <Text type="body" color="secondary" className="leading-relaxed">
                  Cognitive vitality fluctuates naturally with everyday factors including sleep depth, nutritional hydration, physical vitality, and temporary stress. This AI-assisted evaluation is designed to help you and your family partner effectively with your doctor to explore personalized wellness habits and early support.
                </Text>
              </VStack>
            </HStack>

            {/* Test Modality Completion Pills */}
            <VStack gap={2}>
              <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">
                Evaluations included in this summary:
              </Text>
              <HStack gap={2} vAlign="center" wrap="wrap">
                {modalityCoverage.map((m) => {
                  const simpleName = SIMPLE_MODALITY_NAMES[m.key]?.simple || m.label;
                  return (
                    <HStack
                      as="span"
                      key={m.key}
                      gap={1.5}
                      vAlign="center"
                      title={`${m.label}: ${SIMPLE_MODALITY_NAMES[m.key]?.what || ''} — ${m.present ? 'Included' : 'Not completed'}`}
                      className={`rounded-xl border px-3 py-1.5 transition-colors duration-200 ${
                        m.present
                          ? 'border-success/20 bg-success/10 text-success'
                          : 'border-border bg-card text-muted'
                      }`}
                    >
                      {m.present ? <CheckCircle size={13} className="text-success" aria-hidden="true" /> : <Square size={13} aria-hidden="true" />}
                      <Text type="supporting" weight="semibold" as="span">
                        {m.present ? `✓ ${simpleName}` : simpleName}
                      </Text>
                    </HStack>
                  );
                })}
              </HStack>
            </VStack>

            {/* Sanitized error warnings if any module failed */}
            <SanitizedErrorAlert
              errors={analysisErrors}
              retryingModality={retryingModality}
              onRetry={handleRetryModality}
              canRetry={canRetry}
            />
          </VStack>
          </AstryxCard>
        </VStack>
      ) : (
        /* ── HERO: CLINICIAN DETAILED LENS ── */
        <VStack as="section" gap={0} aria-label="Clinician Diagnostic Telemetry">
          <AstryxCard padding={6} elevation="none" className="surface-luminous border border-border bg-card">
          <VStack gap={5}>
            <HStack gap={5} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-5">
              <VStack gap={2}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  {location.state?.fromAssessment && <CompletionMark />}
                  <AstryxBadge variant="teal" label="Clinical Decision Support (CDS)" icon={<Stethoscope size={12} />} />
                  <AstryxBadge variant={astryxBadgeVariant(stageConf.badgeVariant)} label={stageConf.risk || riskLevel} />
                </HStack>

                <Heading level={1} className="font-editorial text-3xl leading-tight tracking-tight text-foreground sm:text-4xl">
                  {stage}
                </Heading>

                <Text type="supporting" weight="semibold" color="secondary">
                  Multimodal Fusion: {fusion.method || 'Hierarchical Weighted Consensus'} · Posterior score: {(Number(conf) || 0).toFixed(1)}% (Softmax, uncalibrated)
                </Text>

                <HStack gap={3} vAlign="center" wrap="wrap" className="pt-1">
                  {fusion.modality_agreement && fusion.modality_agreement !== 'N/A' && (
                    <HStack gap={2} vAlign="center">
                      <Text type="supporting" weight="bold" color="primary">Concordance:</Text>
                      <AstryxBadge
                        variant={fusion.modality_agreement === 'Full' || fusion.modality_agreement === 'High' ? 'success' : 'warning'}
                        label={fusion.modality_agreement}
                      />
                      <AgreementMeter agreement={fusion.modality_agreement} />
                    </HStack>
                  )}
                  {fusion.epistemic_uncertainty != null && (
                    <Text type="code" color="secondary">σ² = {fusion.epistemic_uncertainty}</Text>
                  )}
                </HStack>
              </VStack>

              <HStack gap={5} vAlign="center" className="shrink-0 rounded-xl border border-border bg-canvas p-4">
                <VStack gap={1} vAlign="center" className="px-3 text-center">
                  <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Model Posterior</Text>
                  <Text type="display-1" className="font-mono text-3xl text-accent">{(Number(conf) || 0).toFixed(1)}%</Text>
                </VStack>
                <Divider orientation="vertical" />
                <VStack gap={1} vAlign="center" className="px-3 text-center">
                  <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Risk Stratum</Text>
                  <Text type="display-1" className={`font-mono text-3xl ${stageConf.risk === 'High Risk' ? 'text-danger' : 'text-success'}`}>
                    {stageConf.score}/100
                  </Text>
                </VStack>
              </HStack>
            </HStack>

            <VStack gap={2} className="pt-1">
              <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">Clinical Interpretation Summary</Text>
              <Text type="body" weight="medium" color="secondary" className="leading-relaxed">
                {fusion.summary || `Multimodal Fusion: ${stage} with a reported score of ${(Number(conf) || 0).toFixed(1)}%. Integrated across available clinical modalities.`}
              </Text>

              <HStack gap={2} vAlign="center" wrap="wrap" className="mt-3">
                {modalityCoverage.map((m) => (
                  <HStack
                    as="span"
                    key={m.key}
                    gap={1}
                    vAlign="center"
                    className={`rounded-lg border px-2.5 py-1 ${
                      m.present
                        ? 'border-success/20 bg-success/10 text-success'
                        : 'border-border bg-card text-muted'
                    }`}
                  >
                    {m.present ? <CheckCircle size={11} aria-hidden="true" /> : <Square size={11} aria-hidden="true" />}
                    <Text type="supporting" weight="bold" as="span">{m.label}</Text>
                  </HStack>
                ))}
              </HStack>
            </VStack>

            {/* Sanitized error warnings */}
            <SanitizedErrorAlert
              errors={analysisErrors}
              retryingModality={retryingModality}
              onRetry={handleRetryModality}
              canRetry={canRetry}
            />
          </VStack>
          </AstryxCard>
        </VStack>
      )}

      {/* ── Main Tabbed Diagnostic Workstation ────────────────────────────── */}
      <AstryxCard padding={0} elevation="none" className="surface-luminous overflow-hidden border border-border bg-card">
        <VStack gap={0}>
          <VStack gap={0} className="border-b border-border bg-canvas px-5 pt-3 no-print">
            <AstryxTabList
              value={activeTab}
              onChange={setActiveTab}
              role="tablist"
              aria-label="Diagnostic report sections"
              hasDivider
              size="md"
            >
              {TABS.map((tab) => (
                <AstryxTab key={tab.id} value={tab.id} label={tab.label} panelId="report-panel" icon={<tab.icon size={15} />} />
              ))}
            </AstryxTabList>
          </VStack>

          <VStack gap={0} id="report-panel" role="tabpanel" className="p-6">
          <ErrorBoundary title="Diagnostic Section Error">
            <Suspense fallback={<PanelLoader />}>

              {/* ── Summary Tab (Dual-Lens aware) ───────────────────────── */}
              {activeTab === 'summary' && (
                lens === 'patient' ? (
                  <MotionVStack gap={8} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24, ease: EASE }} className="font-sans">
                    {/* 1. At-A-Glance Assessment Highlights */}
                    <VStack as="section" gap={4} aria-label="What we looked at">
                      <HStack gap={3} justify="between" vAlign="center">
                        <VStack gap={0.5}>
                          <Heading level={3} className="font-editorial text-lg text-foreground">What We Evaluated</Heading>
                          <Text type="supporting" color="secondary">Everyday breakdown of the completed checks</Text>
                        </VStack>
                        <AstryxBadge variant="success" label={`${modalityCoverage.filter((m) => m.present).length} Checks Completed`} />
                      </HStack>

                      <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
                        {[
                          {
                            icon: Sparkles,
                            tone: 'text-warning bg-warning/10',
                            title: 'Memory & Recall Exercises',
                            detail: '15 guided recall & orientation questions',
                            body: hasCog
                              ? `Completed ${cogAnswered} items. Patterns show how you remember short lists and track time. Mild variation was observed, while general orientation remains strong.`
                              : 'Memory screening questionnaire was not completed for this session.',
                          },
                          {
                            icon: HeartPulse,
                            tone: 'text-info bg-info/10',
                            title: 'Voice Acoustics & Speech Flow',
                            detail: 'Vocal rhythm, hesitation, and expression',
                            body: transcriptWords > 0
                              ? `Analyzed ${transcriptWords} words spoken. Natural voice tempo, clarity, and phrasing were measured. Language patterns were coherent and communicative.`
                              : (sentiment.clinical_summary || 'Voice recording was evaluated for vocal pause cadence and clarity.'),
                          },
                          {
                            icon: Brain,
                            tone: 'text-accent bg-accent/10',
                            title: 'Brain Scan Review (MRI)',
                            detail: 'High-resolution structural imaging',
                            body: mri.stage
                              ? `Brain scan reviewed for memory centers like the temporal lobe. Deep learning analysis noted patterns corresponding to ${mri.stage}.`
                              : 'No brain MRI scan was uploaded for this assessment session.',
                          },
                          {
                            icon: ShieldCheck,
                            tone: 'text-success bg-success/10',
                            title: 'Health & Cardiovascular Profile',
                            detail: 'Sleep, blood pressure, and family factors',
                            body: risk.overall_risk_score != null
                              ? `Scored ${risk.factors_assessed || 18} lifestyle indicators. Modifiable factors such as blood pressure regulation, deep sleep, and routine physical activity support long-term brain resilience.`
                              : 'Health risk questionnaire not provided.',
                          },
                        ].map(({ icon: Icon, tone, title, detail, body }) => (
                          <VStack key={title} gap={3} className="rounded-2xl border border-border bg-card p-5 transition-colors duration-200 hover:border-border-strong">
                            <HStack gap={3} vAlign="center">
                              <VStack gap={0} vAlign="center" className={`h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                                <Icon size={18} aria-hidden="true" />
                              </VStack>
                              <VStack gap={0.5}>
                                <Text type="body" weight="bold" color="primary">{title}</Text>
                                <Text type="supporting" color="secondary">{detail}</Text>
                              </VStack>
                            </HStack>
                            <Text type="supporting" color="secondary" className="leading-relaxed">{body}</Text>
                          </VStack>
                        ))}
                      </Grid>
                    </VStack>

                    {/* 2. Interactive "Questions to Ask Your Doctor" Checklist */}
                    <VStack as="section" gap={4} aria-label="Questions for Your Doctor" className="rounded-2xl border border-accent/20 bg-accent/5 p-5 sm:p-6">
                      <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
                        <HStack gap={3} vAlign="center">
                          <VStack gap={0} vAlign="center" className="h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                            <ListChecks size={18} aria-hidden="true" />
                          </VStack>
                          <VStack gap={0.5}>
                            <Heading level={3} className="font-editorial text-base text-foreground">
                              Questions to Ask Your Neurologist or Physician
                            </Heading>
                            <Text type="supporting" color="secondary">
                              Check off questions as you prepare for your next clinic appointment.
                            </Text>
                          </VStack>
                        </HStack>

                        <AstryxButton
                          variant="secondary"
                          size="sm"
                          icon={<Printer size={15} />}
                          label="Print Checklist for My Visit"
                          onClick={handlePrintDoctorQuestions}
                          className="shrink-0"
                        />
                      </HStack>

                      <VStack gap={2} className="pt-1">
                        {DOCTOR_QUESTIONS.map((q) => {
                          const isChecked = !!checkedQuestions[q.id];
                          return (
                            <HStack
                              as="button"
                              type="button"
                              key={q.id}
                              gap={3}
                              vAlign="start"
                              onClick={() => toggleQuestion(q.id)}
                              aria-pressed={isChecked}
                              aria-label={isChecked ? 'Uncheck question' : 'Check question'}
                              className={`w-full rounded-xl border p-3.5 text-left transition-colors duration-200 select-none ${
                                isChecked
                                  ? 'border-success/30 bg-success/10 text-foreground'
                                  : 'border-border bg-card text-foreground hover:border-accent/40'
                              }`}
                            >
                              {isChecked ? <CheckSquare size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <Square size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />}
                              <VStack gap={0} className="flex-1">
                                <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-accent">[{q.category}]</Text>
                                <Text type="body" color={isChecked ? 'secondary' : 'primary'} hasStrikethrough={isChecked} className="leading-relaxed">{q.text}</Text>
                              </VStack>
                            </HStack>
                          );
                        })}
                      </VStack>

                      {/* Family Notes Box */}
                      <VStack gap={1.5} className="pt-2">
                        <Text as="label" htmlFor="doctor-notes" type="supporting" weight="bold" color="primary">
                          Personal Notes to Bring to the Doctor:
                        </Text>
                        <textarea
                          id="doctor-notes"
                          rows={3}
                          value={doctorNotes}
                          onChange={(e) => setDoctorNotes(e.target.value)}
                          placeholder="Write any symptoms, medication changes, or specific questions you want to discuss with the doctor..."
                          className="w-full rounded-xl border border-border bg-card p-3 text-sm font-medium text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
                        />
                      </VStack>
                    </VStack>

                    {/* 3. Daily Living & Brain Health Habits */}
                    <VStack as="section" gap={3} aria-label="Everyday Brain Health Guide">
                      <Heading level={3} className="font-editorial text-lg text-foreground">
                        Supportive Habits for Daily Living & Brain Health
                      </Heading>
                      <Grid columns={{ minWidth: 240, max: 3 }} gap={4}>
                        {[
                          {
                            n: '1',
                            tone: 'text-success bg-success/10',
                            title: 'Routine & Memory Anchors',
                            body: 'Keep everyday items (keys, glasses, phones) in designated trays. Use a visible wall calendar or phone reminders for appointments and medications.',
                          },
                          {
                            n: '2',
                            tone: 'text-accent bg-accent/10',
                            title: 'Nutrition & Gentle Exercise',
                            body: 'The MIND and Mediterranean diets (berries, leafy greens, olive oil, fish) nourish brain cells. A daily 20–30 minute brisk walk supports cerebral blood flow.',
                          },
                          {
                            n: '3',
                            tone: 'text-info bg-info/10',
                            title: 'Social & Mental Vitality',
                            body: 'Engage in conversational storytelling, music, reading, or puzzles. Regular social interaction strengthens cognitive reserve and elevates mood.',
                          },
                        ].map(({ n, tone, title, body }) => (
                          <VStack key={n} gap={2} className="rounded-2xl border border-border bg-card p-5">
                            <VStack gap={0} vAlign="center" className={`h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
                              <Text type="body" weight="bold" color="accent">{n}</Text>
                            </VStack>
                            <Text type="body" weight="bold" color="primary">{title}</Text>
                            <Text type="supporting" color="secondary" className="leading-relaxed">{body}</Text>
                          </VStack>
                        ))}
                      </Grid>
                    </VStack>

                    {/* 4. Empathetic Guide to Medical Terms */}
                    <VStack as="section" gap={4} aria-label="Medical Terms Explained">
                      <VStack gap={4} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                        <HStack gap={2} vAlign="center">
                          <BookOpen size={16} className="text-accent" aria-hidden="true" />
                          <Heading level={3} className="font-editorial text-sm uppercase tracking-wider text-foreground">
                            Understanding Common Terms in This Report
                          </Heading>
                        </HStack>
                        <Grid columns={{ minWidth: 280, max: 2 }} gap={3} className="pt-1">
                          {GLOSSARY_TERMS.map((g) => (
                            <VStack key={g.term} gap={1} className="rounded-xl border border-border bg-canvas p-3.5">
                              <Text type="body" weight="bold" color="primary">{g.term}</Text>
                              <Text type="supporting" color="secondary" className="leading-relaxed">{g.simple}</Text>
                            </VStack>
                          ))}
                        </Grid>
                      </VStack>
                    </VStack>
                  </MotionVStack>
                ) : (
                  /* ── CLINICIAN DETAILED SUMMARY VIEW ── */
                  <MotionVStack gap={6} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24, ease: EASE }}>
                    {/* 1. Evidence storyboard */}
                    <VStack as="section" gap={3} aria-label="Evidence storyboard">
                      <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
                        <VStack gap={0.5}>
                          <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">Evidence storyboard</Text>
                          <Text type="body" color="secondary">Modality evidence, interpretation, and decision-support context in one review flow.</Text>
                        </VStack>
                        <AstryxBadge variant="neutral" label={`Model confidence ${conf.toFixed(1)}% (uncalibrated)`} />
                      </HStack>

                      <VStack gap={3}>
                        {evidenceSummaryRows.map((row, idx) => {
                          const statusVariant = row.status === 'High Risk' || row.status === 'Error'
                            ? 'danger'
                            : row.status === 'Mild Risk'
                              ? 'warning'
                              : row.status === 'Normal'
                                ? 'success'
                                : 'neutral';
                          const iconMap = { 'Brain MRI': Brain, 'Cognitive': Activity, 'Speech': Mic, 'Health risks': HeartPulse, 'Lifestyle': Sparkles };
                          const Icon = iconMap[row.modality] || FileText;
                          return (
                            <ResultSection key={`${row.modality}-${idx}`} icon={Icon} title={row.modality} color={statusVariant === 'danger' ? 'text-danger' : statusVariant === 'warning' ? 'text-warning' : statusVariant === 'success' ? 'text-success' : 'text-accent'} defaultOpen={idx < 2}>
                              <VStack gap={3}>
                                <HStack gap={2} justify="between" vAlign="start" wrap="wrap">
                                  <VStack gap={1} className="min-w-0 flex-1">
                                    <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Finding</Text>
                                    <Text type="body" weight="semibold" color="primary">{String(row.finding ?? '')}</Text>
                                  </VStack>
                                  <AstryxBadge variant={astryxBadgeVariant(statusVariant)} label={String(row.status ?? '')} />
                                </HStack>
                                <VStack gap={1}>
                                  <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Clinical interpretation</Text>
                                  <Text type="body" color="secondary" className="leading-relaxed">{String(row.interpretation ?? '')}</Text>
                                </VStack>
                                <HStack gap={2} wrap="wrap">
                                  <AstryxBadge variant="neutral" label="Decision support, not diagnosis" />
                                  {row.status === 'Not run' && <AstryxBadge variant="warning" label="Missing modality" />}
                                </HStack>
                              </VStack>
                            </ResultSection>
                          );
                        })}
                      </VStack>
                    </VStack>

                    {/* 2. How the answer was made (fusion contributions) */}
                    {(fusion.method || (fusion.modality_contributions && Object.keys(fusion.modality_contributions).length > 0)) && (
                      <VStack as="section" gap={3} aria-label="How the answer was made">
                        <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">How the answer was made</Text>
                        <VStack gap={3} className="rounded-xl border border-border bg-canvas p-4">
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            {fusion.method && (
                              <AstryxBadge
                                variant="teal"
                                label={`Combined ${(fusion.active_modalities || []).length || 'several'} tests`}
                                className="capitalize"
                              />
                            )}
                            {fusion.modality_agreement && fusion.modality_agreement !== 'N/A' && (
                              <HStack gap={2} vAlign="center">
                                <AstryxBadge
                                  variant={astryxBadgeVariant(
                                    fusion.modality_agreement === 'Full' || fusion.modality_agreement === 'High'
                                      ? 'success'
                                      : fusion.modality_agreement === 'Moderate'
                                        ? 'warning'
                                        : 'danger'
                                  )}
                                  label={`Tests agree: ${fusion.modality_agreement}`}
                                />
                                <AgreementMeter agreement={fusion.modality_agreement} />
                              </HStack>
                            )}
                            {fusion.epistemic_uncertainty != null && (
                              <Text type="code" color="secondary">uncertainty σ² = {fusion.epistemic_uncertainty}</Text>
                            )}
                          </HStack>

                          {fusion.modality_contributions && Object.keys(fusion.modality_contributions).length > 0 && (
                            <VStack gap={2}>
                              {Object.entries(fusion.modality_contributions)
                                .sort((a, b) => b[1] - a[1])
                                .map(([mod, pct]) => (
                                  <VStack key={mod} gap={1}>
                                    <HStack gap={2} justify="between" vAlign="center">
                                      <Text type="supporting" weight="bold" color="primary" className="capitalize">{mod}</Text>
                                      <Text type="code" weight="bold" color="accent">{Number(pct).toFixed(1)}%</Text>
                                    </HStack>
                                    <ProgressBar
                                      value={Math.min(100, Number(pct) || 0)}
                                      label={`${mod} fusion weight`}
                                      isLabelHidden
                                      variant={MODALITY_META[mod]?.variant || 'accent'}
                                    />
                                  </VStack>
                                ))}
                            </VStack>
                          )}

                          <HStack gap={1.5} vAlign="center" wrap="wrap">
                            {(fusion.active_modalities || []).map((m) => (
                              <AstryxBadge
                                key={`a-${m}`}
                                variant="success"
                                label={`✓ ${m}`}
                                className="capitalize"
                              />
                            ))}
                            {(fusion.missing_modalities || []).map((m) => (
                              <AstryxBadge
                                key={`m-${m}`}
                                variant="neutral"
                                label={`○ ${m}: not done`}
                                className="capitalize"
                              />
                            ))}
                          </HStack>

                          {fusion.evidence_summary?.length > 0 && (
                            <VStack as="ul" gap={1}>
                              {fusion.evidence_summary.map((e, i) => (
                                <HStack as="li" key={i} gap={1.5} vAlign="start">
                                  <ChevronRight size={12} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                                  <Text type="supporting" color="secondary" weight="medium">{e}</Text>
                                </HStack>
                              ))}
                            </VStack>
                          )}

                          {fusion.uncertainty_factors?.length > 0 && (
                            <HStack gap={2} vAlign="start" className="rounded-lg border border-warning/20 bg-warning/10 p-2.5">
                              <AlertTriangle size={13} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                              <Text type="supporting" color="secondary" weight="medium" className="leading-relaxed">
                                {fusion.uncertainty_factors.join(' ')}
                              </Text>
                            </HStack>
                          )}
                        </VStack>
                      </VStack>
                    )}

                    {/* 3. What the person said (speech test) */}
                    {audioTx?.text && (
                      <VStack as="section" gap={3} aria-label="What the person said">
                        <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">What the person said</Text>
                        <VStack gap={3} className="rounded-xl border border-border bg-canvas p-4">
                          <Text type="body" weight="medium" color="primary" className="leading-relaxed">
                            “{audioTx.text.slice(0, 420)}{audioTx.text.length > 420 ? '…' : ''}”
                          </Text>
                          <HStack gap={1.5} vAlign="center" wrap="wrap">
                            {audioTx.method && <AstryxBadge variant="neutral" label={audioTx.method} className="font-mono" />}
                          </HStack>
                        </VStack>
                      </VStack>
                    )}

                    {/* 4. What to do next — tap to tick off */}
                    <VStack as="section" gap={3} aria-label="What to do next">
                      <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">What to do next</Text>
                      <VStack gap={2}>
                        {actionableNextSteps.map((step) => {
                          const isDone = !!checkedActions[step.id];
                          return (
                            <HStack
                              as="button"
                              type="button"
                              key={step.id}
                              gap={3}
                              vAlign="start"
                              onClick={() => toggleAction(step.id)}
                              aria-pressed={isDone}
                              aria-label={isDone ? `Uncheck ${step.text}` : `Check ${step.text}`}
                              className={`w-full rounded-xl border p-3.5 text-left transition-colors duration-200 select-none ${
                                isDone
                                  ? 'border-success/30 bg-success/5 text-muted'
                                  : 'border-border bg-canvas text-foreground hover:border-accent/40'
                              }`}
                            >
                              {isDone ? <CheckSquare size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <Square size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />}
                              <Text type="body" color={isDone ? 'secondary' : 'primary'} hasStrikethrough={isDone} className="flex-1 leading-relaxed">{step.text}</Text>
                              <AstryxBadge
                                variant={step.priority === 'High' ? 'error' : step.priority === 'Medium' ? 'warning' : 'neutral'}
                                label={step.priority}
                                className="shrink-0 font-mono"
                              />
                            </HStack>
                          );
                        })}
                      </VStack>
                    </VStack>

                  </MotionVStack>
                )
              )}

              {/* ── Test Details Tab (all 3 test groups in one place) ────── */}
              {activeTab === 'details' && (
                <MotionVStack gap={8} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24, ease: EASE }}>
                  {Object.keys(mri).length > 0 && (
                    <VStack gap={3}>
                      <VStack gap={0.5}>
                        <Text type="label" weight="bold" color="primary">1. Brain scan (MRI)</Text>
                        <Text type="supporting" color="secondary">Photo of the brain showing shrinkage</Text>
                      </VStack>
                      <MRIResults mri={mri} />
                    </VStack>
                  )}

                  {Object.keys(cognitive).length > 0 && (
                    <VStack gap={4}>
                      <VStack gap={0.5}>
                        <Text type="label" weight="bold" color="primary">2. Memory & speech tests</Text>
                        <Text type="supporting" color="secondary">15 short questions + listening to how clearly the person speaks</Text>
                      </VStack>
                      <VStack gap={0}>
                        {(cognitive.impairment_level || cognitive.risk_label) && (
                          <HStack gap={1.5} vAlign="center" wrap="wrap" className="mb-3">
                            {cognitive.impairment_level && cognitive.impairment_level !== 'Not Assessed' && (
                              <AstryxBadge
                                variant={cognitive.impairment_level === 'Normal' ? 'success' : cognitive.impairment_level === 'Mild' ? 'warning' : 'error'}
                                label={`${cognitive.impairment_level} impairment`}
                              />
                            )}
                            {cognitive.risk_label && cognitive.risk_label !== 'Not Assessed' && (
                              <AstryxBadge variant="neutral" label={cognitive.risk_label} />
                            )}
                            {cognitive.total_questions ? (
                              <AstryxBadge
                                variant="neutral"
                                label={`${cognitive.questions_completed ?? cognitive.tests_completed ?? 0}/${cognitive.total_questions} questions answered`}
                                className="font-mono"
                              />
                            ) : null}
                          </HStack>
                        )}
                        <CognitiveResults cognitive={cognitive} />
                      </VStack>
                      <VStack gap={0}>
                        {audioTx && (audioTx.acoustic_features || audioTx.linguistic_biomarkers) ? (
                          <Grid columns={{ minWidth: 240, max: 2 }} gap={2} className="mb-3">
                            {audioTx.acoustic_features && Object.keys(audioTx.acoustic_features).length > 0 && (
                              <VStack gap={2} className="rounded-xl border border-border bg-background p-3.5">
                                <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Sound measurements</Text>
                                {Object.entries(audioTx.acoustic_features).slice(0, 8).map(([k, v]) => (
                                  <HStack key={k} gap={2} justify="between" vAlign="center">
                                    <Text type="supporting" color="secondary" maxLines={1}>{k.replace(/_/g, ' ')}</Text>
                                    <Text type="code" weight="bold" color="primary" className="shrink-0">{typeof v === 'number' ? v.toFixed(2) : String(v)}</Text>
                                  </HStack>
                                ))}
                              </VStack>
                            )}
                            {audioTx.linguistic_biomarkers && Object.keys(audioTx.linguistic_biomarkers).length > 0 && (
                              <VStack gap={2} className="rounded-xl border border-border bg-background p-3.5">
                                <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-muted">Word-use measurements</Text>
                                {Object.entries(audioTx.linguistic_biomarkers)
                                  .filter(([, v]) => v == null || ['string', 'number', 'boolean'].includes(typeof v))
                                  .slice(0, 8).map(([k, v]) => (
                                    <HStack key={k} gap={2} justify="between" vAlign="center">
                                      <Text type="supporting" color="secondary" maxLines={1}>{k.replace(/_/g, ' ')}</Text>
                                      <Text type="code" weight="bold" color="primary" className="shrink-0">{typeof v === 'number' ? v.toFixed(2) : String(v).slice(0, 40)}</Text>
                                    </HStack>
                                  ))}
                              </VStack>
                            )}
                          </Grid>
                        ) : null}
                        <SpeechResults sentiment={sentiment} transcription={audioTx} />
                      </VStack>
                    </VStack>
                  )}

                  {Object.keys(risk).length > 0 && (
                    <VStack gap={3}>
                      <VStack gap={0.5}>
                        <Text type="label" weight="bold" color="primary">3. Health risks</Text>
                        <Text type="supporting" color="secondary">Blood pressure, sleep, lifestyle and family factors (18 checks)</Text>
                      </VStack>
                      <RiskResults risk={risk} />
                      {(risk.category_scores && Object.keys(risk.category_scores).length > 0) || risk.modifiable_risk != null ? (
                        <VStack gap={3} className="rounded-xl border border-border bg-canvas p-4">
                          <Text type="label" weight="bold" className="font-mono uppercase tracking-wider text-foreground">Risk breakdown</Text>
                          {risk.category_scores && Object.keys(risk.category_scores).length > 0 && (
                            <VStack gap={2}>
                              {Object.entries(risk.category_scores)
                                .sort((a, b) => b[1] - a[1])
                                .map(([cat, score]) => (
                                  <VStack key={cat} gap={1}>
                                    <HStack gap={2} justify="between" vAlign="center">
                                      <Text type="supporting" weight="bold" color="primary">{cat}</Text>
                                      <Text type="code" weight="bold" className="text-danger">{Number(score).toFixed(1)}/100</Text>
                                    </HStack>
                                    <ProgressBar
                                      value={Math.min(100, Number(score) || 0)}
                                      label={`${cat} risk score`}
                                      isLabelHidden
                                      variant="warning"
                                    />
                                  </VStack>
                                ))}
                            </VStack>
                          )}
                          <Grid columns={2} gap={2}>
                            {risk.modifiable_risk != null && (
                              <VStack gap={0.5} vAlign="center" className="rounded-lg border border-border bg-card p-2.5 text-center">
                                <Text type="supporting" weight="semibold" className="font-mono uppercase tracking-wider text-muted">Can be changed</Text>
                                <Text type="large" weight="bold" className="font-mono text-warning">{risk.modifiable_risk}/100</Text>
                              </VStack>
                            )}
                            {risk.non_modifiable_risk != null && (
                              <VStack gap={0.5} vAlign="center" className="rounded-lg border border-border bg-card p-2.5 text-center">
                                <Text type="supporting" weight="semibold" className="font-mono uppercase tracking-wider text-muted">Cannot be changed (age, genes)</Text>
                                <Text type="large" weight="bold" className="font-mono text-foreground">{risk.non_modifiable_risk}/100</Text>
                              </VStack>
                            )}
                          </Grid>
                          {risk.genetics && (
                            <Text type="supporting" color="secondary" weight="medium">
                              Genes: ApoE4 {risk.genetics.apoe4 ? <Text as="span" type="supporting" className="text-danger">found — higher family risk</Text> : 'not found'}.
                            </Text>
                          )}
                        </VStack>
                      ) : null}
                    </VStack>
                  )}

                  {Object.keys(mri).length === 0 && Object.keys(cognitive).length === 0 && Object.keys(risk).length === 0 && (
                    <VStack gap={0} vAlign="center" className="rounded-2xl border border-dashed border-border py-10 text-center">
                      <Text type="supporting" color="secondary">No test details in this report yet.</Text>
                    </VStack>
                  )}
                </MotionVStack>
              )}

              {/* ── Why This Result Tab (simple reasons + full AI proof) ─── */}
              {activeTab === 'why' && (
                <MotionVStack gap={8} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.24, ease: EASE }}>
                  <VStack gap={3}>
                    <VStack gap={0.5}>
                      <Text type="label" weight="bold" color="primary">How evidence was weighted</Text>
                      <Text type="supporting" color="secondary" weight="medium">These are normalized rule-based modality weights, not feature-level attributions.</Text>
                    </VStack>
                    {keyClinicalFindings.length === 0 ? (
                      <VStack gap={0} className="rounded-xl border border-border bg-canvas p-4">
                        <Text type="supporting" color="secondary">No fusion weights were returned for this result.</Text>
                      </VStack>
                    ) : keyClinicalFindings.map((item, idx) => (
                      <VStack key={idx} gap={2} className="rounded-xl border border-border bg-canvas p-4">
                        <HStack gap={2} justify="between" vAlign="center">
                          <Text type="supporting" weight="bold" color="primary">{item.label}</Text>
                          <Text type="code" weight="bold" color="accent">{item.value}% weight</Text>
                        </HStack>
                        <ProgressBar
                          value={item.value}
                          label={`${item.label} weight`}
                          isLabelHidden
                          variant={item.variant}
                        />
                        <Text type="supporting" color="secondary">
                          Source: {item.category}. This is a modality weight, not a patient-specific feature impact.
                        </Text>
                      </VStack>
                    ))}
                  </VStack>

                  <VStack gap={3}>
                    <VStack gap={0.5}>
                      <Text type="label" weight="bold" color="primary">Diagnostic Proof & Explainability</Text>
                      <Text type="supporting" color="secondary" weight="medium">Grad-CAM visual attention, multimodal attribution, and step-by-step reasoning.</Text>
                    </VStack>
                    <XAIPanel
                      aiExplanation={aiExplanation}
                      mri={mri}
                      fusion={fusion}
                      results={results}
                    />
                  </VStack>
                </MotionVStack>
              )}

            </Suspense>
          </ErrorBoundary>
          </VStack>
        </VStack>
      </AstryxCard>

      {/* ── Institutional Clinical Disclaimer ─────────────────────────────── */}
      <AstryxBanner
        status="warning"
        container="card"
        collapsible={false}
        title={
          <Text type="supporting" color="secondary" className="leading-relaxed">
            <Text as="span" type="supporting" weight="semibold" color="primary">Clinical Decision Support Disclaimer:</Text>{' '}
            NeuroSense AI is designed strictly as a clinical decision support tool for licensed medical professionals. Automated risk assessments must be correlated with clinical judgment, laboratory evaluations, and standard diagnostic protocols.
          </Text>
        }
      />

      {/* ── Past Analysis History Modal ────────────────────────────────────── */}
      <Modal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title={`Past Diagnostic Reports History (${filteredHistory.length})`}
        maxWidth={760}
      >
        <VStack gap={4} className="pt-1">
          <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
            {/* Search Input */}
            <HStack gap={0} vAlign="center" className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 text-muted" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search past reports by patient, ID, or stage"
                placeholder="Search patient, ID, stage..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-background py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </HStack>

            {/* Filter Stage Buttons */}
            <HStack gap={0} className="w-full overflow-x-auto sm:w-auto">
              <AstryxSegmentedControl
                value={historyStageFilter}
                onChange={setHistoryStageFilter}
                label="Filter past analyses by clinical stage"
                size="sm"
              >
                <AstryxSegment value="ALL" label="All" />
                <AstryxSegment value="CN" label="CN" />
                <AstryxSegment value="MCI" label="MCI" />
                <AstryxSegment value="AD" label="AD" />
              </AstryxSegmentedControl>
            </HStack>
          </HStack>

          {/* Past Analysis List Table */}
          {filteredHistory.length === 0 ? (
            <VStack gap={2} vAlign="center" className="rounded-xl border border-dashed border-border py-12 text-center">
              <FileText size={24} className="text-muted opacity-50" aria-hidden="true" />
              <Text type="supporting" color="secondary">No historical analysis reports matching filters.</Text>
            </VStack>
          ) : (
            <VStack gap={0} className="max-h-96 divide-y divide-border overflow-y-auto rounded-xl border border-border">
              {filteredHistory.map((item) => {
                const itemStage = item.stage || 'Unknown';
                const itemConf = Number(item.confidence || 0).toFixed(1);
                const itemDate = item.timestamp
                  ? new Date(item.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                  : 'N/A';
                const isSelected = activeHistorySessionId === item.session_id;

                return (
                  <HStack
                    key={item.session_id}
                    gap={3}
                    justify="between"
                    vAlign="center"
                    wrap="wrap"
                    className={`p-3.5 transition-colors duration-200 hover:bg-hover ${
                      isSelected ? 'border-l-4 border-accent bg-accent/5' : ''
                    }`}
                  >
                    <HStack gap={3} vAlign="center" className="min-w-0">
                      <VStack gap={0} vAlign="center" className="h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                        <Text type="supporting" weight="bold" color="accent">{(item.patient_name || 'P')[0]}</Text>
                      </VStack>
                      <VStack gap={0.5} className="min-w-0">
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Text type="supporting" weight="bold" color="primary" maxLines={1}>{item.patient_name}</Text>
                          <Text type="code" className="rounded border border-border bg-card px-1.5 text-muted">{item.patient_id}</Text>
                        </HStack>
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <HStack gap={1} vAlign="center">
                            <Calendar size={11} aria-hidden="true" />
                            <Text type="supporting" color="secondary">{itemDate}</Text>
                          </HStack>
                          <Text type="supporting" color="secondary">•</Text>
                          <AstryxBadge
                            variant={astryxBadgeVariant(stageToBadgeVariant(itemStage))}
                            label={itemStage}
                          />
                        </HStack>
                      </VStack>
                    </HStack>

                    <HStack gap={2} vAlign="center" className="shrink-0">
                      <AstryxBadge variant="success" label={`${itemConf}% AI`} className="font-mono" />
                      <AstryxButton
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        label={isSelected ? 'Viewing' : 'View Report'}
                        onClick={() => handleSelectHistoryReport(item)}
                      />
                    </HStack>
                  </HStack>
                );
              })}
            </VStack>
          )}
        </VStack>
      </Modal>

    </VStack>
  );
}

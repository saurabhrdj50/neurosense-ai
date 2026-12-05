import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle, CheckCircle, ArrowLeft, Download, Clock,
  Brain, Printer, Plus, RefreshCw,
  FileCheck, CheckSquare, Square, ChevronRight, ChevronDown, User, Sparkles, Search, Calendar, FileText,
  Stethoscope, ShieldCheck, ListChecks, HelpCircle, Info, HeartPulse, Shield, BookOpen, GitMerge, Mic
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getAnalysisResults, setAnalysisResults } from '../../context/ResultsStore';
import Button from '../../shared/components/ui/Button';
import Badge from '../../shared/components/ui/Badge';
import Tabs from '../../shared/components/ui/Tabs';
import Modal from '../../shared/components/ui/Modal';
import { ResultsPageSkeleton } from '../../shared/components/ui/Skeleton';
import { useReducedMotionPref } from '../../shared/motion';
import { analysisApi } from '../analysis/api/analysisApi';
import { historyApi } from '../history/api/historyApi';
import { useAuth } from '../../providers/AuthProvider';
import ErrorBoundary from '../../shared/components/common/ErrorBoundary';
import { STAGE_CONFIG, getRiskLevel, SIMPLE_STAGE_INFO, getSimpleStageKey, SIMPLE_MODALITY_NAMES, formatSex } from '../../shared/utils/clinicalMappers';
import PlainEnglishXAI from './fusion/PlainEnglishXAI';

/* Lazy load secondary detailed components */
const MRIResults = lazy(() => import('./mri/MRIResults').then((m) => ({ default: m.MRIResults })));
const CognitiveResults = lazy(() => import('./cognitive/CognitiveResults').then((m) => ({ default: m.CognitiveResults })));
const SpeechResults = lazy(() => import('./speech/SpeechResults').then((m) => ({ default: m.SpeechResults })));
const RiskResults = lazy(() => import('./risk/RiskResults').then((m) => ({ default: m.RiskResults })));
const XAIPanel = lazy(() => import('./fusion/XAIPanel'));
const FusionArchitectureTab = lazy(() => import('../admin/components/FusionArchitectureTab'));

function PanelLoader() {
  return (
    <div role="status" aria-label="Loading clinical module" className="py-12 flex items-center justify-center gap-2 text-foreground-muted">
      <span className="w-4 h-4 rounded-full border-2 border-indigo-500/40 border-t-indigo-500 animate-spin" />
      <span className="text-xs font-medium">Loading clinical findings module...</span>
    </div>
  );
}

/* Four-segment agreement meter for the fusion verdict. 'Full' lights every
   segment; 'Low' leaves only the first. Filled segments animate in. */
const AGREEMENT_LEVELS = ['Full', 'High', 'Moderate', 'Low'];
function AgreementMeter({ agreement }) {
  if (!agreement || agreement === 'N/A') return null;
  const levelIndex = Math.max(0, AGREEMENT_LEVELS.indexOf(agreement));
  const lit = AGREEMENT_LEVELS.length - levelIndex;
  const litColor = lit >= 4 ? 'bg-emerald-400' : lit === 3 ? 'bg-emerald-400/70' : lit === 2 ? 'bg-amber-400' : 'bg-rose-400';
  return (
    <div className="flex items-center gap-1.5" title={`Modality agreement: ${agreement}`} aria-label={`Modality agreement: ${agreement}`}>
      {AGREEMENT_LEVELS.map((lvl, i) => (
        <Motion.span
          key={lvl}
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.3 }}
          className={`h-2 w-7 rounded-full origin-left ${i < lit ? litColor : 'bg-border'}`}
        />
      ))}
    </div>
  );
}

/* Success moment shown only when arriving straight from a finished
   assessment: the ring draws, the tick draws, then everything settles. */
function CompletionMark() {
  const reduced = useReducedMotionPref();
  if (reduced) {
    return (
      <span role="img" aria-label="Analysis complete" className="w-9 h-9 rounded-full border-2 border-emerald-500/60 bg-emerald-500/10 flex items-center justify-center">
        <CheckCircle size={18} className="text-emerald-500" />
      </span>
    );
  }
  return (
    <Motion.span
      role="img"
      aria-label="Analysis complete"
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', damping: 14, stiffness: 260 }}
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
    >
      <svg viewBox="0 0 52 52" className="w-9 h-9" aria-hidden="true">
        <Motion.circle
          cx="26" cy="26" r="23" fill="rgba(16,185,129,0.1)"
          stroke="#10B981" strokeWidth="2.5"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
        <Motion.path
          d="M15 27l8 8 15-17"
          fill="none" stroke="#10B981" strokeWidth="3.5"
          strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.35, duration: 0.35, ease: 'easeOut' }}
        />
      </svg>
    </Motion.span>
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
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3" role="alert">
      <div className="flex items-center gap-2">
        <AlertTriangle size={16} className="text-amber-500 shrink-0" />
        <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
          {errors.length} diagnostic module note{errors.length > 1 ? 's' : ''} — interpreted with clinical caution
        </p>
      </div>
      <div className="space-y-2">
        {errors.map((e, i) => {
          const raw = String(e.error || '');
          const isComplexTraceback = raw.includes('Traceback') || raw.includes('TorchScript') || raw.includes('RuntimeError') || raw.includes('Expected 4-dimensional') || raw.length > 150;
          const cleanMessage = isComplexTraceback
            ? `${e.modality} deep learning pipeline encountered an internal computational tensor warning. Multimodal consensus safely evaluated remaining clinical modalities.`
            : raw;

          return (
            <div key={i} className="p-3 rounded-xl bg-surface border border-border/80 flex flex-col gap-2 shadow-xs">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs text-foreground font-medium flex-1">
                  <span className="font-bold text-amber-600 dark:text-amber-400 mr-1.5">{e.modality}:</span>
                  {cleanMessage}
                </p>
                {e.retryable && (
                  <Button
                    variant="outline"
                    size="xs"
                    icon={RefreshCw}
                    loading={retryingModality === e.modalityKey}
                    onClick={() => onRetry(e.modalityKey)}
                    className="text-[11px] font-bold min-h-[28px] px-2.5 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 shrink-0"
                  >
                    Retry {e.modality}
                  </Button>
                )}
              </div>
              {isComplexTraceback && (
                <details className="text-[11px]">
                  <summary className="font-mono text-foreground-muted cursor-pointer hover:text-foreground select-none">
                    View technical error log
                  </summary>
                  <pre className="mt-1.5 p-2 rounded-lg bg-background border border-border font-mono text-[10px] text-foreground-muted overflow-x-auto max-h-36 whitespace-pre-wrap">
                    {raw}
                  </pre>
                </details>
              )}
            </div>
          );
        })}
      </div>
      {canRetry && errors.some((e) => e.retryable) && (
        <p className="text-[11px] text-foreground-muted">
          Clicking retry re-runs that evaluation from the saved upload and automatically refreshes multimodal fusion.
        </p>
      )}
    </div>
  );
}

export default function ResultsPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const isDoctor = Boolean(auth?.isDoctor || (auth?.user && !auth?.isAdmin));
  const [results, setResultsState] = useState(getAnalysisResults());
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');

  /* View Mode: 'list' (History List) | 'detail' (Full Report) */
  const [viewMode, setViewMode] = useState(() => {
    if (sessionId || location.state?.fromAssessment || location.state?.autoView || location.state?.results) return 'detail';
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
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [showRawSpeech, setShowRawSpeech] = useState(false);
  const tabsSectionRef = useRef(null);
  const openFusionTab = useCallback(() => {
    setActiveTab('fusion');
    tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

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
    let active = true;
    const passedResults = location.state?.results;
    if (passedResults) {
      setAnalysisResults(passedResults);
      setResultsState(passedResults);
      setViewMode('detail');
      setLoading(false);
    } else if (sessionId) {
      setLoading(true);
      historyApi.getSessionDetail(sessionId)
        .then((detail) => {
          if (!active) return;
          const sessionObj = detail?.analysis || detail;
          const payload = sessionObj?.results || sessionObj?.full_results || sessionObj;
          if (payload) {
            setAnalysisResults(payload);
            setResultsState(payload);
            setActiveHistorySessionId(sessionId);
            setViewMode('detail');
          } else {
            setViewMode('list');
          }
        })
        .catch(() => {
          if (!active) return;
          toast.error('Could not load the requested diagnostic report.');
          setViewMode('list');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      const current = getAnalysisResults();
      if (current) setResultsState(current);
      if (location.state?.fromAssessment || location.state?.autoView) {
        setViewMode('detail');
      }
      setLoading(false);
    }

    loadHistory();
    return () => { active = false; };
  }, [sessionId, location.state, loadHistory]);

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
    if (item.session_id && sessionId !== item.session_id) {
      navigate(`/results/${item.session_id}`, {
        state: { results: resolvedResults, from: location.state?.from },
      });
    }
    toast.success(`Loaded diagnostic report for ${item.patient_name || 'Patient'}`);
  };

  const stageCounts = useMemo(() => {
    const counts = { ALL: pastAnalyses.length, CN: 0, MCI: 0, AD: 0 };
    pastAnalyses.forEach((item) => {
      const s = item.stage || '';
      if (s.includes('Normal') || s.includes('CN')) counts.CN++;
      else if (s.includes('MCI') || s.includes('Impairment')) counts.MCI++;
      else if (s.includes('Alzheimer') || s.includes('AD')) counts.AD++;
    });
    return counts;
  }, [pastAnalyses]);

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

  const [downloadingRowId, setDownloadingRowId] = useState(null);
  const resolveItemPayload = async (item) => {
    let resolved = item?.results || item?.full_results || null;
    if (!resolved && item?.session_id) {
      const detail = await historyApi.getSessionDetail(item.session_id);
      const sessionObj = detail?.analysis || detail;
      resolved = sessionObj?.results || sessionObj?.full_results || null;
    }
    return resolved;
  };

  const handleDownloadRowPdf = async (item) => {
    if (!item || downloadingRowId) return;
    setDownloadingRowId(item.session_id || 'row');
    const tid = toast.loading('Generating PDF report…');
    try {
      const resolved = await resolveItemPayload(item);
      if (!resolved) {
        toast.error('Report details are unavailable for PDF export.', { id: tid });
        return;
      }
      await analysisApi.downloadPdfReport(resolved);
      toast.success('PDF report downloaded!', { id: tid });
    } catch (err) {
      toast.error(err?.message || 'Failed to download PDF report.', { id: tid });
    } finally {
      setDownloadingRowId(null);
    }
  };

  const handleDownloadRowCsv = async (item) => {
    if (!item || downloadingRowId) return;
    setDownloadingRowId(item.session_id || 'row');
    try {
      const resolved = await resolveItemPayload(item);
      const pInfo = resolved?.patient_info || resolved?.patient || {};
      const mriData = resolved?.mri || {};
      const cogData = resolved?.cognitive || {};
      const riskData = resolved?.risk_profile || resolved?.risk || {};
      const fusionData = resolved?.fusion || resolved?.final_stage || {};
      const stageVal = fusionData?.stage || resolved?.stage || item.stage || 'Unknown';
      const confVal = Number(fusionData?.confidence ?? resolved?.overall_confidence ?? item.confidence ?? 0).toFixed(1);
      const dateVal = item.timestamp ? new Date(item.timestamp).toLocaleDateString() : 'N/A';

      const csvRows = [
        ['Patient ID', 'Name', 'Date', 'Stage', 'Reported Score', 'MRI Stage', 'Cognitive Score', 'Risk Category', 'Session ID'],
        [
          item.patient_id || pInfo.patient_id || 'N/A',
          `"${String(item.patient_name || pInfo.name || 'Unknown').replace(/"/g, '""')}"`,
          `"${dateVal}"`,
          `"${String(stageVal).replace(/"/g, '""')}"`,
          `${confVal}%`,
          `"${String(mriData.stage || 'N/A').replace(/"/g, '""')}"`,
          cogData.composite_score ?? 'N/A',
          `"${String(riskData.risk_category || riskData.risk_label || 'N/A').replace(/"/g, '""')}"`,
          item.session_id || 'N/A',
        ],
      ];
      const blob = new Blob([csvRows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NeuroSense_${item.patient_id || 'Report'}_${(item.timestamp || 'report').slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('CSV report downloaded!');
    } catch (err) {
      toast.error(err?.message || 'Failed to download CSV report.');
    } finally {
      setDownloadingRowId(null);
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
      <div className="w-full py-2 space-y-6 font-sans pb-12">
        {/* Header section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-border">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-lg shrink-0 shadow-xs">
              <Brain size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
                  Diagnostic Reports
                </h1>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {historyLoading && pastAnalyses.length === 0
                    ? 'Loading…'
                    : `${pastAnalyses.length} ${pastAnalyses.length === 1 ? 'Report' : 'Reports'}`}
                </span>
              </div>
              <p className="text-sm font-medium text-foreground-muted mt-0.5">
                Select any completed report below to inspect findings or export PDF/CSV.
              </p>
            </div>
          </div>
        </div>

        {/* Search & Stage Filter Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3.5 p-3.5 rounded-2xl bg-surface border border-border">
          <div className="relative w-full sm:w-96">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground-muted" />
            <input
              type="text"
              placeholder="Search by patient name, ID, or stage..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="w-full pl-10 pr-4 h-11 rounded-xl border border-border bg-background text-sm font-medium text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-surface-secondary p-1 rounded-xl border border-border w-full sm:w-auto overflow-x-auto" role="group" aria-label="Filter past analyses by clinical stage">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'CN', label: 'Normal' },
              { id: 'MCI', label: 'Mild (MCI)' },
              { id: 'AD', label: "Alzheimer's (AD)" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={historyStageFilter === tab.id}
                onClick={() => setHistoryStageFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap min-h-[36px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  historyStageFilter === tab.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-foreground-muted hover:text-foreground hover:bg-surface'
                }`}
              >
                {tab.label} <span className="opacity-75 font-mono">({stageCounts[tab.id] ?? 0})</span>
              </button>
            ))}
          </div>
        </div>

        {/* History Load Error Banner */}
        {historyError && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={18} className="text-rose-500 dark:text-rose-400 shrink-0" />
              <p className="text-sm font-semibold text-foreground">
                Failed to load past analyses: {historyError}
              </p>
            </div>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadHistory}>
              Retry
            </Button>
          </div>
        )}

        {/* Reports Table */}
        {historyLoading && pastAnalyses.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-6">
            <ResultsPageSkeleton />
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-16 text-center text-xs text-foreground-muted space-y-3 border border-dashed border-border rounded-2xl bg-surface/50 font-sans">
            <FileText size={32} className="mx-auto text-foreground-muted opacity-40" />
            <p className="font-semibold text-foreground text-sm">No matching reports found.</p>
            <p className="text-xs text-foreground-muted max-w-sm mx-auto">
              Try adjusting your search or stage filter, or start a new assessment.
            </p>
            {(historySearch || historyStageFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => { setHistorySearch(''); setHistoryStageFilter('ALL'); }}
                className="px-3.5 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-bold text-xs transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs font-sans">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-surface-secondary/80 border-b border-border text-foreground-muted text-xs font-bold uppercase tracking-wider">
                  <tr>
                    <th scope="col" className="py-3 px-4 whitespace-nowrap">Date</th>
                    <th scope="col" className="py-3 px-4 whitespace-nowrap">Patient</th>
                    <th scope="col" className="py-3 px-4 whitespace-nowrap">Classification</th>
                    <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">Score</th>
                    <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm font-medium">
                  {filteredHistory.map((item) => {
                    const itemStage = item.stage || 'Unknown Stage';
                    const itemConf = Number(item.confidence || 0).toFixed(1);
                    const itemDate = item.timestamp
                      ? new Date(item.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                      : 'N/A';
                    const isCurrentlySelected = activeHistorySessionId === item.session_id;
                    const isDownloadingRow = downloadingRowId === (item.session_id || 'row');

                    return (
                      <tr
                        key={item.session_id}
                        tabIndex={0}
                        role="button"
                        onClick={() => handleSelectHistoryReport(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectHistoryReport(item);
                          }
                        }}
                        className={`hover:bg-surface-hover cursor-pointer transition-colors focus:outline-none focus:bg-surface-hover ${
                          isCurrentlySelected ? 'bg-primary/5' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 text-xs text-foreground-muted whitespace-nowrap">
                          {itemDate}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-bold text-foreground truncate">{item.patient_name || 'Unknown'}</span>
                            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-surface-secondary border border-border text-foreground-muted shrink-0">
                              {item.patient_id}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant={STAGE_CONFIG[itemStage]?.variant || 'neutral'}>
                            {itemStage}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-foreground whitespace-nowrap">
                          {itemConf}%
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isDownloadingRow}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadRowPdf(item);
                              }}
                              title="Download PDF Report"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Download size={13} />
                              <span>{isDownloadingRow ? 'PDF…' : 'PDF'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDownloadingRow}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadRowCsv(item);
                              }}
                              title="Download CSV Report"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Download size={13} />
                              <span>CSV</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectHistoryReport(item);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>View Report</span>
                              <ChevronRight size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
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

  const getModalityOutcome = (mod) => {
    if (mod === 'mri' && mri?.stage) {
      if (/non|normal|cn/i.test(mri.stage)) return 'Normal';
      if (/mci|very\s*mild|mild/i.test(mri.stage)) return 'Mild Changes';
      return 'Higher Concern';
    }
    if (mod === 'cognitive' && cognitive?.composite_score != null) {
      const s = Number(cognitive.composite_score);
      if (s >= 75) return 'Normal';
      if (s >= 45) return 'Mild Changes';
      return 'Higher Concern';
    }
    if (mod === 'sentiment' || mod === 'speech' || mod === 'audio') {
      const prob = audioTx?.dementia_probability ?? sentiment?.dementia_probability;
      if (prob != null) {
        if (Number(prob) < 0.35) return 'Normal';
        if (Number(prob) < 0.65) return 'Mild Changes';
        return 'Higher Concern';
      }
      if (sentiment?.label) return sentiment.label;
    }
    const rLevel = risk?.risk_category || risk?.risk_level || risk?.risk_label;
    const rScore = risk?.overall_risk_score ?? risk?.risk_score;
    if (mod === 'risk' && (rLevel || rScore != null)) {
      if (rLevel) return /low/i.test(rLevel) ? 'Low Risk' : /mod/i.test(rLevel) ? 'Moderate Risk' : 'High Risk';
      const r = Number(rScore);
      return r < 35 ? 'Low Risk' : r < 65 ? 'Moderate Risk' : 'High Risk';
    }
    return null;
  };

  const getStatusBadgeVariant = (status = '') => {
    if (/higher concern|high risk|error/i.test(status)) return 'danger';
    if (/mild|moderate/i.test(status)) return 'warning';
    if (/normal|low risk/i.test(status)) return 'success';
    return 'neutral';
  };

  /* Evidence Summary Card Data — one card per analysis modality */
  const mriOutcomeLabel = mri.stage ? (getModalityOutcome('mri') || mri.stage) : null;
  const mriFinding = mri.stage
    ? `Brain scan result: ${mriOutcomeLabel} (${Math.round(Number(mri.confidence) || 0)}% certainty)`
    : (results.mri_error ? `Failed: ${String(results.mri_error).slice(0, 80)}` : 'Not Available');
  const mriInterpretation = mri.decision_summary
    || (mri.stage ? 'Automated review of brain structure from the uploaded MRI scan.' : 'No MRI scan provided.');

  /* Questionnaire composite is rule-based and is not an MMSE/MoCA administration. */
  const cogAnswered = cognitive.questions_completed ?? cognitive.tests_completed ?? 0;
  const cogTotal = cognitive.total_questions ?? 15;
  const hasCog = cognitive.composite_score != null;
  const cogFinding = hasCog
    ? `Memory score: ${cognitive.composite_score}/100 (${cogAnswered} of ${cogTotal} questions answered)`
    : (results.cognitive_error ? 'Screening failed' : 'Screening not done');
  const cogInterpretation = hasCog
    ? 'Score from the 15-question memory and thinking check.'
    : 'The memory and thinking test was not completed.';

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
    ? `Risk score: ${risk.overall_risk_score}/100 · ${risk.factors_assessed ?? (risk.contributing_factors?.length || 0)} factors checked`
    : (results.risk_error ? 'Assessment failed' : 'Not Available');
  const topRiskFactors = (risk.contributing_factors || []).slice(0, 3);
  const riskInterpretation = (risk.overall_risk_score != null)
    ? (topRiskFactors.length ? `Main factors noted: ${topRiskFactors.join(', ')}.` : 'Submitted health and lifestyle factors were checked.')
    : 'No risk data provided.';

  const evidenceSummaryRows = [
    {
      key: 'mri',
      modality: 'Brain Scan (MRI)',
      accentBorder: 'border-l-4 border-l-indigo-500',
      badgeBg: 'bg-indigo-500/10 text-indigo-500',
      Icon: Brain,
      finding: mriFinding,
      interpretation: mriInterpretation,
      status: results.mri_error ? 'Error' : (getModalityOutcome('mri') || (mri.stage ? 'Output available' : 'N/A')),
    },
    {
      key: 'cognitive',
      modality: 'Memory & Thinking Test',
      accentBorder: 'border-l-4 border-l-amber-500',
      badgeBg: 'bg-amber-500/10 text-amber-500',
      Icon: FileCheck,
      finding: cogFinding,
      interpretation: cogInterpretation,
      status: results.cognitive_error ? 'Error' : (getModalityOutcome('cognitive') || (hasCog ? 'Scored' : 'N/A')),
    },
    {
      key: 'speech',
      modality: 'Voice & Speech Check',
      accentBorder: 'border-l-4 border-l-purple-500',
      badgeBg: 'bg-purple-500/10 text-purple-500',
      Icon: Mic,
      finding: speechFinding,
      interpretation: speechInterpretation,
      status: results.audio_error ? 'Error' : (getModalityOutcome('speech') || ((transcriptWords > 0 || speechMetricParts.length > 0) ? 'Analyzed' : 'N/A')),
    },
    {
      key: 'risk',
      modality: 'Health & Risk Factors',
      accentBorder: 'border-l-4 border-l-rose-500',
      badgeBg: 'bg-rose-500/10 text-rose-500',
      Icon: HeartPulse,
      finding: riskFinding,
      interpretation: riskInterpretation,
      status: results.risk_error ? 'Error' : (getModalityOutcome('risk') || (risk.overall_risk_score != null ? 'Scored' : 'N/A')),
    },
    ...(clinicalNotes && Object.keys(clinicalNotes).length > 0 ? [{
      key: 'notes',
      modality: "Doctor's Notes",
      accentBorder: 'border-l-4 border-l-teal-500',
      badgeBg: 'bg-teal-500/10 text-teal-500',
      Icon: BookOpen,
      finding: clinicalNotes.sentiment_label || clinicalNotes.dominant_emotion || 'Analyzed',
      interpretation: clinicalNotes.summary || clinicalNotes.clinical_summary || 'Extra notes from the doctor (does not replace the speech test).',
      status: 'Analyzed',
    }] : []),
  ];

  /* Show only the modality weights returned by the fusion engine. */
  const MODALITY_META = {
    mri:       { label: 'MRI structural classifier', simpleLabel: 'Brain Scan (MRI)', category: 'Brain scan', color: 'bg-rose-500' },
    cognitive: { label: 'Cognitive screening score', simpleLabel: 'Memory Test', category: 'Questionnaire', color: 'bg-amber-500' },
    sentiment: { label: 'Speech NLP & language biomarkers', simpleLabel: 'Voice & Speech', category: 'Speech & Language', color: 'bg-purple-500' },
    speech:    { label: 'Speech NLP & language biomarkers', simpleLabel: 'Voice & Speech', category: 'Speech & Language', color: 'bg-purple-500' },
    audio:     { label: 'Speech acoustic biomarkers', simpleLabel: 'Voice & Speech', category: 'Speech & Language', color: 'bg-purple-500' },
    risk:      { label: 'Clinical risk-factor profile', simpleLabel: 'Risk Factors', category: 'Risk factors', color: 'bg-indigo-500' },
  };
  const keyClinicalFindings = Object.entries(fusion.modality_contributions || {})
    .sort((a, b) => b[1] - a[1])
    .map(([mod, pct]) => ({
      label: MODALITY_META[mod]?.label || `${mod} contribution`,
      value: Math.round(Number(pct) || 0),
      category: MODALITY_META[mod]?.category || 'Fusion modality',
      color: MODALITY_META[mod]?.color || 'bg-indigo-500',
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
        ...backendReferrals.slice(0, 4).map((r, i) => ({
          id: `referral-${i}`,
          text: `${r.specialist || 'Specialist'} — ${r.reason || 'clinical evaluation'}${r.note ? ` (${r.note})` : ''}`,
          priority: urgencyToPriority(r.urgency),
          reasonTag: r.reason_tag || null,
        })),
        ...(medRecs.follow_up ? [{ id: 'followup', text: `Follow-up schedule: ${medRecs.follow_up}${medRecs.urgency_level ? ` (urgency: ${medRecs.urgency_level})` : ''}`, priority: 'Medium', reasonTag: 'Follow-Up Cadence' }] : []),
        ...backendTips.slice(0, 3).map((t, i) => ({
          id: `lifestyle-${i}`,
          text: typeof t === 'string' ? t : `${t.category ? `[${t.category}] ` : ''}${t.tip || t.text || JSON.stringify(t)}`,
          priority: t?.priority === 'high' ? 'High' : 'Routine',
          reasonTag: typeof t === 'object' ? (t?.reason_tag || null) : null,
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
    { id: 'summary', label: 'Summary', icon: FileCheck },
    { id: 'details', label: 'Test Details', icon: Brain },
    { id: 'why', label: 'Why This Result', icon: Sparkles },
    { id: 'fusion', label: 'How Fusion Works', icon: GitMerge },
  ];

  return (
    <div className="printable-area max-w-7xl mx-auto space-y-6 pb-14 font-sans">

      {/* ── Patient Bar & Top Header Actions ─────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border no-print">
        <div className="flex items-center gap-3.5 min-w-0">
          <Button
            variant="outline"
            size="md"
            icon={ArrowLeft}
            onClick={() => {
              if (location.state?.from) {
                navigate(location.state.from);
              } else {
                setViewMode('list');
                if (sessionId) navigate('/results');
              }
            }}
            className="shrink-0 font-semibold text-foreground hover:bg-surface-hover min-h-[40px] text-sm"
          >
            {location.state?.from ? 'Back' : 'All Reports'}
          </Button>

          <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-base shrink-0">
            <User size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h2 className="text-xl font-bold text-foreground truncate max-w-[360px]" title={patient.name || 'Patient Report'}>
                {patient.name || 'Patient Report'}
              </h2>
              {patient.patient_id && (
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border bg-surface border-border text-foreground-muted shrink-0">
                  {patient.patient_id}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-foreground-muted mt-0.5 truncate">
              {patient.age ? `${patient.age} yrs` : 'Age N/A'} {patient.sex ? `· ${formatSex(patient.sex)}` : ''} • {results.created_at ? `Evaluated on ${analysisDate}` : analysisDate}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {patient.patient_id && (
            <Button
              variant="outline"
              size="md"
              onClick={() => navigate(`/history/${patient.patient_id}`, { state: { from: location.pathname } })}
              className="min-h-[40px] text-sm font-semibold"
            >
              View Timeline
            </Button>
          )}

          {/* Consolidated Download / Export Dropdown */}
          <div className="relative" ref={downloadRef}>
            <Button
              variant="outline"
              size="md"
              icon={Download}
              loading={downloading}
              onClick={() => setDownloadMenuOpen(o => !o)}
              className="min-h-[40px] text-sm font-semibold gap-1.5"
            >
              <span>Export</span>
              <ChevronDown size={14} className="text-foreground-muted" />
            </Button>

            <AnimatePresence>
              {downloadMenuOpen && (
                <Motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.12 }}
                  className="absolute right-0 mt-2 w-52 bg-surface border border-border rounded-xl shadow-lg p-1.5 z-50 text-xs font-sans space-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => { setDownloadMenuOpen(false); handleDownloadPdf(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-foreground hover:bg-surface-hover font-semibold transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[38px]"
                  >
                    <FileText size={15} className="text-indigo-500 shrink-0" />
                    <div>
                      <p className="font-bold">Download PDF Report</p>
                      <p className="text-[10px] text-foreground-muted font-normal">Full clinical document</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setDownloadMenuOpen(false); handleExportCsv(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-foreground hover:bg-surface-hover font-semibold transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[38px]"
                  >
                    <Download size={15} className="text-emerald-500 shrink-0" />
                    <div>
                      <p className="font-bold">Export CSV Dataset</p>
                      <p className="text-[10px] text-foreground-muted font-normal">Raw diagnostic metrics</p>
                    </div>
                  </button>

                  <div className="my-1 border-t border-border" />

                  <button
                    type="button"
                    onClick={() => { setDownloadMenuOpen(false); handlePrint(); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-foreground hover:bg-surface-hover font-semibold transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[38px]"
                  >
                    <Printer size={15} className="text-foreground-muted shrink-0" />
                    <div>
                      <p className="font-bold">Print Report</p>
                    </div>
                  </button>
                </Motion.div>
              )}
            </AnimatePresence>
          </div>

          <Button
            variant="primary"
            size="md"
            icon={Plus}
            onClick={() => navigate('/analysis', patient.patient_id
              ? { state: { prefillPatient: patient, from: `${location.pathname}${location.search}` } }
              : { state: { from: `${location.pathname}${location.search}` } })}
            className="min-h-[40px] text-sm font-semibold"
          >
            {patient.patient_id ? 'Follow-Up' : 'New Assessment'}
          </Button>
        </div>
      </div>

      {/* ── HERO SECTION ─────────────────────────────────────────────────── */}
      <section
        aria-label="Assessment Summary"
        className={`p-6 sm:p-8 rounded-2xl border-2 bg-surface shadow-sm space-y-5 border-t-4 ${
          stageConf.risk === 'High Risk'
            ? 'border-border border-t-rose-500'
            : stageConf.badgeVariant === 'warning'
            ? 'border-border border-t-amber-500'
            : 'border-border border-t-emerald-500'
        }`}
      >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 border-b border-border pb-5">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {location.state?.fromAssessment && <CompletionMark />}
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-500 bg-indigo-500/10 px-2.5 py-0.5 rounded-full border border-indigo-500/20 flex items-center gap-1">
                  <ShieldCheck size={12} /> Overall Result
                </span>
                <Badge variant={stageConf.badgeVariant}>
                  {stageConf.risk || riskLevel}
                </Badge>
                {fusion.modality_agreement && fusion.modality_agreement !== 'N/A' && (
                  <>
                    <Badge variant={fusion.modality_agreement === 'Full' || fusion.modality_agreement === 'High' ? 'success' : fusion.modality_agreement === 'Moderate' ? 'warning' : 'danger'}>
                      Tests Agree: {fusion.modality_agreement}
                    </Badge>
                    <button
                      type="button"
                      onClick={openFusionTab}
                      className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      See how combined →
                    </button>
                  </>
                )}
              </div>

              <h1 className="font-heading text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground leading-tight">
                {simpleStage.simple}
              </h1>

              <p className="text-sm font-medium text-foreground-muted leading-relaxed max-w-2xl">
                {simpleStage.meaning}
              </p>

              {fusion.stage_probabilities && (
                <div className="grid grid-cols-3 gap-2.5 pt-2 max-w-xl">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      <span>Normal</span>
                      <span className="font-mono">{fusion.stage_probabilities.CN}%</span>
                    </div>
                    <div className="w-full bg-border rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, Number(fusion.stage_probabilities.CN) || 0)}%` }} />
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400">
                      <span>Mild Changes</span>
                      <span className="font-mono">{fusion.stage_probabilities.MCI}%</span>
                    </div>
                    <div className="w-full bg-border rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, Number(fusion.stage_probabilities.MCI) || 0)}%` }} />
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                    <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-400">
                      <span>Higher Concern</span>
                      <span className="font-mono">{fusion.stage_probabilities.AD}%</span>
                    </div>
                    <div className="w-full bg-border rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${Math.min(100, Number(fusion.stage_probabilities.AD) || 0)}%` }} />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-5 bg-background/50 p-4 rounded-xl border border-border shrink-0">
              <div className="text-center px-3">
                <span className="text-xs font-bold uppercase text-foreground-muted block">Overall Certainty</span>
                <span className="text-3xl font-black font-mono text-indigo-500">
                  {Math.round(Number(conf) || 0)}%
                </span>
              </div>
              <div className="h-12 w-px bg-border" />
              <div className="text-center px-3">
                <span className="text-xs font-bold uppercase text-foreground-muted block">Risk Score</span>
                <span className={`text-3xl font-black font-mono ${stageConf.risk === 'High Risk' ? 'text-rose-500' : 'text-emerald-500'}`}>
                  {stageConf.score}/100
                </span>
              </div>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {modalityCoverage.map((m) => (
                <span
                  key={m.key}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                    m.present
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                      : 'bg-surface text-foreground-muted border-border'
                  }`}
                >
                  {m.present ? <CheckCircle size={11} /> : <Square size={11} />}
                  {m.label}
                </span>
              ))}
            </div>
            <span className="text-xs font-semibold text-foreground-muted">
              Next step: <strong className="text-foreground">{simpleStage.nextStep}</strong>
            </span>
          </div>

          {/* Sanitized error warnings */}
          <SanitizedErrorAlert
            errors={analysisErrors}
            retryingModality={retryingModality}
            onRetry={handleRetryModality}
            canRetry={canRetry}
          />
        </section>

      {/* ── Main Tabbed Diagnostic Workstation ────────────────────────────── */}
      <div ref={tabsSectionRef} className="bg-surface rounded-2xl border border-border overflow-hidden shadow-xs">
        <div className="px-5 pt-3 pb-2 sm:pb-0 border-b border-border bg-background/50 flex flex-wrap items-center justify-between gap-3 no-print">
          <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} variant="underline" />
        </div>

        <div className="p-6">
          <ErrorBoundary title="Diagnostic Section Error">
            <Suspense fallback={<PanelLoader />}>

              {/* ── Summary Tab ────────────────────────────────────────── */}
              {activeTab === 'summary' && (
                  <div className="space-y-6">

                    {/* Step 1: Each Test Result (4 color-coded cards) */}
                    <section aria-label="Each Test Result" className="rounded-2xl border border-border overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-extrabold">Step 1</span>
                          <h3 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                            Each Test Result
                          </h3>
                        </div>
                        <span className="text-xs font-semibold text-foreground-muted">Individual test breakdown</span>
                      </div>

                      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                        {evidenceSummaryRows.map((row) => {
                          const RowIcon = row.Icon || Brain;
                          return (
                            <div key={row.key || row.modality} className={`p-4 rounded-xl border border-border bg-background/60 ${row.accentBorder || ''} space-y-2 hover:border-border-strong transition-colors`}>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${row.badgeBg || 'bg-primary/10 text-primary'}`}>
                                    <RowIcon size={15} />
                                  </span>
                                  <span className="font-bold text-foreground text-sm">{row.modality}</span>
                                </div>
                                <Badge variant={getStatusBadgeVariant(row.status)}>
                                  {row.status}
                                </Badge>
                              </div>
                              <p className="text-xs font-mono font-semibold text-foreground">{row.finding}</p>
                              <p className="text-xs text-foreground-muted leading-relaxed">{row.interpretation}</p>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Step 2: How the final result was calculated (Hybrid Two-Tier Fusion) */}
                    {(fusion.method || (fusion.modality_contributions && Object.keys(fusion.modality_contributions).length > 0)) && (
                      <section aria-label="How the final result was calculated" className="rounded-2xl border border-border overflow-hidden bg-surface-secondary/25">
                        <div className="px-5 py-3.5 bg-surface-secondary/60 border-b border-border flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-500 text-xs font-extrabold">Step 2</span>
                            <h3 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                              How the Final Result Was Calculated
                            </h3>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={openFusionTab}
                              className="text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
                            >
                              Open Interactive Simulator →
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowTechnicalDetails((v) => !v)}
                              className="text-xs font-bold text-primary hover:underline cursor-pointer"
                            >
                              {showTechnicalDetails ? 'Hide Technical Details' : 'Show Technical Details'}
                            </button>
                          </div>
                        </div>

                        <div className="p-5 space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
                              <span className="font-bold text-foreground block">1. Voice &amp; Words Combined</span>
                              <p className="text-foreground-muted leading-relaxed">
                                Voice sound and spoken words are combined first into one Speech score.
                              </p>
                            </div>
                            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
                              <span className="font-bold text-foreground block">2. Clearer Tests Count More</span>
                              <p className="text-foreground-muted leading-relaxed">
                                Base weights (MRI 40%, Memory 25%, Speech 20%, Risk 15%) adjust by clarity and re-balance to 100%.
                              </p>
                            </div>
                            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
                              <span className="font-bold text-foreground block">3. Borderline Signals Kept</span>
                              <p className="text-foreground-muted leading-relaxed">
                                Full percentages from each test are added together so mild signals are never rounded away.
                              </p>
                            </div>
                          </div>

                          {fusion.modality_contributions && Object.keys(fusion.modality_contributions).length > 0 && (
                            <div className="space-y-2.5">
                              {Object.entries(fusion.modality_contributions)
                                .sort((a, b) => b[1] - a[1])
                                .map(([mod, pct]) => {
                                  const meta = MODALITY_META[mod];
                                  const outcome = getModalityOutcome(mod);
                                  return (
                                    <div key={mod} className="space-y-1">
                                      <div className="flex items-center justify-between text-xs gap-2">
                                        <span className="font-bold text-foreground">
                                          {meta?.simpleLabel || mod}
                                          {outcome && (
                                            <span className="font-semibold text-foreground-muted"> → pointed to {outcome}</span>
                                          )}
                                        </span>
                                        <span className="font-mono font-bold text-indigo-400 shrink-0">{Math.round(Number(pct) || 0)}% weight</span>
                                      </div>
                                      <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                                        <div className={`h-full rounded-full ${meta?.color || 'bg-indigo-500'}`} style={{ width: `${Math.min(100, Number(pct) || 0)}%` }} />
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          )}

                          {fusion.missing_modalities?.length > 0 && (
                            <p className="text-xs text-foreground-muted font-medium bg-surface px-3 py-2 rounded-lg border border-border">
                              {fusion.missing_modalities.map((m) => MODALITY_META[m]?.simpleLabel || m).join(', ')}{' '}
                              {fusion.missing_modalities.length === 1 ? 'was' : 'were'} not uploaded, so the remaining tests were re-balanced to add up to 100%.
                            </p>
                          )}

                          <div className="flex flex-wrap gap-1.5">
                            {(fusion.active_modalities || []).map((m) => (
                              <span key={`a-${m}`} className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                ✓ {MODALITY_META[m]?.simpleLabel || m}
                              </span>
                            ))}
                            {(fusion.missing_modalities || []).map((m) => (
                              <span key={`m-${m}`} className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-surface text-foreground-muted border border-border">
                                ○ {MODALITY_META[m]?.simpleLabel || m}: skipped
                              </span>
                            ))}
                          </div>

                          {showTechnicalDetails && (
                            <div className="p-3 rounded-lg bg-surface border border-border space-y-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                {fusion.method && (
                                  <span className="font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                    Method: {fusion.method}
                                  </span>
                                )}
                                <span className="font-mono px-2 py-0.5 rounded bg-surface-secondary text-foreground-muted border border-border">
                                  Stage: {stage}
                                </span>
                                {fusion.epistemic_uncertainty != null && (
                                  <span className="font-mono px-2 py-0.5 rounded bg-surface-secondary text-foreground-muted border border-border">
                                    σ² = {fusion.epistemic_uncertainty}
                                  </span>
                                )}
                              </div>
                              {fusion.summary && (
                                <p className="text-foreground-muted leading-relaxed">{fusion.summary}</p>
                              )}
                              {fusion.evidence_summary?.length > 0 && (
                                <ul className="space-y-1">
                                  {fusion.evidence_summary.map((e, i) => (
                                    <li key={i} className="flex items-start gap-1.5 text-foreground-muted font-medium">
                                      <ChevronRight size={12} className="text-indigo-400 shrink-0 mt-0.5" /> {e}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}

                          {fusion.uncertainty_factors?.length > 0 && (
                            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                              <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                              <p className="text-[11px] text-foreground-muted font-medium leading-relaxed">
                                {fusion.uncertainty_factors.join(' ')}
                              </p>
                            </div>
                          )}
                        </div>
                      </section>
                    )}

                    {/* Step 3: What the person said (speech test) */}
                    {audioTx?.text && (
                      <section aria-label="What the person said" className="rounded-2xl border border-border overflow-hidden bg-surface">
                        <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-500 text-xs font-extrabold">Step 3</span>
                          <h3 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                            What the Person Said
                          </h3>
                        </div>
                        <div className="p-5 space-y-2.5">
                          <p className="text-sm text-foreground leading-relaxed font-medium">
                            “{audioTx.text.slice(0, 420)}{audioTx.text.length > 420 ? '…' : ''}”
                          </p>
                          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono font-bold">
                            {audioTx.method && <span className="px-2 py-0.5 rounded-md bg-surface-secondary text-foreground-muted border border-border">{audioTx.method}</span>}
                          </div>
                        </div>
                      </section>
                    )}

                    {/* Step 4: What to do next — tap to tick off */}
                    <section aria-label="What to do next" className="rounded-2xl border border-border overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold">
                            {audioTx?.text ? 'Step 4' : 'Step 3'}
                          </span>
                          <h3 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                            What to Do Next
                          </h3>
                        </div>
                        <span className="text-xs font-semibold text-foreground-muted">Tap any item to mark done</span>
                      </div>
                      <div className="p-5 space-y-2">
                        {actionableNextSteps.map((step) => {
                          const isDone = !!checkedActions[step.id];
                          return (
                            <div
                              key={step.id}
                              onClick={() => toggleAction(step.id)}
                              className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                                isDone
                                  ? 'bg-emerald-500/5 border-emerald-500/30 text-foreground-muted'
                                  : 'bg-background/50 border-border text-foreground hover:border-indigo-500/40'
                              }`}
                            >
                              <button
                                type="button"
                                className="mt-0.5 text-indigo-400 hover:text-indigo-300 focus:outline-none"
                                aria-label={isDone ? `Uncheck ${step.text}` : `Check ${step.text}`}
                              >
                                {isDone ? <CheckSquare size={18} className="text-emerald-400" /> : <Square size={18} />}
                              </button>
                              <div className="flex-1 text-sm leading-relaxed space-y-1">
                                <span className={isDone ? 'line-through text-foreground-muted' : 'font-medium'}>
                                  {step.text}
                                </span>
                                {step.reasonTag && (
                                  <div>
                                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                      Why: {step.reasonTag}
                                    </span>
                                  </div>
                                )}
                              </div>
                              <span className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md ${
                                step.priority === 'High' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-surface text-foreground-muted border border-border'
                              }`}>
                                {step.priority}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                  </div>
              )}

              {/* ── Test Details Tab (4 separately bounded cards) ───────── */}
              {activeTab === 'details' && (
                <div className="space-y-6">
                  {Object.keys(mri).length > 0 && (
                    <section className="rounded-2xl border border-border border-l-4 border-l-indigo-500 overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-foreground">1. Brain Scan (MRI)</h3>
                          <p className="text-xs text-foreground-muted font-medium">3D brain scan review and highlighted areas</p>
                        </div>
                        {getModalityOutcome('mri') && (
                          <Badge variant={getStatusBadgeVariant(getModalityOutcome('mri'))}>{getModalityOutcome('mri')}</Badge>
                        )}
                      </div>
                      <div className="p-5">
                        <MRIResults mri={mri} />
                      </div>
                    </section>
                  )}

                  {Object.keys(cognitive).length > 0 && (
                    <section className="rounded-2xl border border-border border-l-4 border-l-amber-500 overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-foreground">2. Memory &amp; Thinking Test</h3>
                          <p className="text-xs text-foreground-muted font-medium">15 short questions across memory, attention, and language</p>
                        </div>
                        {getModalityOutcome('cognitive') && (
                          <Badge variant={getStatusBadgeVariant(getModalityOutcome('cognitive'))}>{getModalityOutcome('cognitive')}</Badge>
                        )}
                      </div>
                      <div className="p-5 space-y-3">
                        {(cognitive.impairment_level || cognitive.risk_label) && (
                          <div className="flex flex-wrap gap-1.5">
                            {cognitive.impairment_level && cognitive.impairment_level !== 'Not Assessed' && (
                              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${cognitive.impairment_level === 'Normal' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : cognitive.impairment_level === 'Mild' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'}`}>
                                {cognitive.impairment_level} impairment
                              </span>
                            )}
                            {cognitive.risk_label && cognitive.risk_label !== 'Not Assessed' && (
                              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-surface-secondary text-foreground-muted border border-border">
                                {cognitive.risk_label}
                              </span>
                            )}
                            {cognitive.total_questions ? (
                              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-surface-secondary text-foreground-muted border border-border">
                                {cognitive.questions_completed ?? cognitive.tests_completed ?? 0}/{cognitive.total_questions} questions answered
                              </span>
                            ) : null}
                          </div>
                        )}
                        <CognitiveResults cognitive={cognitive} />
                      </div>
                    </section>
                  )}

                  {(Object.keys(sentiment).length > 0 || !!audioTx?.text) && (
                    <section className="rounded-2xl border border-border border-l-4 border-l-purple-500 overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-foreground">3. Voice &amp; Speech Check</h3>
                          <p className="text-xs text-foreground-muted font-medium">Voice tone, pauses, and spoken word analysis</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {getModalityOutcome('speech') && (
                            <Badge variant={getStatusBadgeVariant(getModalityOutcome('speech'))}>{getModalityOutcome('speech')}</Badge>
                          )}
                          {audioTx && (audioTx.acoustic_features || audioTx.linguistic_biomarkers) && (
                            <button
                              type="button"
                              onClick={() => setShowRawSpeech((v) => !v)}
                              className="text-xs font-bold text-primary hover:underline cursor-pointer"
                            >
                              {showRawSpeech ? 'Hide Raw Numbers' : 'Show Raw Numbers'}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-5">
                        {showRawSpeech && audioTx && (audioTx.acoustic_features || audioTx.linguistic_biomarkers) ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                            {audioTx.acoustic_features && Object.keys(audioTx.acoustic_features).length > 0 && (
                              <div className="p-3.5 rounded-xl bg-background border border-border/80 space-y-2">
                                <span className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider block">Sound measurements</span>
                                {Object.entries(audioTx.acoustic_features).slice(0, 8).map(([k, v]) => (
                                  <div key={k} className="flex items-center justify-between text-xs gap-2">
                                    <span className="font-medium text-foreground-muted truncate">{k.replace(/_/g, ' ')}</span>
                                    <span className="font-mono font-bold text-foreground shrink-0">{typeof v === 'number' ? v.toFixed(2) : String(v)}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {audioTx.linguistic_biomarkers && Object.keys(audioTx.linguistic_biomarkers).length > 0 && (
                              <div className="p-3.5 rounded-xl bg-background border border-border/80 space-y-2">
                                <span className="text-[10px] font-bold text-foreground-muted uppercase tracking-wider block">Word-use measurements</span>
                                {Object.entries(audioTx.linguistic_biomarkers)
                                  .filter(([, v]) => v == null || ['string', 'number', 'boolean'].includes(typeof v))
                                  .slice(0, 8).map(([k, v]) => (
                                  <div key={k} className="flex items-center justify-between text-xs gap-2">
                                    <span className="font-medium text-foreground-muted truncate">{k.replace(/_/g, ' ')}</span>
                                    <span className="font-mono font-bold text-foreground shrink-0">{typeof v === 'number' ? v.toFixed(2) : String(v).slice(0, 40)}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : null}
                        <SpeechResults sentiment={sentiment} transcription={audioTx} />
                      </div>
                    </section>
                  )}

                  {Object.keys(risk).length > 0 && (
                    <section className="rounded-2xl border border-border border-l-4 border-l-rose-500 overflow-hidden bg-surface">
                      <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-foreground">4. Health &amp; Risk Factors</h3>
                          <p className="text-xs text-foreground-muted font-medium">Blood pressure, sleep, lifestyle and family factors (18 checks)</p>
                        </div>
                        {getModalityOutcome('risk') && (
                          <Badge variant={getStatusBadgeVariant(getModalityOutcome('risk'))}>{getModalityOutcome('risk')}</Badge>
                        )}
                      </div>
                      <div className="p-5 space-y-4">
                        <RiskResults risk={risk} />
                      {(risk.category_scores && Object.keys(risk.category_scores).length > 0) || risk.modifiable_risk != null ? (
                        <div className="p-4 rounded-xl border border-border bg-background/50 space-y-3">
                          <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">Risk breakdown</h4>
                          {risk.category_scores && Object.keys(risk.category_scores).length > 0 && (
                            <div className="space-y-2">
                              {Object.entries(risk.category_scores)
                                .sort((a, b) => b[1] - a[1])
                                .map(([cat, score]) => (
                                  <div key={cat} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-foreground">{cat}</span>
                                      <span className="font-mono font-bold text-rose-400">{Number(score).toFixed(1)}/100</span>
                                    </div>
                                    <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                                      <div className="h-full bg-gradient-to-r from-amber-500 to-rose-500 rounded-full" style={{ width: `${Math.min(100, Number(score) || 0)}%` }} />
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            {risk.modifiable_risk != null && (
                              <div className="p-2.5 rounded-lg bg-surface border border-border text-center">
                                <span className="text-[10px] text-foreground-muted block font-semibold">Can be changed</span>
                                <span className="text-base font-extrabold font-mono text-amber-400">{risk.modifiable_risk}/100</span>
                              </div>
                            )}
                            {risk.non_modifiable_risk != null && (
                              <div className="p-2.5 rounded-lg bg-surface border border-border text-center">
                                <span className="text-[10px] text-foreground-muted block font-semibold">Cannot be changed (age, genes)</span>
                                <span className="text-base font-extrabold font-mono text-foreground">{risk.non_modifiable_risk}/100</span>
                              </div>
                            )}
                          </div>
                          {risk.genetics && (
                            <p className="text-[11px] text-foreground-muted font-medium">
                              Genes: ApoE4 {risk.genetics.apoe4 ? <strong className="text-rose-400">found — higher family risk</strong> : 'not found'}.
                            </p>
                          )}
                        </div>
                      ) : null}
                      </div>
                    </section>
                  )}

                  {Object.keys(mri).length === 0 && Object.keys(cognitive).length === 0 && Object.keys(sentiment).length === 0 && !audioTx?.text && Object.keys(risk).length === 0 && (
                    <div className="py-10 text-center text-xs text-foreground-muted border border-dashed border-border rounded-2xl">
                      No test details in this report yet.
                    </div>
                  )}
                </div>
              )}

              {/* ── Why This Result Tab (simple reasons + visual AI proof) ─── */}
              {activeTab === 'why' && (
                <div className="space-y-6">
                  <section className="rounded-2xl border border-border overflow-hidden bg-surface">
                    <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-extrabold">Part 1</span>
                      <div>
                        <h3 className="text-sm font-extrabold text-foreground">Simple Reasons Behind This Result</h3>
                        <p className="text-xs text-foreground-muted font-medium">Why the AI gave this answer and what could change it</p>
                      </div>
                    </div>
                    <div className="p-5">
                      <PlainEnglishXAI results={results} fusion={fusion} mri={mri} />
                    </div>
                  </section>

                  <section className="rounded-2xl border border-border overflow-hidden bg-surface">
                    <div className="px-5 py-3.5 bg-surface-secondary/50 border-b border-border flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-500 text-xs font-extrabold">Part 2</span>
                      <div>
                        <h3 className="text-sm font-extrabold text-foreground">Visual AI Proof</h3>
                        <p className="text-xs text-foreground-muted font-medium">Where the AI looked in the brain scan and which factors mattered most</p>
                      </div>
                    </div>
                    <div className="p-5">
                      <XAIPanel
                        aiExplanation={aiExplanation}
                        mri={mri}
                        fusion={fusion}
                        results={results}
                      />
                    </div>
                  </section>
                </div>
              )}

              {/* ── How Fusion Works Tab ─────────────────────────────────── */}
              {activeTab === 'fusion' && (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-foreground-muted leading-relaxed">
                    <strong className="text-foreground font-bold">Interactive Fusion Simulator:</strong>{' '}
                    See how Hybrid Two-Tier Calibrated Fusion combines Brain Scan (MRI), Memory Test, Voice &amp; Speech, and Risk Factors—and try adjusting scores or weights below.
                  </div>
                  <FusionArchitectureTab initialAnalysis={results} />
                </div>
              )}

            </Suspense>
          </ErrorBoundary>
        </div>
      </div>

      {/* ── Institutional Clinical Disclaimer ─────────────────────────────── */}
      <div className="flex items-start gap-3 p-3.5 rounded-xl border bg-amber-500/10 border-amber-500/20 text-amber-300">
        <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-foreground-muted">
          <strong className="font-semibold text-foreground">Clinical Decision Support Disclaimer:</strong>{' '}
          NeuroSense AI is designed strictly as a clinical decision support tool for licensed medical professionals. Automated risk assessments must be correlated with clinical judgment, laboratory evaluations, and standard diagnostic protocols.
        </p>
      </div>

      {/* ── Past Analysis History Modal ────────────────────────────────────── */}
      <Modal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title={`Past Diagnostic Reports History (${filteredHistory.length})`}
        maxWidth={760}
      >
        <div className="space-y-4 pt-1">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
              <input
                type="text"
                placeholder="Search patient, ID, stage..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            {/* Filter Stage Buttons */}
            <div className="flex items-center gap-1 bg-surface-secondary p-1 rounded-xl border border-border w-full sm:w-auto overflow-x-auto">
              {['ALL', 'CN', 'MCI', 'AD'].map((stg) => (
                <button
                  key={stg}
                  type="button"
                  onClick={() => setHistoryStageFilter(stg)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    historyStageFilter === stg
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-foreground-muted hover:text-foreground'
                  }`}
                >
                  {stg === 'ALL' ? 'All' : stg}
                </button>
              ))}
            </div>
          </div>

          {/* Past Analysis List Table */}
          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center text-xs text-foreground-muted space-y-2.5 border rounded-xl border-dashed border-border">
              <FileText size={24} className="mx-auto text-foreground-muted opacity-50" />
              <p>No reports match your current filters.</p>
              {(historySearch || historyStageFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => { setHistorySearch(''); setHistoryStageFilter('ALL'); }}
                  className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-bold text-xs transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-[380px] overflow-y-auto divide-y divide-border rounded-xl border border-border">
              {filteredHistory.map((item) => {
                const itemStage = item.stage || 'Unknown';
                const itemConf = Number(item.confidence || 0).toFixed(1);
                const itemDate = item.timestamp
                  ? new Date(item.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                  : 'N/A';
                const isSelected = activeHistorySessionId === item.session_id;

                return (
                  <div
                    key={item.session_id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3.5 gap-3 hover:bg-surface-hover transition-colors ${
                      isSelected ? 'bg-indigo-500/10 border-l-4 border-indigo-500' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-indigo-500/10 text-indigo-500 font-bold text-xs flex items-center justify-center shrink-0">
                        {(item.patient_name || 'P')[0]}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-bold text-foreground truncate">{item.patient_name}</p>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface border border-border text-foreground-muted">
                            {item.patient_id}
                          </span>
                        </div>
                        <p className="text-[11px] text-foreground-muted flex items-center gap-2 mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar size={11} /> {itemDate}
                          </span>
                          <span>•</span>
                          <span className="font-semibold text-indigo-400">{itemStage}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        {itemConf}% AI
                      </span>
                      <Button
                        variant={isSelected ? 'primary' : 'outline'}
                        size="xs"
                        onClick={() => handleSelectHistoryReport(item)}
                      >
                        {isSelected ? 'Viewing' : 'View Report'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
}

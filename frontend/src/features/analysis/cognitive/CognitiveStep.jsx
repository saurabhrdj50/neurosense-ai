import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionVStack = Motion.create(VStack)
import {
  ChevronLeft, ChevronRight, BookOpen, Maximize2, X,
  PenTool, Clock, Calendar, Brain, Target, Activity, Info, Sparkles,
  MessageSquare, Eye, Leaf, MapPin, Hash, ListOrdered, Scale,
  Lightbulb, KeyRound, Phone, AlertTriangle, Trash2, CheckCircle2
} from 'lucide-react'

/* ── Cognitive domains covered by the screening profile ─────────────── */
const DOMAIN_CONFIG = {
  orientation:        { label: 'Orientation' },
  immediate_memory:   { label: 'Immediate Memory' },
  delayed_memory:     { label: 'Delayed Memory' },
  working_memory:     { label: 'Working Memory' },
  attention:          { label: 'Attention' },
  verbal_fluency:     { label: 'Verbal Fluency' },
  language:           { label: 'Language' },
  executive_function: { label: 'Executive Function' },
  reasoning:          { label: 'Reasoning' },
  problem_solving:    { label: 'Problem Solving' },
  episodic_memory:    { label: 'Episodic Memory' },
}

/* ── 15-question multi-domain cognitive screening battery ───────────── */
const GUIDED_QUESTIONS = [
  {
    id: 'orient_date', domain: 'orientation', label: "Today's Date",
    subtitle: 'Temporal orientation prompt',
    prompt: "What is today's date, including the day, month, and year?",
    assesses: 'Temporal orientation',
    max: 4, icon: Calendar, visualType: 'calendar_clock',
  },
  {
    id: 'orient_place', domain: 'orientation', label: 'Current Location',
    subtitle: 'Spatial orientation prompt',
    prompt: 'Can you tell me where we are right now? Please name the place, city, and country.',
    assesses: 'Spatial orientation',
    max: 4, icon: MapPin, visualType: 'location',
  },
  {
    id: 'register_3words', domain: 'immediate_memory', label: '3-Word Registration',
    subtitle: 'Immediate registration & attention',
    prompt: 'I will say three words: Apple, Table, River. Please repeat all three words back to me.',
    assesses: 'Immediate registration and attention',
    max: 4, icon: Brain, wordbank: ['Apple', 'Table', 'River'], visualType: 'words_register',
  },
  {
    id: 'delay_recall', domain: 'delayed_memory', label: '3-Word Delayed Recall',
    subtitle: 'Short-term memory after a delay',
    prompt: 'Earlier, I asked you to remember three words. What were those three words?',
    assesses: 'Short-term/delayed memory',
    max: 4, icon: Brain, wordbank: ['Apple', 'Table', 'River'], visualType: 'words_recall',
    clinicianNote: 'For a valid test, do not show the original words again before asking this question.',
  },
  {
    id: 'digit_span_fwd', domain: 'working_memory', label: 'Digit Span (Forward)',
    subtitle: 'Working memory & attention',
    prompt: 'Please repeat these numbers in the same order: 7 – 2 – 9 – 4 – 1.',
    assesses: 'Working memory and attention',
    max: 4, icon: Hash, digits: ['7', '2', '9', '4', '1'], visualType: 'digits',
    reference: ['A reverse version can be added later: repeat 3 – 8 – 1 – 6 backwards.'],
  },
  {
    id: 'serial_7', domain: 'attention', label: 'Serial Subtraction',
    subtitle: 'Sustained attention & mental calculation',
    prompt: 'Starting from 100, subtract 7 repeatedly. What do you get each time?',
    assesses: 'Sustained attention, working memory and mental calculation',
    max: 4, icon: Sparkles, expected: ['93', '86', '79', '72', '65'], visualType: 'serial7',
  },
  {
    id: 'animal_fluency', domain: 'verbal_fluency', label: 'Verbal Fluency',
    subtitle: 'Semantic memory, language retrieval & executive function',
    prompt: 'In one minute, tell me as many different animals as you can think of.',
    assesses: 'Semantic memory, language retrieval and executive function',
    max: 4, icon: MessageSquare, visualType: 'fluency',
    scoring: '11+ animals = 4 · 8–10 = 3 · 5–7 = 1–2 · fewer than 5 = 0',
    record: ['number of unique animals', 'repetitions', 'long pauses', 'response time'],
  },
  {
    id: 'object_naming', domain: 'language', label: 'Object Naming',
    subtitle: 'Naming ability & lexical retrieval',
    prompt: 'What is this object called?',
    assesses: 'Naming ability and lexical retrieval',
    max: 4, icon: Eye, objects: [
      { name: 'Watch', Icon: Clock },
      { name: 'Key', Icon: KeyRound },
      { name: 'Pen', Icon: PenTool },
      { name: 'Telephone', Icon: Phone },
    ], visualType: 'naming',
    record: ['Spoken response contains information beyond simply correct/incorrect.'],
  },
  {
    id: 'sentence_compreh', domain: 'language', label: 'Sentence Comprehension',
    subtitle: 'Language comprehension & attention',
    prompt: '"Before you touch the blue card, point to the red card." What should you do first?',
    assesses: 'Language comprehension and attention',
    max: 4, icon: MessageSquare, visualType: 'sentence',
    reference: ['Expected concept: point to the red card first.'],
  },
  {
    id: 'multi_step_cmd', domain: 'executive_function', label: 'Multi-Step Instructions',
    subtitle: 'Comprehension, sequencing & working memory',
    prompt: 'Please pick up this paper, fold it in half, and place it on the table.',
    assesses: 'Comprehension, sequencing, working memory and executive functioning',
    max: 4, icon: ListOrdered, steps: ['Pick up paper', 'Fold it in half', 'Place it on the table'], visualType: 'multi_step',
  },
  {
    id: 'logical_reason', domain: 'reasoning', label: 'Logical Reasoning',
    subtitle: 'Deductive reasoning prompt',
    prompt: 'If all roses are flowers, and some flowers are red, can we conclude that all roses are red?',
    assesses: 'Logical reasoning',
    max: 4, icon: Scale, visualType: 'logic',
    reference: ['Expected concept: No.'],
  },
  {
    id: 'abstraction', domain: 'reasoning', label: 'Abstraction',
    subtitle: 'Abstract thinking & conceptualization',
    prompt: 'What is similar about a train and a car?',
    assesses: 'Abstract thinking and conceptualization',
    max: 4, icon: Brain, visualType: 'abstraction',
    reference: ['Strong response identifies the shared category: "Both are means of transportation."'],
  },
  {
    id: 'months_reverse', domain: 'executive_function', label: 'Months in Reverse',
    subtitle: 'Working memory & executive sequencing',
    prompt: 'Tell me the months of the year in reverse order, starting with December.',
    assesses: 'Working memory, attention and executive sequencing',
    max: 4, icon: Calendar, months: ['Dec', 'Nov', 'Oct', 'Sep', 'Aug', 'Jul', 'Jun', 'May', 'Apr', 'Mar', 'Feb', 'Jan'], visualType: 'months',
    scoring: '12 correct = 4 · 8–11 = 3 · 4–7 = 1–2 · fewer than 4 = 0',
  },
  {
    id: 'problem_solve', domain: 'problem_solving', label: 'Situational Problem Solving',
    subtitle: 'Reasoning, planning, judgment & problem solving',
    prompt: 'Imagine that you are at home and suddenly realize that you have left your house keys inside the locked house. What would you do?',
    assesses: 'Reasoning, planning, judgment and problem solving',
    max: 4, icon: Lightbulb, visualType: 'problem',
    record: ['Do not score only the final answer — record the reasoning expressed in the response.'],
  },
  {
    id: 'auto_memory', domain: 'episodic_memory', label: 'Everyday Memory',
    subtitle: 'Episodic memory, sequencing & narrative',
    prompt: 'Can you describe what you did yesterday from the time you woke up until you went to sleep?',
    assesses: 'Episodic memory, sequencing, narrative organization and temporal consistency',
    max: 4, icon: BookOpen, visualType: 'chronology',
    record: ['pauses', 'repetitions', 'incomplete sentences', 'lexical diversity', 'speech rate', 'hesitation', 'semantic coherence', 'narrative structure', 'information density'],
  },
]

const QUESTION_BY_ID = Object.fromEntries(GUIDED_QUESTIONS.map(q => [q.id, q]))

export function CognitiveStep({ cognData, setCognData }) {
  const reduced = useReducedMotionPref()
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [patientModalText, setPatientModalText] = useState(null)
  const [revealWords, setRevealWords] = useState(false)

  const breakdown = cognData.screening_breakdown || {}

  const answeredIds = GUIDED_QUESTIONS
    .map(q => q.id)
    .filter(id => breakdown[id] !== undefined && breakdown[id] !== '' && breakdown[id] !== null)

  const questionsCompleted = answeredIds.length
  const rawTotal = answeredIds.reduce((s, id) => s + Number(breakdown[id] || 0), 0)
  const rawMax = answeredIds.reduce((s, id) => s + QUESTION_BY_ID[id].max, 0)
  const compositeScore = rawMax > 0 ? Math.round((rawTotal / rawMax) * 100) : 0

  const computeBrainStage = (completed, score) => {
    if (completed === 0) {
      return {
        stage: 'Pending Assessment',
        tone: 'warning',
        iconColor: 'text-warning',
        message: 'Complete the assessment to see your results'
      }
    }
    if (completed < GUIDED_QUESTIONS.length) {
      return {
        stage: 'Screening In Progress',
        tone: 'info',
        iconColor: 'text-accent',
        message: `Score all ${GUIDED_QUESTIONS.length} items before interpreting this screening profile`
      }
    }
    if (score >= 80) {
      return {
        stage: 'Normal Cognition',
        tone: 'success',
        iconColor: 'text-success',
        message: 'Screening profile indicates healthy functioning across cognitive domains'
      }
    }
    if (score >= 70) {
      return {
        stage: 'Subtle Decline',
        tone: 'info',
        iconColor: 'text-accent',
        message: 'Slight variations noted; consistent with mild age-associated changes'
      }
    }
    if (score >= 50) {
      return {
        stage: 'Mild Memory Loss (MCI)',
        tone: 'warning',
        iconColor: 'text-warning',
        message: 'Screening profile aligns with mild cognitive impairment criteria'
      }
    }
    if (score >= 30) {
      return {
        stage: 'Moderate Decline',
        tone: 'warning',
        iconColor: 'text-warning',
        message: 'Moderate cognitive deficit across several domains'
      }
    }
    return {
      stage: 'Significant Impairment',
      tone: 'danger',
      iconColor: 'text-danger',
      message: 'Substantial decline noted; clinical consultation recommended'
    }
  }

  const brainStage = computeBrainStage(questionsCompleted, compositeScore)

  useEffect(() => {
    const bd = cognData.screening_breakdown || {}
    const answered = GUIDED_QUESTIONS.filter(
      q => bd[q.id] !== undefined && bd[q.id] !== '' && bd[q.id] !== null
    )
    const rawTotal = answered.reduce((s, q) => s + Number(bd[q.id] || 0), 0)
    const rawMax = answered.reduce((s, q) => s + q.max, 0)
    const comp = rawMax > 0 ? Math.round((rawTotal / rawMax) * 100) : 0
    const stage = computeBrainStage(answered.length, comp)

    const domains = {}
    GUIDED_QUESTIONS.forEach(q => {
      const val = bd[q.id]
      if (val === undefined || val === '' || val === null) return
      const d = domains[q.domain] || { score: 0, max: 0 }
      d.score += Number(val)
      d.max += q.max
      domains[q.domain] = d
    })
    Object.keys(domains).forEach(k => {
      domains[k].pct = domains[k].max > 0 ? Math.round((domains[k].score / domains[k].max) * 100) : 0
    })

    setCognData(prev => {
      const unchanged =
        prev.composite_score === comp &&
        prev.questions_completed === answered.length &&
        prev.nia_aa_stage === stage.stage &&
        JSON.stringify(prev.domains) === JSON.stringify(domains) &&
        (prev.screening_breakdown || {}) === bd
      if (unchanged) return prev
      return {
        ...prev,
        screening_breakdown: bd,
        domains,
        composite_score: comp,
        questions_completed: answered.length,
        nia_aa_stage: stage.stage,
        // Deliberately NO fabricated mmse/moca: the backend treats any
        // mmse/moca value as a clinician-administered instrument score,
        // which changes report wording and impairment banding. Derived
        // estimates are the backend's job (evaluator.py, labeled as such).
      }
    })
    // Only re-run when the actual answers change — depending on the whole
    // cognData object while calling setCognData inside caused an infinite
    // render loop (stage object identity never matched), freezing the UI
    // so points could not be selected.
  }, [cognData.screening_breakdown, setCognData])

  const currentQ = GUIDED_QUESTIONS[currentQIndex]
  const isCurrentAnswered = Object.prototype.hasOwnProperty.call(breakdown, currentQ.id)
  const currentScore = breakdown[currentQ.id]

  const setQuestionScore = (questionId, scoreVal) => {
    setCognData(p => ({
      ...p,
      screening_breakdown: { ...(p.screening_breakdown || {}), [questionId]: scoreVal }
    }))
  }

  // One-tap scoring: selecting points on a not-yet-answered question scores
  // it and glides to the next question — the whole battery becomes tap-tap-tap.
  // Re-tapping a score on an already-answered question just updates it.
  const scoreAndAdvance = (questionId, scoreVal) => {
    const wasAnswered = Object.prototype.hasOwnProperty.call(breakdown, questionId)
    setQuestionScore(questionId, scoreVal)
    if (!wasAnswered && currentQIndex < GUIDED_QUESTIONS.length - 1) {
      window.setTimeout(() => setCurrentQIndex(i => Math.min(GUIDED_QUESTIONS.length - 1, i + 1)), 400)
    }
  }

  const clearCurrentScore = () => {
    setCognData(prev => {
      const nextBreakdown = { ...(prev.screening_breakdown || {}) }
      delete nextBreakdown[currentQ.id]
      return { ...prev, screening_breakdown: nextBreakdown }
    })
  }

  const clearAssessment = () => {
    setCognData({})
    setCurrentQIndex(0)
    setRevealWords(false)
  }

  // Clinically meaningful progress: how much of the battery is SCORED,
  // not just which question is on screen.
  const scoredPercentage = Math.round((questionsCompleted / GUIDED_QUESTIONS.length) * 100)

  /* ── Right-column reference visual for the current question ────────── */
  const renderReferenceVisual = () => {
    if (currentQ.visualType === 'naming') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
            Object Naming Reference
          </Text>
          <Grid columns={2} gap={2.5}>
            {currentQ.objects.map((obj, i) => {
              const ObjIcon = obj.Icon
              return (
                <VStack key={obj.name} gap={1} vAlign="center" className="rounded-xl border border-border bg-card p-3">
                  <ObjIcon size={30} className="text-accent" aria-hidden="true" />
                  <Text type="supporting" weight="semibold">{i + 1}. {obj.name}</Text>
                </VStack>
              )
            })}
          </Grid>
        </VStack>
      )
    }

    if (currentQ.visualType === 'words_recall') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
            Delayed Recall
          </Text>
          <VStack gap={1.5} className="rounded-xl border border-warning/25 bg-warning/5 p-3.5 text-left">
            <HStack gap={1.5} vAlign="center">
              <AlertTriangle size={14} className="text-warning" aria-hidden="true" />
              <Text type="label" weight="semibold" className="text-warning">Clinician Note</Text>
            </HStack>
            <Text type="supporting" color="secondary" className="leading-snug">{currentQ.clinicianNote}</Text>
          </VStack>
          <AstryxButton
            type="button"
            variant="secondary"
            size="sm"
            label={`${revealWords ? 'Hide' : 'Reveal'} original words (clinician only)`}
            onClick={() => setRevealWords(v => !v)}
          />
          <AnimatePresence>
            {revealWords && (
              <MotionVStack
                gap={0}
                initial={reduced ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <HStack gap={2} wrap="wrap">
                  {currentQ.wordbank.map(w => (
                    <Text key={w} type="body" weight="semibold" className="rounded-full border border-border bg-card px-3 py-1.5">
                      {w}
                    </Text>
                  ))}
                </HStack>
              </MotionVStack>
            )}
          </AnimatePresence>
        </VStack>
      )
    }

    if (currentQ.visualType === 'words_register') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">3 Words to Register</Text>
          <HStack gap={2} wrap="wrap" justify="center">
            {currentQ.wordbank.map(w => (
              <Text key={w} type="body" weight="semibold" className="rounded-xl border border-border bg-card px-3.5 py-2">
                {w}
              </Text>
            ))}
          </HStack>
        </VStack>
      )
    }

    if (currentQ.visualType === 'digits') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Digit String</Text>
          <HStack gap={2} wrap="wrap" justify="center">
            {currentQ.digits.map(d => (
              <VStack key={d} gap={0} className="h-11 w-11 items-center justify-center rounded-xl border border-border bg-card">
                <Text type="body" weight="semibold" className="font-mono text-accent">{d}</Text>
              </VStack>
            ))}
          </HStack>
          {currentQ.reference?.map(r => (
            <Text key={r} type="supporting" color="secondary" className="mx-auto max-w-xs text-center">{r}</Text>
          ))}
        </VStack>
      )
    }

    if (currentQ.visualType === 'serial7') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Expected Sequence</Text>
          <HStack gap={1.5} wrap="wrap" justify="center" vAlign="center">
            <Text type="body" weight="semibold" className="rounded-lg border border-border bg-card px-3 py-1.5 font-mono">100</Text>
            <Text type="body" color="secondary" aria-hidden="true">→</Text>
            {currentQ.expected.map(d => (
              <Text key={d} type="body" weight="semibold" className="rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-accent">
                {d}
              </Text>
            ))}
          </HStack>
        </VStack>
      )
    }

    if (currentQ.visualType === 'months') {
      return (
        <VStack gap={3} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Starting Point: December</Text>
          <HStack gap={1} wrap="wrap" justify="center">
            {currentQ.months.map(m => (
              <Text key={m} type="supporting" weight="semibold" className="rounded-md border border-border bg-card px-2 py-1">
                {m}
              </Text>
            ))}
          </HStack>
          {currentQ.scoring && <Text type="supporting" color="secondary" className="mx-auto max-w-xs text-center">{currentQ.scoring}</Text>}
        </VStack>
      )
    }

    if (currentQ.visualType === 'multi_step') {
      return (
        <VStack gap={2.5} className="z-10 w-full">
          <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">3 Steps in Order</Text>
          {currentQ.steps.map((s, i) => (
            <HStack key={s} gap={2.5} vAlign="center" className="rounded-xl border border-border bg-card px-3 py-2">
              <VStack gap={0} className="h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
                <Text type="label" weight="semibold" className="text-accent">{i + 1}</Text>
              </VStack>
              <Text type="supporting" weight="semibold">{s}</Text>
            </HStack>
          ))}
        </VStack>
      )
    }

    return (
      <VStack gap={3} className="z-10 w-full">
        {currentQ.reference?.length > 0 && (
          <VStack gap={1.5} className="w-full">
            <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Assessor Reference</Text>
            {currentQ.reference.map(r => (
              <Text key={r} type="supporting" color="secondary" className="rounded-lg border border-border bg-card px-3 py-2 text-left">{r}</Text>
            ))}
          </VStack>
        )}

        {currentQ.record?.length > 0 && (
          <VStack gap={1.5} className="w-full">
            <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Record from Speech</Text>
            <HStack gap={1.5} wrap="wrap" justify="center">
              {currentQ.record.map(r => (
                <Text key={r} type="supporting" className="rounded-full border border-border bg-card px-2 py-1">{r}</Text>
              ))}
            </HStack>
          </VStack>
        )}

        {currentQ.scoring && !currentQ.record && currentQ.reference?.length === 0 && (
          <Text type="supporting" color="secondary" className="mx-auto max-w-xs text-center">{currentQ.scoring}</Text>
        )}

        {!currentQ.reference?.length && !currentQ.record?.length && (
          <VStack gap={3} vAlign="center">
            <VStack gap={0} className="h-20 w-20 items-center justify-center rounded-full border border-border bg-card text-accent">
              <Calendar size={36} aria-hidden="true" />
            </VStack>
            <VStack gap={1} vAlign="center">
              <Text type="body" className="font-editorial italic text-foreground">"Small steps to a sharper you"</Text>
              <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Guidance for clinical assessor</Text>
            </VStack>
          </VStack>
        )}
      </VStack>
    )
  }

  const currentDomain = DOMAIN_CONFIG[currentQ.domain] || { label: 'Cognitive' }

  useEffect(() => {
    if (!patientModalText) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setPatientModalText(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [patientModalText])

  const stageToneClasses = {
    success: 'border-success/25 bg-success/5',
    warning: 'border-warning/25 bg-warning/5',
    danger: 'border-danger/25 bg-danger/5',
    info: 'border-accent/25 bg-accent/5',
  }

  return (
    <VStack gap={5}>
      {/* ── FULLSCREEN PATIENT PRESENTATION MODAL ───────────────────────── */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {patientModalText && (
            <MotionVStack
              role="dialog"
              aria-modal="true"
              aria-label="Patient Presentation Mode"
              gap={0}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setPatientModalText(null)
              }}
              className="fixed inset-0 z-50 items-center justify-center bg-canvas/95 p-6 text-center backdrop-blur-sm"
            >
              <AstryxButton
                type="button"
                variant="secondary"
                size="sm"
                aria-label="Close presentation mode"
                onClick={() => setPatientModalText(null)}
                icon={<X size={18} aria-hidden="true" />}
                label="Close"
                className="fixed right-6 top-6 z-10"
              />

              <VStack gap={6} className="pointer-events-auto max-w-2xl">
                <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
                  Patient Presentation Mode
                </Text>

                <AstryxCard padding={8} elevation="low" className="border border-border bg-card">
                  <Heading level={1} className="font-editorial text-4xl leading-tight tracking-tight text-foreground sm:text-6xl">
                    {patientModalText}
                  </Heading>
                </AstryxCard>

                <Text type="body" color="secondary">
                  Present this prompt to the patient. Click Close, click outside, or press Escape to exit.
                </Text>
              </VStack>
            </MotionVStack>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ── TOP HEADER ──────────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <VStack gap={5}>
          <HStack gap={4} justify="between" vAlign="center" className="flex-col lg:flex-row">
            <HStack gap={3.5} vAlign="center">
              <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
                <Brain size={26} aria-hidden="true" />
              </VStack>
              <VStack gap={0.5}>
                <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                  Memory &amp; thinking
                </Heading>
                <Text type="body" color="secondary">
                  Work through the {GUIDED_QUESTIONS.length} existing screening questions across cognitive domains
                </Text>
              </VStack>
            </HStack>

            <HStack gap={4} vAlign="center" className="self-start lg:self-auto">
              <VStack gap={0} className="hidden text-right sm:flex">
                <Text type="body" className="font-editorial italic text-accent">A healthier mind,</Text>
                <Text type="body" className="font-editorial italic text-muted">brighter tomorrows</Text>
              </VStack>
              <VStack gap={0} className="relative h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-accent">
                <Leaf size={20} aria-hidden="true" />
              </VStack>
            </HStack>
          </HStack>

          {questionsCompleted > 0 && (
            <HStack justify="end">
              <AstryxButton
                type="button"
                variant="ghost"
                size="sm"
                label="Clear scores"
                icon={<Trash2 size={14} aria-hidden="true" />}
                onClick={clearAssessment}
              />
            </HStack>
          )}

          {/* ── TOP SUMMARY CARDS ─────────────────────────────────────────── */}
          <Grid columns={{ minWidth: 240, max: 3 }} gap={3.5}>
            <AstryxCard padding={4} elevation="none" className="border border-border bg-surface">
              <VStack gap={2.5}>
                <HStack gap={2.5} vAlign="center">
                  <VStack gap={0} className="h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-accent">
                    <BookOpen size={17} aria-hidden="true" />
                  </VStack>
                  <VStack gap={0}>
                    <Text type="body" weight="semibold">Questions Completed</Text>
                    <Text type="supporting" color="secondary">Of {GUIDED_QUESTIONS.length} screening items</Text>
                  </VStack>
                </HStack>
                <HStack justify="between" vAlign="end">
                  <HStack gap={1} vAlign="end">
                    <Text type="display-1" className="font-editorial leading-none">{questionsCompleted}</Text>
                    <Text type="body" color="secondary">/ {GUIDED_QUESTIONS.length}</Text>
                  </HStack>
                  <Text type="label" color="secondary" className="font-mono">{scoredPercentage}%</Text>
                </HStack>
                <ProgressBar
                  value={questionsCompleted}
                  max={GUIDED_QUESTIONS.length}
                  label="Questions completed"
                  isLabelHidden
                  variant="accent"
                />
              </VStack>
            </AstryxCard>

            <AstryxCard padding={4} elevation="none" className="border border-border bg-surface">
              <VStack gap={2.5}>
                <HStack gap={2.5} vAlign="center">
                  <VStack gap={0} className="h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-accent">
                    <Target size={17} aria-hidden="true" />
                  </VStack>
                  <VStack gap={0}>
                    <Text type="body" weight="semibold">Composite Screening Score</Text>
                    <Text type="supporting" color="secondary">Normalized across answered domains</Text>
                  </VStack>
                </HStack>
                <HStack justify="between" vAlign="end">
                  <HStack gap={1} vAlign="end">
                    <Text type="display-1" className="font-editorial leading-none">{compositeScore}</Text>
                    <Text type="body" color="secondary">/ 100</Text>
                  </HStack>
                  <Text type="label" color="secondary" className="font-mono">{compositeScore}%</Text>
                </HStack>
                <ProgressBar
                  value={compositeScore}
                  max={100}
                  label="Composite screening score"
                  isLabelHidden
                  variant="accent"
                />
              </VStack>
            </AstryxCard>

            <AstryxCard padding={4} elevation="none" className={`border ${stageToneClasses[brainStage.tone] || 'border-border bg-surface'}`}>
              <VStack gap={2.5} className="h-full justify-between">
                <VStack gap={1}>
                  <HStack justify="between" vAlign="center">
                    <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Overall Memory Status</Text>
                    <VStack gap={0} className="h-7 w-7 items-center justify-center rounded-lg border border-border bg-card">
                      <Activity size={15} className={brainStage.iconColor} aria-hidden="true" />
                    </VStack>
                  </HStack>
                  <Text type="large" weight="semibold" className="leading-tight">{brainStage.stage}</Text>
                </VStack>
                <HStack gap={1.5} vAlign="center" className="rounded-lg border border-border bg-card px-2.5 py-1.5">
                  <Info size={13} className="shrink-0 text-subtle" aria-hidden="true" />
                  <Text type="supporting" color="secondary">{brainStage.message}</Text>
                </HStack>
              </VStack>
            </AstryxCard>
          </Grid>
        </VStack>
      </AstryxCard>

      {/* ── QUESTION STEPPER ────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-surface">
        <VStack gap={5}>
          <HStack gap={1.5} wrap="wrap" role="group" aria-label="Assessment questions navigation">
            {GUIDED_QUESTIONS.map((question, index) => {
              const answered = Object.prototype.hasOwnProperty.call(breakdown, question.id)
              return (
                <AstryxButton
                  key={question.id}
                  type="button"
                  size="sm"
                  variant={currentQIndex === index ? 'primary' : answered ? 'secondary' : 'ghost'}
                  onClick={() => { setCurrentQIndex(index); setRevealWords(false) }}
                  aria-label={`Question ${index + 1}: ${question.label}${answered ? ', scored' : ', not scored'}`}
                  label={answered && currentQIndex !== index ? '' : String(index + 1)}
                  icon={answered && currentQIndex !== index ? <CheckCircle2 size={15} aria-hidden="true" /> : undefined}
                  isIconOnly={answered && currentQIndex !== index}
                  className="min-h-9 min-w-9"
                />
              )
            })}
          </HStack>

          <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-3">
            <HStack gap={2} vAlign="center">
              <VStack gap={0} className="h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-accent">
                <BookOpen size={17} aria-hidden="true" />
              </VStack>
              <VStack gap={0}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text type="body" weight="semibold">Question {currentQIndex + 1} of {GUIDED_QUESTIONS.length}</Text>
                  <Text type="label" className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-accent">
                    {currentDomain.label}
                  </Text>
                </HStack>
              </VStack>
            </HStack>

            <HStack gap={3} vAlign="center">
              <VStack gap={0} className="hidden w-44 sm:flex">
                <ProgressBar
                  value={questionsCompleted}
                  max={GUIDED_QUESTIONS.length}
                  label="Scored questions"
                  isLabelHidden
                  variant="accent"
                />
              </VStack>
              <Text type="label" color="secondary" className="hidden font-mono sm:block">{currentQIndex + 1} / {GUIDED_QUESTIONS.length}</Text>
              <HStack gap={1.5}>
                <AstryxButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  isIconOnly
                  label="Previous question"
                  icon={<ChevronLeft size={18} aria-hidden="true" />}
                  isDisabled={currentQIndex === 0}
                  onClick={() => setCurrentQIndex(i => Math.max(0, i - 1))}
                />
                <AstryxButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  isIconOnly
                  label="Next question"
                  icon={<ChevronRight size={18} aria-hidden="true" />}
                  isDisabled={currentQIndex === GUIDED_QUESTIONS.length - 1}
                  onClick={() => setCurrentQIndex(i => Math.min(GUIDED_QUESTIONS.length - 1, i + 1))}
                />
              </HStack>
            </HStack>
          </HStack>

          <Grid columns={{ minWidth: 320, max: 3 }} gap={5} align="stretch">
            <VStack gap={4} className="lg:col-span-2">
              <VStack gap={3.5}>
                <HStack gap={3} justify="between" vAlign="start" wrap="wrap">
                  <HStack gap={3} vAlign="start">
                    <VStack gap={0} className="mt-0.5 h-10 w-1.5 shrink-0 rounded-full bg-accent" />
                    <VStack gap={0.5}>
                      <HStack gap={2} vAlign="center">
                        <VStack gap={0} className="h-6 w-6 items-center justify-center rounded-md border border-border bg-card text-accent">
                          <currentQ.icon size={14} aria-hidden="true" />
                        </VStack>
                        <Heading level={3} className="font-editorial text-xl tracking-tight text-foreground">{currentQ.label}</Heading>
                      </HStack>
                      <Text type="supporting" color="secondary">{currentQ.subtitle || 'Cognitive screening prompt'}</Text>
                    </VStack>
                  </HStack>

                  <AstryxButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    label="Present to Patient"
                    icon={<Maximize2 size={14} aria-hidden="true" />}
                    onClick={() => setPatientModalText(currentQ.prompt)}
                  />
                </HStack>

                <AstryxCard padding={5} elevation="none" className="border border-border bg-card">
                  <HStack gap={3.5} vAlign="start">
                    <VStack gap={0} className="mt-0.5 h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-accent">
                      <currentQ.icon size={19} aria-hidden="true" />
                    </VStack>
                    <VStack gap={1}>
                      <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Question Prompt</Text>
                      <Text type="large" weight="semibold" className="leading-snug">{currentQ.prompt}</Text>
                      <HStack gap={1} wrap="wrap" className="pt-1">
                        <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Assesses:</Text>
                        <Text type="supporting" color="secondary">{currentQ.assesses}</Text>
                      </HStack>
                    </VStack>
                  </HStack>
                </AstryxCard>
              </VStack>

              <VStack gap={2} className="border-t border-border pt-3">
                <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                  <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Select Points</Text>
                  {currentQ.scoring && <Text type="supporting" color="secondary">{currentQ.scoring}</Text>}
                </HStack>

                <HStack gap={2} wrap="wrap" vAlign="center">
                  <HStack gap={2} wrap="wrap" role="group" aria-label={`Points for ${currentQ.label}`}>
                    {Array.from({ length: currentQ.max + 1 }, (_, score) => {
                      const active = isCurrentAnswered && Number(currentScore) === score
                      return (
                        <AstryxButton
                          key={score}
                          type="button"
                          size="md"
                          variant={active ? 'primary' : 'secondary'}
                          label={String(score)}
                          aria-pressed={active}
                          onClick={() => scoreAndAdvance(currentQ.id, score)}
                          className="min-h-11 min-w-11"
                        />
                      )
                    })}
                  </HStack>
                  {isCurrentAnswered && (
                    <AstryxButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      label="Clear item"
                      onClick={clearCurrentScore}
                    />
                  )}
                </HStack>
              </VStack>
            </VStack>

            <AstryxCard padding={4} elevation="none" className="border border-border bg-card">
              <VStack gap={0} vAlign="center" className="h-full justify-center text-center">
                {renderReferenceVisual()}
              </VStack>
            </AstryxCard>
          </Grid>

          <HStack gap={2} justify="between" vAlign="center" wrap="wrap" className="border-t border-border pt-3">
            <HStack gap={1.5} vAlign="center">
              <Leaf size={14} className="text-accent" aria-hidden="true" />
              <Text type="supporting" weight="semibold">Cognitive Screening Assessment</Text>
            </HStack>
            <Text type="supporting" className="font-editorial italic text-muted">
              Know Your Mind · Build a Brighter Tomorrow
            </Text>
          </HStack>
        </VStack>
      </AstryxCard>
    </VStack>
  )
}

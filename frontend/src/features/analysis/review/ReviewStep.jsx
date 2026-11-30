import React from 'react'
import {
  CheckCircle2, User, Brain, MessageSquare, Mic, HeartPulse,
  ShieldCheck, ChevronRight, XCircle, FileText
} from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'

export function ReviewStep({
  patient,
  mriFile,
  cognData,
  speechText,
  audioFile,
  risk,
  patientText,
  confirmChecked,
  onConfirmChange,
  onGoToStep
}) {
  /* Compute individual section completion & readiness status */
  const isPatientComplete = !!(patient.name && patient.patient_id && patient.age)
  const isMriComplete = !!mriFile
  const isCognitiveComplete = Object.keys(cognData || {}).length > 0
  const isSpeechComplete = !!(speechText || audioFile)
  const isRiskComplete = Object.keys(risk || {}).length > 0

  /* Overall Readiness Percentage Calculation */
  const sectionWeights = [
    { key: 'patient', complete: isPatientComplete, weight: 25 },
    { key: 'mri', complete: isMriComplete, weight: 20 },
    { key: 'cognitive', complete: isCognitiveComplete, weight: 20 },
    { key: 'speech', complete: isSpeechComplete, weight: 20 },
    { key: 'risk', complete: isRiskComplete, weight: 15 },
  ]

  const totalReadiness = sectionWeights.reduce((acc, curr) => acc + (curr.complete ? curr.weight : 0), 0)

  // Count active risk flags
  const activeRiskKeys = Object.keys(risk || {}).filter(k => risk[k] === true)
  const riskFlagCount = activeRiskKeys.length

  /* What the AI will actually use — optional inputs are honest about what
     the analysis can and cannot conclude without them. */
  const modalityStatus = [
    {
      label: 'Clinical notes & symptoms',
      provided: !!patientText,
      ok: 'Included in the linguistic and risk analysis',
      missing: 'No observations entered — symptom context will be missing',
    },
    {
      label: 'MRI scan',
      provided: isMriComplete,
      ok: 'AI staging with Grad-CAM heatmaps will be generated',
      missing: 'Not provided — MRI-specific staging will be unavailable',
    },
    {
      label: 'Cognitive screening',
      provided: isCognitiveComplete,
      ok: `${cognData?.questions_completed || 0} of 15 questions scored`,
      missing: 'No questions scored — cognitive profiling will be skipped',
    },
    {
      label: 'Speech sample',
      provided: isSpeechComplete,
      ok: audioFile ? 'Recorded audio + transcript will be analyzed' : 'Typed transcript will be analyzed',
      missing: 'Not provided — speech biomarkers will be unavailable',
    },
    {
      label: 'Risk factors',
      provided: isRiskComplete,
      ok: `${riskFlagCount} factor${riskFlagCount === 1 ? '' : 's'} flagged`,
      missing: 'None recorded — the risk profile will rely on other modalities',
    },
  ]

  const statusPill = (complete, completeText, pendingText) => (
    <Text
      type="label"
      weight="semibold"
      className={`rounded-full border px-3 py-1 ${
        complete ? 'border-success/25 bg-success/5 text-success' : 'border-border bg-surface text-muted'
      }`}
    >
      {complete ? completeText : pendingText}
    </Text>
  )

  const summaryCard = ({ step, title, description, icon: Icon, status, children, label }) => (
    <AstryxCard
      role="button"
      tabIndex={0}
      onClick={() => onGoToStep(step)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onGoToStep(step)
        }
      }}
      aria-label={label}
      padding={5}
      elevation="low"
      className="group cursor-pointer border border-border bg-surface transition-colors duration-200 hover:border-accent focus:outline-none"
    >
      <VStack gap={3.5}>
        <HStack gap={3} justify="between" vAlign="center" wrap="wrap">
          <HStack gap={3} vAlign="center">
            <VStack gap={0} className="h-10 w-10 shrink-0 items-center justify-center border border-border bg-card text-accent">
              <Icon size={19} aria-hidden="true" />
            </VStack>
            <VStack gap={0}>
              <HStack gap={2} vAlign="center">
                <Text type="code" color="secondary">{String(step + 1).padStart(2, '0')}</Text>
                <Heading level={3} className="font-editorial text-lg text-foreground transition-colors group-hover:text-accent">
                  {title}
                </Heading>
              </HStack>
              <Text type="supporting" color="secondary">{description}</Text>
            </VStack>
          </HStack>

          <HStack gap={2} vAlign="center" className="shrink-0">
            {status}
            <ChevronRight size={18} className="text-subtle transition-colors group-hover:text-accent" aria-hidden="true" />
          </HStack>
        </HStack>
        {children}
      </VStack>
    </AstryxCard>
  )

  return (
    <VStack gap={5}>
      {/* ── Header ───────────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <HStack gap={4} justify="between" vAlign="center" className="flex-col sm:flex-row">
          <HStack gap={3.5} vAlign="center">
            <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
              <ShieldCheck size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0.5}>
              <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                Assessment Review &amp; Report
              </Heading>
              <Text type="body" color="secondary">
                Review all patient details and test information across all 5 modalities before generating your report
              </Text>
            </VStack>
          </HStack>

          <HStack gap={4} vAlign="center" className="self-start sm:self-auto">
            <VStack gap={0} className="text-right">
              <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">Completion Score</Text>
              <Text type="display-1" className={`font-editorial leading-none ${totalReadiness >= 60 ? 'text-success' : 'text-warning'}`}>
                {totalReadiness}%
              </Text>
            </VStack>
            <Text
              type="body"
              weight="semibold"
              className={`rounded-xl border px-4 py-2.5 ${
                totalReadiness >= 60
                  ? 'border-success/25 bg-success/5 text-success'
                  : 'border-warning/25 bg-warning/5 text-warning'
              }`}
            >
              {totalReadiness >= 60 ? 'READY FOR REPORT' : 'INCOMPLETE'}
            </Text>
          </HStack>
        </HStack>
      </AstryxCard>

      {/* ── What will be analyzed ────────────────────────────────────── */}
      {/* Optional inputs are honest about what the report can conclude */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <VStack gap={3}>
          <HStack gap={2} vAlign="center">
            <FileText size={15} className="text-accent" aria-hidden="true" />
            <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
              What the AI will analyze
            </Text>
          </HStack>
          <Grid columns={{ minWidth: 300, max: 2 }} gap={2}>
            {modalityStatus.map(({ label, provided, ok, missing }) => (
              <HStack
                key={label}
                gap={2.5}
                vAlign="start"
                className={`rounded-xl border p-3 ${
                  provided ? 'border-success/25 bg-success/5' : 'border-border bg-card'
                }`}
              >
                {provided
                  ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                  : <XCircle size={15} className="mt-0.5 shrink-0 text-subtle" aria-hidden="true" />}
                <VStack gap={0} className="min-w-0">
                  <Text type="body" weight="semibold">{label}</Text>
                  <Text type="supporting" color={provided ? 'secondary' : 'secondary'} className={provided ? undefined : 'text-warning'}>
                    {provided ? ok : missing}
                  </Text>
                </VStack>
              </HStack>
            ))}
          </Grid>
          <Text type="supporting" color="secondary">
            Analysis typically takes 2–4 minutes. You can add missing items later by re-running the assessment for this patient.
          </Text>
        </VStack>
      </AstryxCard>

      {/* ── Assessment summary ───────────────────────────────────────── */}
      <VStack gap={4}>
        <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
          Assessment Summary (Click Any Box to Edit)
        </Text>

        {summaryCard({
          step: 0,
          title: 'Patient Information',
          description: 'Patient name, age, and ID details',
          icon: User,
          status: statusPill(isPatientComplete, 'Complete', 'Needs Details'),
          label: 'Review and edit Patient Information',
          children: (
            <Grid columns={{ minWidth: 140, max: 4 }} gap={2.5} className="border-t border-border pt-2">
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Full Name</Text>
                <Text type="body" weight="semibold" className="break-words">{patient.name || 'Not entered'}</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Patient ID</Text>
                <Text type="body" weight="semibold" className="break-all font-mono text-accent">{patient.patient_id || 'Not entered'}</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Age &amp; Gender</Text>
                <Text type="body" weight="semibold">{patient.age ? `${patient.age} yrs` : '?'}, {patient.sex || 'M'}</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Years of Schooling</Text>
                <Text type="body" weight="semibold">{patient.education_years || 12} Years</Text>
              </VStack>
            </Grid>
          ),
        })}

        {summaryCard({
          step: 1,
          title: 'Brain MRI Scan',
          description: 'Brain scan image file',
          icon: Brain,
          status: statusPill(isMriComplete, 'Scan Uploaded', 'Not Uploaded'),
          label: 'Review and edit Brain MRI Scan',
          children: (
            <HStack gap={2} justify="between" vAlign="center" wrap="wrap" className="rounded-xl border border-border bg-card p-3">
              <Text type="label" color="secondary" className="shrink-0">Scan Status:</Text>
              <Text type="body" weight="semibold" className="text-right leading-normal text-accent">
                {mriFile ? `Uploaded File: ${mriFile.name}` : 'No MRI scan uploaded (Analysis will run using Cognitive & Speech tests)'}
              </Text>
            </HStack>
          ),
        })}

        {summaryCard({
          step: 2,
          title: 'Cognitive Screening',
          description: '15-question multi-domain cognitive screening battery',
          icon: MessageSquare,
          status: statusPill(isCognitiveComplete, 'Complete', 'Pending'),
          label: 'Review and edit Cognitive Screening',
          children: (
            <Grid columns={{ minWidth: 140, max: 4 }} gap={2.5} className="border-t border-border pt-2">
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Composite Score</Text>
                <Text type="body" weight="semibold" className="text-accent">{cognData.composite_score || 0} / 100</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Questions Completed</Text>
                <Text type="body" weight="semibold" className="text-accent">{cognData.questions_completed || 0} / 15</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Domains Covered</Text>
                <Text type="body" weight="semibold">{Object.keys(cognData.domains || {}).length || 0} / 11</Text>
              </VStack>
              <VStack gap={0} className="rounded-xl border border-border bg-card p-3">
                <Text type="label" color="secondary">Screening Status</Text>
                <Text type="body" weight="semibold">{cognData.nia_aa_stage || 'Pending'}</Text>
              </VStack>
            </Grid>
          ),
        })}

        {summaryCard({
          step: 3,
          title: 'Voice & Speech Test',
          description: 'Voice recording and spoken transcript',
          icon: Mic,
          status: statusPill(isSpeechComplete,
            audioFile ? 'Voice Recorded' : 'Transcript Entered',
            'Not Recorded'),
          label: 'Review and edit Voice and Speech Test',
          children: (
            <HStack gap={2} justify="between" vAlign="center" wrap="wrap" className="rounded-xl border border-border bg-card p-3">
              <Text type="label" color="secondary" className="shrink-0">Voice Transcript:</Text>
              <Text type="body" weight="semibold" className="text-right leading-normal text-accent">
                {speechText ? `Transcript Saved (${speechText.split(/\s+/).filter(Boolean).length} words)` : audioFile ? `Audio File: ${audioFile.name}` : 'No voice recording attached'}
              </Text>
            </HStack>
          ),
        })}

        {summaryCard({
          step: 4,
          title: 'Health & Risk Factors',
          description: 'Daily habits, heart health, and family history flags',
          icon: HeartPulse,
          status: statusPill(isRiskComplete, `${riskFlagCount} Risk Flags Selected`, 'No Risk Flags Selected'),
          label: 'Review and edit Health and Risk Factors',
        })}
      </VStack>

      {/* ── Final confirmation ───────────────────────────────────────── */}
      {!isPatientComplete ? (
        <AstryxBanner
          status="error"
          title="Required patient demographics are missing"
          description="Please complete Step 1 (Patient Details) before confirming analysis."
          icon={<XCircle size={19} aria-hidden="true" />}
          endContent={(
            <AstryxButton
              type="button"
              variant="primary"
              size="sm"
              label="Fix Details"
              endContent={<Text as="span" aria-hidden="true">&rarr;</Text>}
              onClick={() => onGoToStep(0)}
            />
          )}
        />
      ) : (
        <VStack
          as="label"
          gap={3}
          className={`cursor-pointer select-none rounded-xl border p-4 transition-colors duration-200 ${
            confirmChecked ? 'border-success/40 bg-success/5' : 'border-border bg-card hover:border-accent/40'
          }`}
        >
          <HStack gap={3} vAlign="start">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(e) => onConfirmChange?.(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-accent"
            />
            <VStack gap={0}>
              <Text type="body" weight="semibold">I have verified the patient identity and the entered data</Text>
              <Text type="supporting" color="secondary">
                Required before starting the analysis — the report is generated for the patient shown above.
              </Text>
            </VStack>
          </HStack>
        </VStack>
      )}

      <Divider />
    </VStack>
  )
}

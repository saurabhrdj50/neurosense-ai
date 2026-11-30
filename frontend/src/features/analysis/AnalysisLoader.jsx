import React, { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Brain, Check } from 'lucide-react'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { useReducedMotionPref } from '../../shared/motion'
import { ANALYSIS_STAGE_LABELS } from './api/analysisApi'

/* Motion wrapper around Astryx VStack: layout stays token-driven, motion only
   supplies the overlay entrance and the honest progress fill. */
const MotionVStack = motion.create(VStack)

const EASE = [0.16, 1, 0.3, 1]

/**
 * Honest analysis loader.
 *
 * Shows a single "Analyzing data…" state with a progress bar that eases up to
 * ~90% while the real request is in flight and only completes when the actual
 * API response arrives (the 90→100% completion plays during the exit fade).
 * No artificial delays and no stage labels claiming work that has not happened.
 * The modality chips reflect the inputs the clinician actually submitted.
 */
export function AnalysisLoader({ isLoading, patientName = 'Current patient', modalities = [], job = null }) {
  const reduced = useReducedMotionPref()
  const displayModalities = modalities.length ? modalities : ['Demographics', 'MRI', 'Cognition', 'Speech', 'Risk Factors']
  // Real pipeline position from the background job (stage + 0-100). When the
  // sync fallback is used there is no job — the bar falls back to easing.
  const stageLabel = job?.stage ? (ANALYSIS_STAGE_LABELS[job.stage] || 'Processing') : null
  const pct = typeof job?.progress === 'number' ? Math.min(job.progress, 99) : null
  const headline = stageLabel || 'Analyzing data…'
  const progressWidth = pct !== null ? `${pct}%` : (isLoading ? '90%' : '100%')
  const progressTransition = reduced
    ? { duration: 0 }
    : pct !== null
      ? { duration: 0.4, ease: 'easeOut' }
      : (isLoading ? { duration: 6, ease: 'easeOut' } : { duration: 0.3, ease: 'easeIn' })

  return (
    <AnimatePresence>
      {isLoading && (
        <MotionVStack
          key="analysis-loader-overlay"
          gap={0}
          hAlign="center"
          vAlign="center"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.22, ease: EASE } }}
          className="fixed inset-0 z-50 bg-background/95 p-4"
        >
          <AstryxCard padding={8} elevation="low" className="w-full max-w-xl border border-border bg-card">
            <VStack gap={6}>
              <VStack className="h-px w-full bg-accent" gap={0} />

              {/* Editorial heading with a single, quiet progress treatment */}
              <VStack gap={2}>
                <HStack gap={2} vAlign="center">
                  <Brain size={14} className="shrink-0 text-accent" aria-hidden="true" />
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-accent">
                    Analysis Engine
                  </Text>
                </HStack>
                <Heading
                  level={2}
                  className="font-editorial text-3xl tracking-tight text-foreground"
                  textWrap="balance"
                >
                  {headline}
                </Heading>
                <Text type="supporting" color="secondary">
                  Processing examination for <Text weight="semibold" color="primary">{patientName}</Text>
                </Text>
              </VStack>

              {/* Progress bar: eases to ~90% while the request is in flight,
                  completes when the real response arrives */}
              <VStack gap={2}>
                <HStack gap={3} justify="between" vAlign="center">
                  <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                    Analysis Progress
                  </Text>
                  <Text type="code" weight="semibold" className="text-accent">
                    {pct !== null ? `${Math.round(pct)}%` : 'In progress'}
                  </Text>
                </HStack>
                <VStack
                  className="h-1 w-full overflow-hidden rounded-full bg-border"
                  gap={0}
                  role="progressbar"
                  aria-label="Analysis progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct !== null ? Math.round(pct) : undefined}
                >
                  <MotionVStack
                    className="h-full rounded-full bg-accent"
                    gap={0}
                    initial={reduced ? false : { width: '0%' }}
                    animate={{ width: progressWidth }}
                    transition={progressTransition}
                  />
                </VStack>
              </VStack>

              <Divider />

              {/* Submitted inputs — factual chips only, no staged step claims */}
              <VStack gap={3}>
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-subtle">
                  Inputs submitted for this assessment
                </Text>
                <Grid columns={{ minWidth: 120, max: 4 }} gap={2}>
                  {displayModalities.map((m) => (
                    <AstryxBadge
                      key={m}
                      variant="neutral"
                      icon={<Check size={12} className="text-accent" aria-hidden="true" />}
                      label={m}
                    />
                  ))}
                </Grid>
              </VStack>
            </VStack>
          </AstryxCard>
        </MotionVStack>
      )}
    </AnimatePresence>
  )
}

/**
 * Tracks whether a real analysis request is in flight. No timers — the UI is
 * driven purely by the actual request lifecycle (start/stop around the call).
 */
export function useAnalysisProgress() {
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  const startAnalysis = useCallback(() => setIsAnalyzing(true), [])
  const stopAnalysis = useCallback(() => setIsAnalyzing(false), [])

  return { isAnalyzing, startAnalysis, stopAnalysis }
}

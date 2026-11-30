/**
 * @fileoverview First-run onboarding tour: a 3-step spotlight coach-mark that
 * walks new clinicians past the sidebar, the command palette, and the
 * assessment entry point. Anchored to elements carrying `data-tour`
 * attributes; the dismissal flag lives in localStorage
 * (`neurosense_onboarding_done`) and is owned by the caller.
 *
 * Rendered through a portal on <body> because the app shell animates
 * `filter`/`transform` on ancestors, which would otherwise turn `fixed`
 * positioning into a containing block and misplace the spotlight.
 */
import React, { useState, useEffect, useLayoutEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { softSpring, useReducedMotionPref } from '../motion'

const MotionVStack = motion.create(VStack)

const TOUR_STEPS = [
  {
    selector: '[data-tour="sidebar-nav"]',
    title: 'Your navigation hub',
    body: 'Jump between the Dashboard, the Patient List, and new assessments from here. The sidebar collapses when you need more room.',
  },
  {
    selector: '[data-tour="command-palette"]',
    title: 'Everything is searchable',
    body: 'Press Ctrl+K (⌘K on Mac) any time to find a patient or jump to any page without clicking around.',
  },
  {
    selector: '[data-tour="new-assessment"]',
    title: 'Start your first assessment',
    body: 'The assessment wizard walks through patient details, MRI, cognition, speech, and risk factors. Drafts auto-save, so you can safely step away.',
  },
]

const CARD_WIDTH = 320
const VIEWPORT_MARGIN = 16

function isElementVisible(el) {
  if (!el) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

export default function OnboardingTour({ open, onClose }) {
  const reduced = useReducedMotionPref()
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState(null)
  const [cardPos, setCardPos] = useState(null)

  const step = TOUR_STEPS[stepIndex]

  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setStepIndex(0)
  }

  const measure = useCallback(() => {
    if (!open) return
    const el = document.querySelector(step?.selector)
    if (!isElementVisible(el)) {
      setTargetRect(null)
      setCardPos(null)
      return
    }
    const rect = el.getBoundingClientRect()
    setTargetRect(rect)

    const cardHeightEstimate = 230
    const viewportH = window.innerHeight
    let top
    if (rect.height > viewportH * 0.55) {
      top = (viewportH - cardHeightEstimate) / 2 - 30
    } else if (viewportH - rect.bottom > cardHeightEstimate + 16 || rect.top < cardHeightEstimate) {
      top = rect.bottom + 12
    } else {
      top = rect.top - cardHeightEstimate - 12
    }
    top = Math.min(top, viewportH - cardHeightEstimate - VIEWPORT_MARGIN)
    top = Math.max(VIEWPORT_MARGIN, top)
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left),
      window.innerWidth - CARD_WIDTH - VIEWPORT_MARGIN
    )
    setCardPos({ top, left })
  }, [open, step?.selector])

  useLayoutEffect(() => {
    if (!open) return undefined
    const raf = requestAnimationFrame(measure)
    const t = setTimeout(measure, 450)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, stepIndex, measure])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (stepIndex < TOUR_STEPS.length - 1) setStepIndex((i) => i + 1)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, stepIndex, onClose])

  if (!open || !step) return null

  const spotlight = targetRect
    ? {
        top: targetRect.top - 6,
        left: targetRect.left - 6,
        width: targetRect.width + 12,
        height: targetRect.height + 12,
      }
    : null

  return createPortal(
    <VStack
      gap={0}
      role="dialog"
      aria-modal="true"
      aria-label={`Guided tour, step ${stepIndex + 1} of ${TOUR_STEPS.length}: ${step.title}`}
      className="fixed inset-0 z-60"
    >
      <motion.button
        type="button"
        aria-label="Skip tour"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.2 }}
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-foreground/40 backdrop-blur-sm"
      />

      {spotlight && (
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
          xstyle={spotlight}
          className="pointer-events-none absolute rounded-lg border border-accent ring-2 ring-accent/20"
          aria-hidden="true"
        />
      )}

      <MotionVStack
        key={stepIndex}
        gap={0}
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0 } : softSpring}
        xstyle={{
          top: cardPos?.top ?? VIEWPORT_MARGIN,
          left: cardPos?.left ?? VIEWPORT_MARGIN,
          width: CARD_WIDTH,
          maxWidth: `calc(100vw - ${VIEWPORT_MARGIN * 2}px)`,
        }}
        className="surface-glass hairline-highlight fixed rounded-lg border border-border p-5 text-foreground"
      >
        <HStack gap={3} hAlign="between" vAlign="center">
          <HStack gap={1.5} aria-hidden="true">
            {TOUR_STEPS.map((_, i) => (
              <VStack
                key={i}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  i === stepIndex ? 'w-5 bg-accent' : 'w-1.5 bg-border-strong'
                }`}
              />
            ))}
          </HStack>
          <Button
            label="Skip tour"
            icon={<X size={14} aria-hidden="true" />}
            variant="ghost"
            size="sm"
            isIconOnly
            onClick={onClose}
          />
        </HStack>

        <Text className="mt-3 font-editorial text-base font-semibold tracking-tight">{step.title}</Text>
        <Text as="p" type="supporting" className="mt-1.5 leading-relaxed">{step.body}</Text>

        <HStack gap={3} padding={3} hAlign="between" className="mt-4 border-t border-border">
          <Text type="supporting" className="font-mono">
            {stepIndex + 1} / {TOUR_STEPS.length}
          </Text>
          <HStack gap={2}>
            <Button label="Skip tour" variant="ghost" size="sm" onClick={onClose} />
            <Button
              label={stepIndex < TOUR_STEPS.length - 1 ? 'Next' : 'Got it'}
              variant="primary"
              size="sm"
              onClick={() => (stepIndex < TOUR_STEPS.length - 1 ? setStepIndex((i) => i + 1) : onClose())}
            />
          </HStack>
        </HStack>
      </MotionVStack>
    </VStack>,
    document.body
  )
}

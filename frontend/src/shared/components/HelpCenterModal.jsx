import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, HelpCircle, BookOpen, Cpu, Sparkles, Keyboard, ChevronRight } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Button } from '@astryxdesign/core/Button'
import { softSpring, useReducedMotionPref } from '../motion'

const MotionVStack = motion.create(VStack)

const HELP_SECTIONS = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    icon: BookOpen,
    content: 'Welcome to NeuroSense AI. The platform combines MRI classifier outputs, speech summaries, and questionnaire-based cognitive and risk scores into a decision-support report that a clinician must confirm. It does not diagnose.',
  },
  {
    id: 'workflow',
    title: 'Diagnostic Analysis Workflow',
    icon: Cpu,
    content: 'Step 1: Select or register patient record.\nStep 2: Upload MRI T1/T2 scan series or cognitive batteries.\nStep 3: Run multimodal fusion pipeline.\nStep 4: Review stage classification and confidence metrics.',
  },
  {
    id: 'explainability',
    title: 'Explainable AI & Biomarkers',
    icon: Sparkles,
    content: 'NeuroSense shows Grad-CAM attention overlays for the MRI classification (which image regions influenced the output, not proof of clinical relevance) alongside pause-category, pitch-variation, and lexical statistics from speech.',
  },
  {
    id: 'shortcuts',
    title: 'Keyboard Shortcuts Guide',
    icon: Keyboard,
    content: 'Ctrl + K : Command Palette & Search\nCtrl + N : Register New Patient\nCtrl + Shift + A : Start Analysis Intake\nEsc : Close Dialogs & Modals\n? : Open Help Center',
  },
]

export default function HelpCenterModal({ isOpen, onClose }) {
  const reduced = useReducedMotionPref()
  const [activeId, setActiveId] = useState('getting-started')

  if (!isOpen) return null

  const activeSection = HELP_SECTIONS.find(s => s.id === activeId)

  return (
    <AnimatePresence>
      <motion.button
        key="help-backdrop"
        type="button"
        aria-label="Close help center dialog"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
        onClick={onClose}
        className="fixed inset-0 z-60 bg-foreground/40 backdrop-blur-sm"
      />

      <HStack
        key="help-panel"
        gap={0}
        hAlign="center"
        vAlign="center"
        className="pointer-events-none fixed inset-0 z-60 p-3 sm:p-4"
      >
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.99 }}
          transition={reduced ? { duration: 0 } : softSpring}
          className="surface-glass hairline-highlight pointer-events-auto flex max-h-full w-full max-w-3xl overflow-hidden rounded-lg border border-border text-foreground"
          role="dialog"
          aria-modal="true"
          aria-label="Help and knowledge center"
        >
          <HStack gap={3} padding={4} hAlign="between" className="flex-shrink-0 border-b border-border bg-surface-secondary/60">
            <HStack gap={3} className="min-w-0">
              <HStack
                gap={0}
                hAlign="center"
                vAlign="center"
                className="h-9 w-9 flex-shrink-0 rounded-lg border border-accent/20 bg-accent-muted text-accent"
              >
                <HelpCircle size={18} aria-hidden="true" />
              </HStack>
              <VStack gap={0} className="min-w-0">
                <Heading level={3} className="font-editorial text-base tracking-tight">
                  Help &amp; Knowledge Center
                </Heading>
                <Text type="supporting" className="truncate">Clinical guidance &amp; system documentation</Text>
              </VStack>
            </HStack>
            <Button
              label="Close help center dialog"
              icon={<X size={18} aria-hidden="true" />}
              variant="ghost"
              size="sm"
              isIconOnly
              onClick={onClose}
            />
          </HStack>

          <HStack gap={0} className="min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
            <VStack
              as="nav"
              gap={1}
              padding={3}
              className="w-full flex-shrink-0 overflow-x-auto border-b border-border bg-surface-secondary/60 sm:w-64 sm:overflow-x-visible sm:border-b-0 sm:border-r"
              aria-label="Help topics"
            >
              {HELP_SECTIONS.map(s => {
                const Icon = s.icon
                const active = activeId === s.id
                return (
                  <HStack
                    as="button"
                    type="button"
                    key={s.id}
                    gap={2}
                    padding={3}
                    hAlign="between"
                    onClick={() => setActiveId(s.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`min-h-11 w-full flex-shrink-0 rounded-lg text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:w-full ${
                      active
                        ? 'border border-accent/20 bg-accent-muted font-semibold text-foreground'
                        : 'border border-transparent text-muted hover:bg-hover hover:text-foreground'
                    }`}
                  >
                    <HStack gap={2} className="min-w-0">
                      <Icon size={16} aria-hidden="true" className="flex-shrink-0 text-accent" />
                      <Text className="truncate">{s.title}</Text>
                    </HStack>
                    <ChevronRight size={14} className="hidden flex-shrink-0 text-muted sm:block" aria-hidden="true" />
                  </HStack>
                )
              })}
            </VStack>

            <VStack gap={4} padding={6} className="min-w-0 flex-1 overflow-y-auto bg-card">
              <Heading level={4} className="font-editorial text-lg">{activeSection?.title}</Heading>
              <Text as="p" className="whitespace-pre-line leading-relaxed text-muted">
                {activeSection?.content}
              </Text>
            </VStack>
          </HStack>

          <HStack gap={3} padding={3} hAlign="between" className="flex-shrink-0 border-t border-border bg-surface-secondary/40">
            <Text type="supporting">Need direct clinical IT support? Contact clinical-help@stjude.org</Text>
            <Button label="Close" variant="primary" size="sm" onClick={onClose} />
          </HStack>
        </MotionVStack>
      </HStack>
    </AnimatePresence>
  )
}

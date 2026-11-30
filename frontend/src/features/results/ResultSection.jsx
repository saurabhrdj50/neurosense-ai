import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { useReducedMotionPref } from '../../shared/motion'

/* Motion is applied to Astryx layout primitives, never to raw wrappers. */
const MotionVStack = motion.create(VStack)

/**
 * Collapsible findings section. `color` is a token-backed text-color class
 * supplied by the caller (for example `text-accent`); no literal colors live
 * in the component.
 */
export function Section({ icon: Icon, title, color, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  const reduced = useReducedMotionPref()
  const toneClass = color || 'text-accent'
  const interactionMotion = reduced ? '' : 'transition-colors duration-200 ease-out'

  return (
    <AstryxCard padding={0} elevation="none" className="overflow-hidden border border-border bg-card">
      <HStack
        as="button"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        gap={3}
        justify="between"
        align="center"
        className={`w-full cursor-pointer border-border bg-transparent px-4 py-3.5 text-left ${interactionMotion} hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent sm:px-6 sm:py-4 ${open ? 'border-b' : ''}`}
      >
        <HStack gap={3} className="min-w-0">
          <VStack
            gap={0}
            hAlign="center"
            vAlign="center"
            className={`h-9 w-9 shrink-0 rounded-lg border border-border bg-surface sm:h-10 sm:w-10 ${toneClass}`}
          >
            <Icon size={18} aria-hidden="true" />
          </VStack>
          <Heading level={4} className="font-editorial text-base text-foreground sm:text-lg">
            {title}
          </Heading>
        </HStack>
        <MotionVStack
          gap={0}
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
          className="shrink-0 text-muted"
        >
          <ChevronDown size={18} aria-hidden="true" />
        </MotionVStack>
      </HStack>
      <AnimatePresence initial={false}>
        {open && (
          <MotionVStack
            gap={0}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <VStack gap={0} padding={4}>
              {children}
            </VStack>
          </MotionVStack>
        )}
      </AnimatePresence>
    </AstryxCard>
  )
}

/** Dense clinical label/value row. `color` is a token-backed text class. */
export function DataRow({ label, value, color }) {
  return (
    <HStack
      gap={2}
      justify="between"
      align="center"
      className="border-b border-border/70 py-2.5 sm:py-3"
    >
      <Text type="supporting" color="secondary" className="font-medium text-muted">
        {label}
      </Text>
      <Text
        as="span"
        display="block"
        type="supporting"
        weight="semibold"
        className={`min-w-0 truncate text-right font-mono tabular-nums ${color || 'text-foreground'}`}
      >
        {value ?? '—'}
      </Text>
    </HStack>
  )
}

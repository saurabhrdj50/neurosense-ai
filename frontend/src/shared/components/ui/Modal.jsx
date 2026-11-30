/**
 * Clinical dialog modal — editorial shell with focus management and calm motion.
 */
import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Heading } from '@astryxdesign/core/Heading'
import { softSpring, useReducedMotionPref } from '../../motion'

const MotionVStack = motion.create(VStack)

function widthClass(maxWidth) {
  if (maxWidth <= 480) return 'max-w-lg'
  if (maxWidth <= 720) return 'max-w-2xl'
  return 'max-w-4xl'
}

/** Closes on Escape or backdrop click. Focus is trapped to modal content. */
export default function Modal({ open, onClose, title, children, maxWidth = 560 }) {
  const panelRef = useRef(null)
  const reduced = useReducedMotionPref()

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!open) return
      if (e.key === 'Escape') onClose?.()
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first) { e.preventDefault(); last?.focus() }
        } else if (document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (open && panelRef.current) {
      const first = panelRef.current.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      const t = setTimeout(() => first?.focus(), 80)
      return () => clearTimeout(t)
    }
    return undefined
  }, [open])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close dialog"
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 z-60 bg-foreground/40 backdrop-blur-sm"
          />

          <HStack
            gap={0}
            hAlign="center"
            vAlign="center"
            className="pointer-events-none fixed inset-0 z-60 p-4"
          >
            <MotionVStack
              ref={panelRef}
              gap={0}
              role="dialog"
              aria-modal="true"
              aria-labelledby={title ? 'modal-title' : undefined}
              initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.99 }}
              transition={reduced ? { duration: 0 } : softSpring}
              className={`surface-glass hairline-highlight pointer-events-auto flex max-h-full w-full overflow-hidden rounded-lg border border-border ${widthClass(maxWidth)}`}
            >
              <HStack
                as="header"
                hAlign="between"
                vAlign="center"
                padding={4}
                className="flex-shrink-0 border-b border-border bg-surface-secondary/60"
              >
                {title && (
                  <Heading id="modal-title" level={3} className="font-editorial text-lg tracking-tight text-foreground">
                    {title}
                  </Heading>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className={`flex h-9 w-9 min-h-9 min-w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent ${title ? '' : 'ml-auto'}`}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </HStack>
              <VStack gap={0} padding={5} className="overflow-y-auto">
                {children}
              </VStack>
            </MotionVStack>
          </HStack>
        </>
      )}
    </AnimatePresence>,
    document.body
  )
}

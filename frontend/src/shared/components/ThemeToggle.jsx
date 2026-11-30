/**
 * @fileoverview Editorial light/dark theme toggle — sun/moon icon crossfade
 * driven by framer-motion, honoring the reduced-motion preference.
 */
import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'
import { useTheme } from '../../providers/ThemeProvider'
import { useReducedMotionPref } from '../../shared/motion'

const MotionIcon = motion.create(HStack)

/**
 * Pill toggle that crossfades between the sun (current: dark, click for
 * light) and moon (current: light, click for dark) icons.
 *
 * @param {object}   props
 * @param {string}   [props.className]  Extra classes for the button.
 * @param {boolean}  [props.compact]    Icon-only variant (no label).
 */
export function ThemeToggle({ className = '', compact = false }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'
  const reducedMotion = useReducedMotionPref()

  const Icon = isDark ? Sun : Moon
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      className={`inline-flex items-center justify-center gap-2 rounded-xl text-foreground-muted hover:text-foreground transition-colors border border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        compact ? 'p-2' : 'px-3 min-h-10'
      } ${className}`}
    >
      <HStack as="span" gap={0} hAlign="center" vAlign="center" className="relative h-4 w-4" aria-hidden="true">
        <AnimatePresence mode="wait" initial={false}>
          <MotionIcon
            as="span"
            key={isDark ? 'sun' : 'moon'}
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, rotate: -90, scale: 0.6 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, rotate: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, rotate: 90, scale: 0.6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="absolute"
            gap={0}
            hAlign="center"
            vAlign="center"
          >
            <Icon size={16} className="text-accent" />
          </MotionIcon>
        </AnimatePresence>
      </HStack>
      {!compact && (
        <Text as="span" color="inherit" weight="bold" className="whitespace-nowrap">
          {isDark ? 'Light' : 'Dark'}
        </Text>
      )}
    </button>
  )
}

export default ThemeToggle

/**
 * @fileoverview Editorial clinical tab strip.
 * Supports underline-style and segment-style layouts with a quiet animated
 * active-state indicator that slides between tabs (framer-motion layoutId).
 * Keyboard navigable with left/right arrows, Home, End.
 */
import React, { useRef, useId } from 'react'
import { motion } from 'framer-motion'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'
import { useReducedMotionPref } from '../../motion'

const MotionIndicator = motion.create(HStack)

/**
 * Enterprise tab navigation component.
 *
 * @param {Array<{id: string, label: string, icon?: React.ElementType, disabled?: boolean}>} props.tabs
 * @param {string}   props.activeTab        Currently selected tab ID.
 * @param {function} props.onChange          Called with new tab ID.
 * @param {'underline'|'segment'} [props.variant='underline']
 * @param {string}   [props.className]       Extra wrapper classes.
 */
export default function Tabs({ tabs, activeTab, onChange, variant = 'underline', className = '' }) {
  const containerRef = useRef(null)
  const layoutId = useId()
  const reduced = useReducedMotionPref()

  // Reduced motion lands on the final indicator position immediately.
  const indicatorTransition = reduced ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }

  const handleKeyDown = (e) => {
    const items = Array.from(containerRef.current?.querySelectorAll('[role="tab"]:not([disabled])') ?? [])
    const cur = items.indexOf(e.currentTarget)
    if (e.key === 'ArrowRight') items[(cur + 1) % items.length]?.focus()
    if (e.key === 'ArrowLeft')  items[(cur - 1 + items.length) % items.length]?.focus()
    if (e.key === 'Home') items[0]?.focus()
    if (e.key === 'End')  items[items.length - 1]?.focus()
  }

  if (variant === 'segment') {
    return (
      <HStack
        ref={containerRef}
        role="tablist"
        gap={0.5}
        padding={1}
        vAlign="center"
        className={`inline-flex rounded-xl border border-border bg-surface-secondary ${className}`}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              disabled={tab.disabled}
              onClick={() => !tab.disabled && onChange(tab.id)}
              onKeyDown={e => handleKeyDown(e)}
              className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background ${
                active ? 'text-foreground' : 'text-muted hover:text-foreground'
              } ${tab.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              {active && (
                <MotionIndicator
                  as="span"
                  layoutId={`${layoutId}-segment`}
                  transition={indicatorTransition}
                  className="absolute inset-0 rounded-lg border border-border bg-card shadow-xs"
                  aria-hidden="true"
                  gap={0}
                />
              )}
              <HStack as="span" gap={1.5} vAlign="center" className="relative z-1">
                {Icon && <Icon size={13} className="shrink-0" aria-hidden="true" />}
                <Text as="span" color="inherit" className="text-xs font-semibold">{tab.label}</Text>
              </HStack>
            </button>
          )
        })}
      </HStack>
    )
  }

  // Underline variant (default)
  return (
    <HStack
      ref={containerRef}
      role="tablist"
      gap={0}
      vAlign="center"
      className={`overflow-x-auto border-b border-border ${className}`}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const active = activeTab === tab.id
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onChange(tab.id)}
            onKeyDown={e => handleKeyDown(e)}
            className={`relative flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background ${
              active
                ? 'text-accent'
                : `text-muted hover:text-foreground ${tab.disabled ? '' : 'hover:bg-surface-hover'}`
            } ${tab.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {Icon && <Icon size={13} className="shrink-0" aria-hidden="true" />}
            <Text as="span" color="inherit" className="text-xs font-semibold">{tab.label}</Text>
            {active && (
              <MotionIndicator
                as="span"
                layoutId={`${layoutId}-underline`}
                transition={indicatorTransition}
                className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-accent"
                aria-hidden="true"
                gap={0}
              />
            )}
          </button>
        )
      })}
    </HStack>
  )
}

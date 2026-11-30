/**
 * @fileoverview Restrained clinical panel container.
 * Keeps the legacy variant API while using theme tokens instead of glass/glow effects.
 */
import React from 'react'
import { VStack } from '@astryxdesign/core/VStack'

const VARIANTS = {
  primary:     'border-l-4 border-l-primary border-y border-r border-border bg-card shadow-2xs',
  secondary:   'border border-border bg-card shadow-2xs',
  supporting:  'border border-border-subtle bg-surface-secondary/50 shadow-none',
  default:     'border border-border bg-card shadow-2xs',
  elevated:    'border border-border-strong bg-card shadow-xs',
  interactive: 'cursor-pointer border border-border bg-card shadow-2xs hover:border-accent/40 hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent',
  glass:       'border border-border bg-card shadow-2xs',
  subtle:      'border border-border-subtle bg-surface-secondary/50 shadow-none',
  highlighted: 'border border-accent/30 bg-surface-secondary shadow-2xs',
}

/** Clinical panel with optional click/keyboard behavior. */
export default function GlassCard({
  variant = 'default',
  className = '',
  style,
  hover = false,
  glow = false,
  onClick,
  onKeyDown,
  children,
  ...props
}) {
  const selectedVariant = VARIANTS[variant] || VARIANTS.default
  const accentClass = glow ? 'ring-1 ring-accent/20' : ''
  const hoverClass = hover && ['default', 'secondary', 'primary'].includes(variant)
    ? 'hover:border-accent/30 hover:bg-hover/80'
    : ''
  const cursorClass = onClick && variant !== 'interactive'
    ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-accent'
    : ''

  const handleKeyDown = (e) => {
    if (onKeyDown) {
      onKeyDown(e)
    } else if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onClick(e)
    }
  }

  const isInteractive = onClick || variant === 'interactive' || onKeyDown

  return (
    <VStack
      as="div"
      gap={0}
      onClick={onClick}
      onKeyDown={isInteractive ? handleKeyDown : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      role={onClick || variant === 'interactive' ? 'button' : undefined}
      style={style}
      className={`rounded-lg transition-colors duration-150 ${selectedVariant} ${accentClass} ${hoverClass} ${cursorClass} ${className}`}
      {...props}
    >
      {children}
    </VStack>
  )
}

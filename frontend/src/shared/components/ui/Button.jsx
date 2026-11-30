/**
 * @fileoverview Reusable editorial clinical button primitive.
 * Uses semantic theme tokens for consistent styling and accessibility across light/dark modes.
 */
import React from 'react'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'

const BASE = 'relative inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:opacity-50 disabled:cursor-not-allowed select-none active:scale-95 whitespace-nowrap shrink-0 will-change-transform'

const VARIANTS = {
  primary:   'bg-primary hover:bg-primary/90 text-primary-foreground border border-primary/80 shadow-xs hover:shadow-md font-bold',
  teal:      'bg-accent hover:bg-accent/90 text-inverse border border-accent/80 shadow-xs hover:shadow-md font-bold',
  secondary: 'bg-card hover:bg-surface-hover text-foreground border border-border shadow-2xs hover:border-border-strong font-semibold',
  outline:   'bg-transparent hover:bg-surface-hover text-foreground border border-border hover:border-border-strong font-semibold',
  ghost:     'bg-transparent hover:bg-surface-hover text-foreground-muted hover:text-foreground border border-transparent font-medium',
  danger:    'bg-danger hover:bg-danger/90 text-inverse border border-danger/80 shadow-xs hover:shadow-md font-bold',
  success:   'bg-success hover:bg-success/90 text-inverse border border-success/80 shadow-xs hover:shadow-md font-bold',
}

const SIZES = {
  sm: { padding: 'px-4 py-2',     text: 'text-sm font-semibold min-h-10', icon: 16 },
  md: { padding: 'px-5 py-2.5',   text: 'text-sm sm:text-base font-bold min-h-11', icon: 18 },
  lg: { padding: 'px-6 py-3.5',   text: 'text-base sm:text-lg font-bold min-h-12', icon: 22 },
}

/**
 * Enterprise Clinical Button.
 *
 * @param {'primary'|'secondary'|'outline'|'ghost'|'danger'|'success'} [variant='primary']
 * @param {'sm'|'md'|'lg'} [size='md']
 * @param {React.ElementType} [icon] Lucide icon component.
 * @param {boolean} [loading] Shows a spinner.
 * @param {boolean} [disabled]
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  icon: Icon,
  type = 'button',
  disabled,
  ...props
}) {
  const sz = SIZES[size] ?? SIZES.md
  const vr = VARIANTS[variant] ?? VARIANTS.primary

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`${BASE} ${vr} ${sz.padding} ${sz.text} ${className}`}
      {...props}
    >
      {loading ? (
        <>
          <HStack
            as="span"
            gap={0}
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current/30 border-t-current"
          />
          <Text as="span" color="inherit" className="font-semibold">Processing…</Text>
        </>
      ) : (
        <>
          {Icon && <Icon size={sz.icon} className="shrink-0" aria-hidden="true" />}
          {children && <Text as="span" color="inherit">{children}</Text>}
        </>
      )}
    </button>
  )
}

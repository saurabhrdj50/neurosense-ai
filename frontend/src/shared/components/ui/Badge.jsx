/**
 * @fileoverview Canonical clinical risk and status badge.
 * Variants map directly to semantic clinical and operational states.
 */
import React from 'react'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'

const VARIANT_MAP = {
  success:  'success',
  warning:  'warning',
  danger:   'error',
  info:     'info',
  neutral:  'neutral',
  purple:   'purple',

  /* Clinical Stage & Risk Mapping Aliases */
  low:      'success',
  moderate: 'warning',
  high:     'error',
  critical: 'error',
}

/** Clinical status badge with semantic color variants. */
export default function Badge({ variant = 'neutral', icon: Icon, className = '', children }) {
  return (
    <AstryxBadge
      variant={VARIANT_MAP[variant] ?? 'neutral'}
      className={className}
      label={
        <HStack gap={1.5} className="items-center whitespace-nowrap leading-tight">
          {Icon && <Icon size={14} className="flex-shrink-0 opacity-90" aria-hidden="true" />}
          <Text className="text-sm font-semibold tracking-tight">{children}</Text>
        </HStack>
      }
    />
  )
}

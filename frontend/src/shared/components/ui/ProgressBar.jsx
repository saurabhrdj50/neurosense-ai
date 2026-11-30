/**
 * @fileoverview Restrained clinical progress bar — no glow or shine.
 */
import React from 'react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'

/** Progress bar with semantic fill and optional label. */
export default function ProgressBar({
  value = 0,
  color,
  colorClass,
  label,
  showPercent = true,
  height = 6,
}) {
  const v = Math.min(100, Math.max(0, value))

  const fillClass = colorClass || (color ? '' : 'bg-primary')
  const fillStyle = color ? { backgroundColor: color } : {}

  return (
    <VStack gap={1.5}>
      {(label || showPercent) && (
        <HStack gap={3} hAlign="between" className="mb-1.5">
          {label && <Text className="text-xs font-medium text-muted">{label}</Text>}
          {showPercent && (
            <Text className="text-xs font-semibold tabular-nums text-foreground">
              {v.toFixed(1)}%
            </Text>
          )}
        </HStack>
      )}

      <VStack
        gap={0}
        xstyle={{ height }}
        role="progressbar"
        aria-valuenow={Math.round(v)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || `${Math.round(v)}%`}
        className="overflow-hidden rounded-full border border-border bg-surface-secondary"
      >
        <VStack
          gap={0}
          xstyle={{ width: `${v}%`, ...fillStyle }}
          className={`h-full rounded-full transition-all duration-500 ${fillClass}`}
        />
      </VStack>
    </VStack>
  )
}

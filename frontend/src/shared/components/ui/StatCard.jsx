/**
 * @fileoverview Editorial KPI stat card.
 * Uses semantic theme tokens for light and dark mode consistency.
 */
import React from 'react'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'

const ICON_VARIANT_CLASSES = {
  blue:    'border-accent/20 bg-accent-muted text-accent',
  emerald: 'border-success/20 bg-success/10 text-success',
  amber:   'border-warning/20 bg-warning/10 text-warning',
  red:     'border-danger/20 bg-danger/10 text-danger',
  violet:  'border-border bg-surface-secondary text-muted',
  slate:   'border-border bg-surface-secondary text-muted',
  cyan:    'border-info/20 bg-info/10 text-info',
}

const TREND_CONFIG = {
  up:     { icon: TrendingUp,   cls: 'border-success/20 bg-success/10 text-success' },
  down:   { icon: TrendingDown, cls: 'border-danger/20 bg-danger/10 text-danger' },
  stable: { icon: Minus,        cls: 'border-border bg-surface-secondary text-muted' },
}

/** Editorial KPI stat card. */
export default function StatCard({
  icon: Icon,
  iconVariant = 'slate',
  label,
  value,
  subtext,
  trend,
  trendLabel,
  className = '',
}) {
  const iconCls = ICON_VARIANT_CLASSES[iconVariant] ?? ICON_VARIANT_CLASSES.slate
  const td = trend ? TREND_CONFIG[trend] : null

  return (
    <HStack
      gap={4}
      padding={5}
      hAlign="between"
      className={`surface-luminous tactile-lift rounded-lg border border-border bg-card hover:border-accent/30 ${className}`}
    >
      <HStack gap={3} className="min-w-0 items-start">
        {Icon && (
          <HStack
            gap={0}
            hAlign="center"
            vAlign="center"
            className={`h-11 w-11 flex-shrink-0 rounded-lg border ${iconCls}`}
          >
            <Icon size={20} aria-hidden="true" />
          </HStack>
        )}
        <VStack gap={0.5} className="min-w-0">
          <Text className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</Text>
          <Heading level={3} className="font-editorial text-3xl font-medium tabular-nums tracking-tight">
            {value}
          </Heading>
          {subtext && <Text type="supporting">{subtext}</Text>}
        </VStack>
      </HStack>

      {td && trendLabel && (
        <HStack
          gap={1.5}
          padding={2}
          className={`flex-shrink-0 rounded-full border text-sm font-semibold ${td.cls}`}
        >
          <td.icon size={15} aria-hidden="true" />
          {trendLabel}
        </HStack>
      )}
    </HStack>
  )
}

import React from 'react'
import { Section, DataRow } from '../ResultSection'
import { HeartPulse } from 'lucide-react'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { ProgressBar as AstryxProgressBar } from '@astryxdesign/core/ProgressBar'

export function RiskResults({ risk }) {
  if (!risk || Object.keys(risk).length === 0) return null
  const factorsAssessed = risk.factors_assessed ?? risk.contributing_factors?.length ?? 0
  const hasScore = factorsAssessed > 0 && risk.overall_risk_score != null
  const riskScore = hasScore ? Number(risk.overall_risk_score) : null
  const scoreColor = riskScore == null
    ? 'text-muted'
    : riskScore < 30
      ? 'text-risk-low'
      : riskScore < 65
        ? 'text-risk-moderate'
        : 'text-risk-high'
  const scoreVariant = riskScore == null
    ? 'neutral'
    : riskScore < 30
      ? 'success'
      : riskScore < 65
        ? 'warning'
        : 'error'

  const categoryLabel = hasScore ? (risk.risk_category || risk.risk_label || 'Not available') : 'Not assessed'
  const categoryColor = categoryLabel.toLowerCase().includes('low') || categoryLabel.toLowerCase().includes('normal')
    ? 'text-risk-low'
    : categoryLabel.toLowerCase().includes('high')
      ? 'text-risk-high'
      : 'text-risk-moderate'

  return (
    <Section icon={HeartPulse} title="Risk Factor Profile" color="text-danger" defaultOpen={true}>
      <VStack gap={4}>
        <VStack gap={3} padding={4} className="rounded-xl border border-border bg-surface">
          <HStack gap={3} justify="between" wrap="wrap">
            <Text type="body" weight="semibold" className="text-foreground">Rule-based factor score</Text>
            <Text as="span" className={`font-mono text-base font-bold ${scoreColor}`}>
              {riskScore == null ? 'Not assessed' : `${riskScore}/100`}
            </Text>
          </HStack>
          <AstryxProgressBar
            label="Rule-based factor score"
            value={riskScore ?? 0}
            isLabelHidden
            variant={scoreVariant}
          />
        </VStack>

        <Grid columns={{ minWidth: 180, max: 2 }} gap={3}>
          <DataRow label="Risk category" value={categoryLabel} color={categoryColor} />
        </Grid>

        {risk.contributing_factors?.length > 0 && (
          <VStack gap={2}>
            <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
              Contributing factors
            </Text>
            <HStack gap={2} wrap="wrap">
              {risk.contributing_factors.map(f => (
                <VStack
                  key={f}
                  gap={0}
                  paddingInline={3}
                  paddingBlock={1.5}
                  className="rounded-lg border border-risk-high-border bg-risk-high-bg"
                >
                  <Text type="supporting" className="font-semibold text-risk-high">{f}</Text>
                </VStack>
              ))}
            </HStack>
          </VStack>
        )}
      </VStack>
    </Section>
  )
}

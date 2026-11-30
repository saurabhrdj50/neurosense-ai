import React from 'react'
import { Section, DataRow } from '../ResultSection'
import { Activity, Brain } from 'lucide-react'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { ProgressBar as AstryxProgressBar } from '@astryxdesign/core/ProgressBar'

/* The known screening domains remain listed so the assessed/total count keeps
   its original denominator. Bars use one restrained accent: the numeric value
   is always visible, so meaning is never carried by color alone. */
const KNOWN_DOMAINS = [
  'orientation',
  'immediate_memory',
  'delayed_memory',
  'working_memory',
  'attention',
  'verbal_fluency',
  'language',
  'executive_function',
  'reasoning',
  'problem_solving',
  'episodic_memory',
]

export function CognitiveResults({ cognitive }) {
  if (!cognitive || Object.keys(cognitive).length === 0) return null

  const profile = cognitive.profile || cognitive.domains || {}
  const domainEntries = Array.isArray(profile)
    ? profile
    : Object.entries(profile).map(([key, val]) => {
        const info = typeof val === 'number' ? { score: val, max: 100 } : val
        return {
          key,
          label: info.label || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          pct: Math.round(info.pct ?? ((info.max || 100) > 0 ? (info.score / (info.max || 100)) * 100 : 0)),
        }
      })

  const domainsAssessed = domainEntries.filter(d => d.pct !== undefined).length
  const bandClass = cognitive.impairment_level === 'Normal'
    ? 'text-risk-low'
    : cognitive.impairment_level === 'Moderate'
      ? 'text-risk-moderate'
      : 'text-risk-high'

  return (
    <Section icon={Brain} title="Cognitive Screening Profile" color="text-accent" defaultOpen={false}>
      <Grid columns={{ minWidth: 160, max: 2 }} gap={4}>
        <DataRow label="Composite Score" value={cognitive.composite_score} />
        <DataRow label="Rule-based screening band" value={cognitive.impairment_level} color={bandClass} />
        {cognitive.total_questions ? (
          <DataRow label="Questions Completed" value={`${cognitive.questions_completed || 0} / ${cognitive.total_questions}`} />
        ) : (
          <DataRow label="Memory Recall" value={cognitive.memory_recall} />
        )}
      </Grid>

      {domainEntries.length > 0 && (
        <VStack gap={2}>
          <HStack
            gap={2}
            justify="between"
            wrap="wrap"
            className="border-b border-border pb-1.5"
          >
            <HStack gap={1.5}>
              <Activity size={14} aria-hidden="true" className="text-accent" />
              <Text type="label" weight="semibold" className="uppercase tracking-wider text-foreground">
                Domain Profile
              </Text>
            </HStack>
            {cognitive.total_questions && (
              <Text type="supporting" className="text-muted">
                {domainsAssessed} / {KNOWN_DOMAINS.length} domains
              </Text>
            )}
          </HStack>
          {domainEntries.map(d => (
            <AstryxProgressBar
              key={d.key}
              label={d.label}
              value={Math.max(0, Math.min(100, d.pct))}
              hasValueLabel
              variant="accent"
            />
          ))}
        </VStack>
      )}
    </Section>
  )
}

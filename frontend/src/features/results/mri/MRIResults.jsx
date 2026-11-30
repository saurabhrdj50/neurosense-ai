import React, { useState, Suspense, lazy } from 'react'
import { Section, DataRow } from '../ResultSection'
import { Brain, Layers, Sparkles } from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts'
import { useReducedMotionPref } from '../../../shared/motion'

const NiiVueViewer = lazy(() =>
  import('./NiiVueViewer').then((m) => ({ default: m.NiiVueViewer }))
)

/* Class probabilities are encoded by clinical severity rather than a rainbow
   palette; every bar keeps its category label on the Y axis. */
const probabilityFill = (name = '') => {
  const label = name.toLowerCase()
  if (label.includes('non')) return 'rgb(var(--risk-low-text))'
  if (label.includes('very mild')) return 'rgb(var(--risk-moderate-text))'
  if (label.includes('demented')) return 'rgb(var(--risk-high-text))'
  return 'rgb(var(--accent))'
}

export function MRIResults({ mri }) {
  const [viewMode, setViewMode] = useState('summary') // 'summary' | 'interactive'
  const reduced = useReducedMotionPref()
  const interactionMotion = reduced ? '' : 'transition-colors duration-200 ease-out'
  const overlayMotion = reduced ? '' : 'transition-opacity duration-200 ease-out'
  if (!mri || Object.keys(mri).length === 0) return null

  const gradcamImage = mri.gradcam_image || mri.gradcam_image_base64

  return (
    <Section icon={Brain} title="MRI Classification" color="text-accent">
      <VStack gap={5}>
        {/* View Switcher Bar */}
        <HStack
          gap={2}
          justify="between"
          wrap="wrap"
          className="border-b border-border pb-3"
        >
          <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
            Diagnostic Presentation
          </Text>
          <HStack
            gap={1}
            padding={0.5}
            role="group"
            aria-label="MRI View Modes"
            className="rounded-lg border border-border bg-surface"
          >
            <AstryxButton
              label="Summary & Metrics"
              size="sm"
              variant={viewMode === 'summary' ? 'primary' : 'ghost'}
              icon={<Layers size={13} aria-hidden="true" />}
              aria-pressed={viewMode === 'summary'}
              onClick={() => setViewMode('summary')}
            />
            <AstryxButton
              label="Interactive 3D / NiiVue Viewer"
              size="sm"
              variant={viewMode === 'interactive' ? 'primary' : 'ghost'}
              icon={<Sparkles size={13} aria-hidden="true" />}
              aria-pressed={viewMode === 'interactive'}
              onClick={() => setViewMode('interactive')}
            />
          </HStack>
        </HStack>

        {viewMode === 'interactive' ? (
          <Suspense
            fallback={
              <VStack
                gap={0}
                minHeight={360}
                hAlign="center"
                vAlign="center"
                role="status"
                className="rounded-xl border border-border bg-surface text-xs text-muted"
              >
                <Text type="supporting">Loading 3D NiiVue MRI Viewer...</Text>
              </VStack>
            }
          >
            <NiiVueViewer mri={mri} />
          </Suspense>
        ) : (
          <Grid columns={{ minWidth: 320, max: 2 }} gap={6}>
            <VStack gap={4}>
              <DataRow label="Detected Stage" value={mri.stage} color="text-accent" />
              <DataRow label="Confidence" value={`${(Number(mri.confidence) || 0).toFixed(1)}%`} />
              <DataRow label="Model" value={mri.model || 'Unavailable'} />
              {mri.decision_summary && (
                <VStack
                  gap={0}
                  padding={3}
                  className="rounded-lg border border-border bg-surface"
                >
                  <Text type="supporting" className="leading-relaxed text-foreground">
                    {mri.decision_summary}
                  </Text>
                </VStack>
              )}
              <VStack gap={2}>
                <HStack gap={2} justify="between" wrap="wrap">
                  <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
                    Grad-CAM Classification Visualization
                  </Text>
                  <AstryxButton
                    label="Launch 3D Explorer →"
                    size="sm"
                    variant="ghost"
                    className="text-accent"
                    onClick={() => setViewMode('interactive')}
                  />
                </HStack>
                {gradcamImage ? (
                  <VStack gap={2}>
                    <button
                      type="button"
                      title="Click to open interactive 3D explorer"
                      aria-label="Open interactive 3D explorer"
                      onClick={() => setViewMode('interactive')}
                      className={`group relative block w-full cursor-pointer overflow-hidden rounded-xl border border-border bg-surface text-left ${interactionMotion} hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-accent`}
                    >
                      <img
                        src={`data:image/png;base64,${gradcamImage}`}
                        alt="Grad-CAM overlay for the MRI classification"
                        className="h-48 w-full object-contain"
                      />
                      <VStack
                        as="span"
                        gap={0}
                        hAlign="center"
                        vAlign="center"
                        className={`absolute inset-0 bg-card/90 opacity-0 ${overlayMotion} group-hover:opacity-100`}
                      >
                        <Text as="span" className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground">
                          Open Interactive Viewer
                        </Text>
                      </VStack>
                    </button>
                    <Text type="supporting" className="leading-relaxed text-muted">
                      {mri.heatmap_explanation || 'Grad-CAM shows image regions that influenced this classification output.'}
                    </Text>
                  </VStack>
                ) : (
                  <HStack
                    gap={2}
                    role="status"
                    padding={4}
                    className="rounded-xl border border-border bg-surface text-xs text-muted"
                  >
                    <Brain size={16} aria-hidden="true" className="shrink-0 text-accent" />
                    <Text type="supporting">Grad-CAM image unavailable for this result.</Text>
                  </HStack>
                )}
              </VStack>
            </VStack>
            {mri.probabilities && (
              <VStack gap={3}>
                <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
                  Class Probabilities
                </Text>
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart
                    data={Object.entries(mri.probabilities).map(([k, v]) => ({ name: k.replace(' Demented','').replace('Non','None'), val: parseFloat(Number(v).toFixed(1)) }))}
                    layout="vertical"
                    margin={{ left: 0, right: 10, top: 0, bottom: 0 }}
                  >
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fill: 'rgb(var(--foreground-subtle))', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      width={65}
                    />
                    <Tooltip
                      formatter={v => [`${v}%`]}
                      contentStyle={{
                        background: 'rgb(var(--surface-card))',
                        border: '1px solid rgb(var(--border))',
                        borderRadius: 10,
                        color: 'rgb(var(--foreground))',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="val" radius={[0, 6, 6, 0]}>
                      {Object.keys(mri.probabilities).map((k) => (
                        <Cell key={k} fill={probabilityFill(k)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </VStack>
            )}
          </Grid>
        )}
      </VStack>
    </Section>
  )
}

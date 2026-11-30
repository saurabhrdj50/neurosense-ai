import React from 'react'
import { Section, DataRow } from '../ResultSection'
import { Activity } from 'lucide-react'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { ProgressBar as AstryxProgressBar } from '@astryxdesign/core/ProgressBar'

/* Token tags produced by the backend linguistic analysis
   (app/ml/speech/transcriber.py → annotated_tokens). The restrained styles
   below remain paired with the full text labels in the legend and tooltips. */
const TOKEN_STYLES = {
  filler: 'bg-warning/10 text-warning underline decoration-warning/60 decoration-wavy underline-offset-2',
  pronoun: 'bg-accent/10 text-accent underline decoration-accent/50 underline-offset-2',
  pause: 'bg-surface text-foreground font-mono',
}

const TOKEN_LABELS = {
  filler: 'Filler words — hesitation markers ("um", "like")',
  pronoun: 'Pronoun overuse — vague references instead of naming things',
  pause: 'Pauses and trailing-off speech',
}

function AnnotatedTranscript({ transcription }) {
  const tokens = transcription?.linguistic_biomarkers?.annotated_tokens
  if (!Array.isArray(tokens) || tokens.length === 0) return null

  const presentTags = Object.keys(TOKEN_LABELS).filter(
    (tag) => tokens.some((t) => t.tag === tag),
  )
  const shown = tokens.slice(0, 400)

  return (
    <VStack gap={2} padding={3} className="rounded-xl border border-border bg-card">
      <HStack gap={2} justify="between" wrap="wrap">
        <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
          Annotated transcript
        </Text>
        <HStack gap={2} wrap="wrap">
          {presentTags.map((tag) => (
            <Text
              key={tag}
              as="span"
              className={`rounded-md border border-border px-2 py-0.5 text-xs font-semibold ${TOKEN_STYLES[tag]}`}
            >
              {TOKEN_LABELS[tag].split(' — ')[0]}
            </Text>
          ))}
        </HStack>
      </HStack>

      <Text type="body" className="select-text leading-loose text-foreground">
        {shown.map((t, i) => {
          const cls = TOKEN_STYLES[t.tag]
          return cls ? (
            <abbr key={i} title={TOKEN_LABELS[t.tag]} className={`rounded px-0.5 ${cls}`}>
              <Text as="span">{t.word}{' '}</Text>
            </abbr>
          ) : (
            <Text as="span" key={i}>{t.word}{' '}</Text>
          )
        })}
        {tokens.length > shown.length && (
          <Text as="span" className="text-xs text-muted"> … ({tokens.length - shown.length} more words)</Text>
        )}
      </Text>

      {presentTags.length > 0 && (
        <Text type="supporting" className="leading-relaxed text-muted">
          {presentTags.map((tag) => TOKEN_LABELS[tag].split(' — ')[1]).join(' · ')}.
          These language patterns are observed heuristics, not diagnoses.
        </Text>
      )}
    </VStack>
  )
}

function MetricTile({ label, hint, status, statusTone, children }) {
  return (
    <VStack gap={1} padding={2} className="rounded-lg border border-border bg-surface">
      <Text type="label" weight="semibold" className="uppercase tracking-wide text-subtle">
        {label}
      </Text>
      <HStack gap={2} justify="between" align="center">
        {children}
        {status && (
          <Text as="span" className={`rounded px-1.5 py-0.5 text-xs font-semibold ${statusTone}`}>
            {status}
          </Text>
        )}
      </HStack>
      <Text type="supporting" className="text-subtle">
        {hint}
      </Text>
    </VStack>
  )
}

function AcousticBiomarkersPanel({ sentiment, transcription }) {
  const acoustic = transcription?.acoustic_features || {}
  const jitter = sentiment.jitter_percent ?? acoustic.jitter_percent
  const shimmer = sentiment.shimmer_percent ?? acoustic.shimmer_percent
  const hnr = sentiment.hnr_db ?? acoustic.hnr_db
  const f0Mean = acoustic.f0_mean_hz
  const f0Std = acoustic.f0_std_hz
  const f1 = sentiment.formant_f1_hz ?? acoustic.formant_f1_hz
  const f2 = sentiment.formant_f2_hz ?? acoustic.formant_f2_hz
  const pauseRatio = acoustic.pause_ratio
  const pauseCount = acoustic.pause_count
  const articulationRate = acoustic.articulation_rate_syl_per_sec
  const riskScore = sentiment.vocal_risk_score ?? acoustic.vocal_risk_score
  const impression = sentiment.vocal_impression ?? acoustic.clinical_impression

  const hasAcoustics = jitter != null || shimmer != null || hnr != null || riskScore != null
  if (!hasAcoustics) return null

  // Risk styling keeps its original thresholds; only the palette is tokenized.
  const riskPct = riskScore != null ? Math.round(Number(riskScore) * 100) : null
  const riskColor = riskPct == null || riskPct < 30 ? 'text-risk-low' : riskPct < 60 ? 'text-risk-moderate' : 'text-risk-high'
  const riskVariant = riskPct == null || riskPct < 30 ? 'success' : riskPct < 60 ? 'warning' : 'error'
  const lowStatus = 'bg-risk-low-bg text-risk-low'
  const moderateStatus = 'bg-risk-moderate-bg text-risk-moderate'
  const highStatus = 'bg-risk-high-bg text-risk-high'

  return (
    <VStack gap={3} padding={4} className="rounded-xl border border-border bg-card">
      <HStack gap={2} justify="between" wrap="wrap">
        <HStack gap={2}>
          <VStack gap={0} className="h-2 w-2 shrink-0 rounded-full bg-accent" />
          <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
            Acoustic Biomarkers (Vocal DSP & Micro-Perturbation)
          </Text>
        </HStack>
        {riskPct != null && (
          <HStack gap={2}>
            <Text type="supporting" className="text-muted">Vocal Risk Index:</Text>
            <Text as="span" className={`font-mono text-xs font-bold ${riskColor}`}>{riskPct}%</Text>
          </HStack>
        )}
      </HStack>

      {riskPct != null && (
        <AstryxProgressBar
          label="Vocal Risk Index"
          value={riskPct}
          isLabelHidden
          variant={riskVariant}
        />
      )}

      <Grid columns={{ minWidth: 180, max: 3 }} gap={2}>
        {jitter != null && (
          <MetricTile
            label="Jitter (Local %)"
            hint="Pitch micro-perturbation"
            status={Number(jitter) <= 1.04 ? 'Norm <1.04%' : 'Elevated'}
            statusTone={Number(jitter) <= 1.04 ? lowStatus : highStatus}
          >
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {Number(jitter).toFixed(2)}%
            </Text>
          </MetricTile>
        )}

        {shimmer != null && (
          <MetricTile
            label="Shimmer (Local %)"
            hint="Amplitude instability"
            status={Number(shimmer) <= 3.81 ? 'Norm <3.81%' : 'Elevated'}
            statusTone={Number(shimmer) <= 3.81 ? lowStatus : highStatus}
          >
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {Number(shimmer).toFixed(2)}%
            </Text>
          </MetricTile>
        )}

        {hnr != null && (
          <MetricTile
            label="HNR (Harmonics/Noise)"
            hint="Vocal tract periodicity"
            status={Number(hnr) >= 20 ? 'Norm >20dB' : 'Breathiness'}
            statusTone={Number(hnr) >= 20 ? lowStatus : Number(hnr) >= 15 ? moderateStatus : highStatus}
          >
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {Number(hnr).toFixed(1)} dB
            </Text>
          </MetricTile>
        )}

        {f0Mean != null && (
          <MetricTile label="Pitch F0 (Mean ± Std)" hint="Fundamental frequency">
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {Math.round(Number(f0Mean))} Hz
              {f0Std != null && (
                <Text as="span" className="text-xs font-normal text-muted"> ± {Math.round(Number(f0Std))} Hz</Text>
              )}
            </Text>
          </MetricTile>
        )}

        {(f1 != null || f2 != null) && (
          <MetricTile label="Formants (F1 / F2)" hint="Vocal tract resonances">
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {f1 != null ? Math.round(Number(f1)) : '—'} / {f2 != null ? Math.round(Number(f2)) : '—'} Hz
            </Text>
          </MetricTile>
        )}

        {(pauseRatio != null || articulationRate != null || pauseCount != null) && (
          <MetricTile
            label="Speech Rhythm & Pauses"
            hint={pauseCount != null ? `${pauseCount} hesitation pauses detected` : 'Temporal rhythm analysis'}
          >
            <Text as="span" className="text-sm font-bold tabular-nums text-foreground">
              {pauseRatio != null ? `${Math.round(Number(pauseRatio) * 100)}% silence` : ''}
              {articulationRate != null ? ` · ${Number(articulationRate).toFixed(1)} syl/s` : ''}
            </Text>
          </MetricTile>
        )}
      </Grid>

      {impression && (
        <VStack gap={0} padding={2} className="rounded-lg border border-border bg-surface">
          <Text type="supporting" className="leading-relaxed text-muted">
            <Text as="span" weight="bold" className="text-foreground">Clinical Impression: </Text>
            {impression}
          </Text>
        </VStack>
      )}
    </VStack>
  )
}

export function SpeechResults({ sentiment, transcription }) {
  if (!sentiment || Object.keys(sentiment).length === 0) return null

  const probability = transcription?.dementia_probability
  const prediction = transcription?.dementia_prediction

  return (
    <Section icon={Activity} title="Speech and Text Summary" color="text-accent" defaultOpen={true}>
      <VStack gap={4}>
        <AnnotatedTranscript transcription={transcription} />

        <AcousticBiomarkersPanel sentiment={sentiment} transcription={transcription} />

        <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
          <DataRow label="Detected tone" value={sentiment.dominant_emotion || 'Not assessed'} />
          <DataRow label="Lexical density (heuristic)" value={sentiment.lexical_density || 'Not available'} />
          <DataRow label="Filler words (transcript count)" value={sentiment.filler_word_count ?? 'Not available'} />
          <DataRow label="Pause category" value={sentiment.pause_frequency || 'Not available'} />
          <DataRow label="Pitch variation category" value={sentiment.pitch_variation || 'Not available'} />
        </Grid>
        {probability != null && (
          <VStack gap={1.5} padding={3} className="rounded-xl border border-border bg-card">
            <HStack gap={2} justify="between" wrap="wrap">
              <Text type="label" weight="semibold" className="uppercase tracking-wider text-muted">
                Speech NLP screening signal (research model)
              </Text>
              <Text as="span" className="shrink-0 font-mono text-sm font-bold text-foreground">
                {(probability * 100).toFixed(1)}%
              </Text>
            </HStack>
            <Text type="supporting" className="leading-relaxed text-muted">
              {prediction === 'dementia'
                ? 'Model leans toward dementia-associated language patterns.'
                : 'Model leans toward control (non-dementia) language patterns.'}
              {' '}Included in the fusion calculation as a research-grade signal only.
            </Text>
          </VStack>
        )}
        <Text type="supporting" className="leading-relaxed text-muted">
          {sentiment.clinical_summary || 'Speech summaries are unavailable.'}{' '}
          {probability != null
            ? 'The speech NLP model output is a screening signal, not a diagnosis or a calibrated probability.'
            : 'Speech is not an input to the active fusion calculation.'}
        </Text>
      </VStack>
    </Section>
  )
}

import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import { Check, HeartPulse, Moon, Stethoscope, Dna, Pill, RotateCcw, ShieldAlert } from 'lucide-react'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionVStack = motion.create(VStack)

const RISK_CATEGORIES = [
  {
    id: 'lifestyle',
    title: 'Daily Habits & Sleep',
    icon: Moon,
    factors: [
      { id: 'physical_inactivity', label: 'Lack of Daily Exercise', desc: 'Getting less than 20–30 minutes of light exercise or walking per day.' },
      { id: 'sleep_issues', label: 'Poor Sleep or Snoring Problems', desc: 'Frequent trouble sleeping at night, severe snoring, or waking up unrefreshed.' },
      { id: 'smoking', label: 'Smoking History', desc: 'Currently smoking or a past history of regular tobacco use.' },
      { id: 'social_isolation', label: 'Low Social Contact', desc: 'Rarely socializing with family, friends, or neighbors.' },
      { id: 'alcohol_excess', label: 'Heavy Alcohol Use', desc: 'Drinking alcoholic beverages frequently or in large amounts.' },
    ]
  },
  {
    id: 'medical',
    title: 'Heart & General Health',
    icon: Stethoscope,
    factors: [
      { id: 'hypertension', label: 'High Blood Pressure', desc: 'Blood pressure consistently higher than normal (over 130/80).' },
      { id: 'diabetes', label: 'High Blood Sugar / Diabetes', desc: 'Diagnosed with diabetes or taking daily blood sugar medication.' },
      { id: 'heart_disease', label: 'Heart Problems or Past Stroke', desc: 'History of heart trouble, irregular heartbeat, or a past stroke.' },
      { id: 'hearing_loss', label: 'Hearing Trouble (No Hearing Aid)', desc: 'Difficulty hearing clearly in conversations without wearing hearing aids.' },
      { id: 'obesity', label: 'Being Significantly Overweight', desc: 'Body weight significantly higher than recommended for height.' },
      { id: 'depression', label: 'Depression or Low Mood', desc: 'History of feeling down, low energy, or clinical depression.' },
    ]
  },
  {
    id: 'genetics',
    title: 'Family History & Genes',
    icon: Dna,
    factors: [
      { id: 'family_history', label: 'Family History of Memory Loss', desc: 'A parent or sibling who was diagnosed with Alzheimer’s or memory loss.' },
      { id: 'apoe4_allele', label: 'Memory Risk Gene Present (APOE-4)', desc: 'Carrying the APOE-4 gene variant associated with higher memory risk.' },
      { id: 'early_onset_family', label: 'Early Memory Loss in Family', desc: 'A family member who experienced memory loss before age 65.' },
    ]
  },
  {
    id: 'medications',
    title: 'Medications & Daily Care',
    icon: Pill,
    factors: [
      { id: 'anticholinergic_load', label: 'Meds Causing Drowsiness or Confusion', desc: 'Regular use of allergy, bladder, or nerve medicines that cause dry mouth or drowsiness.' },
      { id: 'benzodiazepines', label: 'Long-Term Sleeping Pills or Anti-Anxiety Meds', desc: 'Taking prescribed sleeping pills or anxiety medicines regularly.' },
      { id: 'polypharmacy', label: 'Taking 5 or More Daily Medicines', desc: 'Using 5 or more different daily prescription pills.' },
      { id: 'medication_noncompliance', label: 'Frequently Forgetting Doses', desc: 'Occasionally or regularly forgetting to take daily medicines on schedule.' },
    ]
  }
]

export function RiskStep({ risk, setRisk }) {
  const [activeCategoryTab, setActiveCategoryTab] = useState('lifestyle')
  const reduced = useReducedMotionPref()

  const toggleFactor = (factorId) => {
    setRisk(p => ({ ...p, [factorId]: !p[factorId] }))
  }

  // Calculate total checked count
  const totalChecked = Object.values(risk || {}).filter(Boolean).length

  // Filter factors based on selected tab
  const activeCategory = RISK_CATEGORIES.find(c => c.id === activeCategoryTab) || RISK_CATEGORIES[0]

  // Severity is a clinical state, not decoration: quiet green → amber → red.
  const countTone = totalChecked === 0
    ? 'border-success/25 bg-success/5 text-success'
    : totalChecked <= 4
    ? 'border-warning/25 bg-warning/5 text-warning'
    : 'border-danger/25 bg-danger/5 text-danger'

  return (
    <VStack gap={5}>
      {/* ── Header ───────────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <HStack gap={4} justify="between" vAlign="center" className="flex-col sm:flex-row">
          <HStack gap={3.5} vAlign="center">
            <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
              <HeartPulse size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0.5}>
              <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                Clinical Risk Factors
              </Heading>
              <Text type="body" color="secondary">
                Review modifiable daily habits, cardiovascular health, genetics, and medication history
              </Text>
            </VStack>
          </HStack>

          <HStack gap={3} vAlign="center" className="self-start sm:self-auto">
            <HStack gap={2} vAlign="center" className={`rounded-xl border px-4 py-2 ${countTone}`}>
              <ShieldAlert size={17} aria-hidden="true" />
              <Text type="body" weight="semibold">{totalChecked} Risk Factors Selected</Text>
            </HStack>

            {totalChecked > 0 && (
              <AstryxButton
                type="button"
                variant="secondary"
                size="sm"
                label="Reset"
                icon={<RotateCcw size={14} aria-hidden="true" />}
                onClick={() => setRisk({})}
              />
            )}
          </HStack>
        </HStack>
      </AstryxCard>

      {/* ── Category tabs ────────────────────────────────────────────── */}
      <Grid columns={{ minWidth: 170, max: 4 }} gap={2} role="group" aria-label="Risk factor categories">
        {RISK_CATEGORIES.map(cat => {
          const CatIcon = cat.icon
          const catCount = cat.factors.filter(f => risk[f.id]).length
          const isActive = activeCategoryTab === cat.id

          return (
            <AstryxButton
              key={cat.id}
              type="button"
              aria-pressed={isActive}
              variant={isActive ? 'primary' : 'secondary'}
              size="sm"
              width="100%"
              icon={<CatIcon size={16} className={isActive ? 'text-primary-foreground' : 'text-accent'} aria-hidden="true" />}
              label={cat.title}
              onClick={() => setActiveCategoryTab(cat.id)}
              endContent={catCount > 0 ? (
                <Text type="label" weight="semibold" className="rounded-full border border-border/40 bg-surface/20 px-2 py-0.5">
                  {catCount}
                </Text>
              ) : undefined}
            />
          )
        })}
      </Grid>

      {/* ── Spacious risk factor rows for the active category ─────────── */}
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" className="border-b border-border pb-2.5">
          <activeCategory.icon size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <Heading level={3} className="font-editorial text-xl text-foreground">{activeCategory.title}</Heading>
        </HStack>

        <VStack gap={2.5} role="group" aria-label={`${activeCategory.title} Factors`}>
          {activeCategory.factors.map(f => {
            const isChecked = !!risk[f.id]

            return (
              <MotionVStack
                key={f.id}
                role="switch"
                aria-checked={isChecked}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault()
                    toggleFactor(f.id)
                  }
                }}
                whileHover={reduced ? undefined : { y: -1 }}
                transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
                onClick={() => toggleFactor(f.id)}
                gap={0}
                className={`cursor-pointer rounded-xl border p-4 transition-colors duration-200 focus:outline-none ${
                  isChecked ? 'border-primary/40 bg-primary/5' : 'border-border bg-surface hover:bg-hover'
                }`}
              >
                <HStack gap={4} justify="between" vAlign="center">
                  <VStack gap={1} className="max-w-2xl">
                    <Text type="body" weight="semibold" className={isChecked ? 'text-accent' : 'text-foreground'}>
                      {f.label}
                    </Text>
                    <Text type="supporting" color="secondary" className="leading-relaxed">{f.desc}</Text>
                  </VStack>

                  {/* Quiet switch: position is the state; no spring, no glow. */}
                  <HStack
                    aria-hidden="true"
                    gap={0}
                    vAlign="center"
                    className={`h-8 w-14 shrink-0 rounded-full border p-1 transition-colors duration-200 ${
                      isChecked ? 'justify-end border-primary bg-primary' : 'justify-start border-border bg-hover'
                    }`}
                  >
                    <VStack
                      gap={0}
                      className={`h-6 w-6 items-center justify-center rounded-full shadow-sm ${
                        isChecked ? 'bg-primary-foreground text-primary' : 'bg-surface text-transparent'
                      }`}
                    >
                      <Check size={14} className="stroke-2" aria-hidden="true" />
                    </VStack>
                  </HStack>
                </HStack>
              </MotionVStack>
            )
          })}
        </VStack>

        <Divider />
        <Text type="supporting" color="secondary">
          Flags are recorded as present or absent; they do not by themselves establish a diagnosis.
        </Text>
      </VStack>
    </VStack>
  )
}

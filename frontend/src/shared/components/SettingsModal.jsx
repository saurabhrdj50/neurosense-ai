import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Sun, Layers, SlidersHorizontal, User, Shield, Info } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { useTheme } from '../../providers/ThemeProvider'
import { useAuth } from '../../providers/AuthProvider'
import { softSpring, useReducedMotionPref } from '../motion'

const MotionVStack = motion.create(VStack)

const TABS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Appearance', icon: Sun },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'about', label: 'About', icon: Info },
]

const controlClass = 'w-full rounded-lg border border-border bg-surface-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:text-muted'

function Field({ label, children, className = '' }) {
  return (
    <VStack gap={1} className={className}>
      <Text as="label" className="text-xs font-semibold text-muted">{label}</Text>
      {children}
    </VStack>
  )
}

function ToggleCard({ title, description, isActive, onClick, icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      className={`flex min-h-14 items-center justify-between rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
        isActive
          ? 'border-accent bg-accent-muted'
          : 'border-border bg-card hover:bg-hover'
      }`}
    >
      <VStack gap={0.5} className="min-w-0">
        <Text className="text-sm font-semibold text-foreground">{title}</Text>
        <Text type="supporting" className="truncate">{description}</Text>
      </VStack>
      <HStack gap={2} className="flex-shrink-0 text-accent">
        {icon}
        <input
          type="checkbox"
          checked={isActive}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="h-4 w-4"
        />
      </HStack>
    </button>
  )
}

export default function SettingsModal({ isOpen, onClose }) {
  const { fontSize, setFontSize, motion: motionPref, setMotion } = useTheme()
  const { user } = useAuth()
  const reduced = useReducedMotionPref()
  const [activeTab, setActiveTab] = useState('general')

  const [general, setGeneral] = useState({
    dateFormat: 'YYYY-MM-DD',
    timeZone: 'UTC-5 (EST)',
    landingPage: '/dashboard',
    autoSave: '30s',
  })

  const [appearance, setAppearance] = useState({
    density: 'normal',
    glassEffects: true,
  })

  /* Profile identity comes from the authenticated user — fields the auth
     account does not carry (hospital, license, department) are shown as '—'
     rather than fabricated. */
  const [profile, setProfile] = useState({
    name: user?.full_name || user?.username || '',
    department: user?.department || '',
    hospital: user?.institution || '',
    license: user?.license_number || '',
    email: user?.email || '',
    role: user?.role || '',
  })

  const initials = (profile.name || 'U')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U'

  if (!isOpen) return null

  return (
    <AnimatePresence>
      <motion.button
        key="settings-backdrop"
        type="button"
        aria-label="Close settings dialog"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
        onClick={onClose}
        className="fixed inset-0 z-60 bg-foreground/40 backdrop-blur-sm"
      />

      <HStack
        key="settings-panel"
        gap={0}
        hAlign="center"
        vAlign="center"
        className="pointer-events-none fixed inset-0 z-60 p-3 sm:p-4"
      >
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.99 }}
          transition={reduced ? { duration: 0 } : softSpring}
          className="surface-glass hairline-highlight pointer-events-auto flex max-h-full w-full max-w-4xl overflow-hidden rounded-lg border border-border text-foreground sm:flex-row"
          role="dialog"
          aria-modal="true"
          aria-label="Settings"
        >
          <VStack
            as="aside"
            gap={0}
            padding={4}
            className="max-h-full w-full flex-shrink-0 overflow-y-auto border-b border-border bg-surface-secondary/60 sm:w-56 sm:border-b-0 sm:border-r"
          >
            <VStack gap={0}>
              <HStack gap={2} padding={2} className="mb-3 border-b border-border">
                <HStack
                  gap={0}
                  hAlign="center"
                  vAlign="center"
                  className="h-8 w-8 flex-shrink-0 rounded-lg border border-accent/20 bg-accent-muted text-accent"
                >
                  <SlidersHorizontal size={16} aria-hidden="true" />
                </HStack>
                <VStack gap={0} className="min-w-0">
                  <Heading level={3} className="font-editorial text-base tracking-tight">
                    Settings Center
                  </Heading>
                  <Text type="supporting" className="truncate">Enterprise Workstation</Text>
                </VStack>
              </HStack>

              <VStack as="nav" gap={1} className="overflow-x-auto pb-1 sm:overflow-x-visible sm:pb-0" aria-label="Settings sections">
                {TABS.map(tab => {
                  const Icon = tab.icon
                  const active = activeTab === tab.id
                  return (
                    <HStack
                      as="button"
                      type="button"
                      key={tab.id}
                      gap={2}
                      padding={2}
                      onClick={() => setActiveTab(tab.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-10 w-full flex-shrink-0 rounded-lg text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:w-full ${
                        active
                          ? 'border border-accent/20 bg-accent-muted font-semibold text-foreground'
                          : 'border border-transparent text-muted hover:bg-hover hover:text-foreground'
                      }`}
                    >
                      <Icon size={15} aria-hidden="true" className="flex-shrink-0 text-accent" />
                      <Text className="whitespace-nowrap sm:whitespace-normal">{tab.label}</Text>
                    </HStack>
                  )
                })}
              </VStack>
            </VStack>

            <VStack gap={0.5} padding={3} className="mt-4 hidden rounded-lg border border-border bg-card sm:flex">
              <Text className="text-xs font-semibold text-foreground">NeuroSense AI Enterprise</Text>
              <Text type="supporting">v2.4.0 · Build #8849</Text>
            </VStack>
          </VStack>

          <VStack as="main" gap={0} className="min-w-0 flex-1 overflow-hidden bg-card">
            <HStack gap={3} padding={4} hAlign="between" className="flex-shrink-0 border-b border-border">
              <Heading level={3} className="font-editorial text-lg capitalize tracking-tight">
                {TABS.find(t => t.id === activeTab)?.label} Configuration
              </Heading>
              <Button
                label="Close settings dialog"
                icon={<X size={18} aria-hidden="true" />}
                variant="ghost"
                size="sm"
                isIconOnly
                onClick={onClose}
              />
            </HStack>

            <VStack gap={5} padding={6} className="min-h-0 flex-1 overflow-y-auto">
              {activeTab === 'general' && (
                <VStack gap={4}>
                  <HStack gap={4}>
                    <Field label="Application Version" className="flex-1">
                      <input disabled value="v2.4.0-enterprise" className={controlClass} />
                    </Field>
                    <Field label="Language" className="flex-1">
                      <select disabled className={controlClass}>
                        <option>English (US) — Clinical</option>
                      </select>
                    </Field>
                  </HStack>

                  <HStack gap={4}>
                    <Field label="Date Format" className="flex-1">
                      <select
                        value={general.dateFormat}
                        onChange={e => setGeneral({ ...general, dateFormat: e.target.value })}
                        className={controlClass}
                      >
                        <option value="YYYY-MM-DD">YYYY-MM-DD (ISO 8601)</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY (US Clinical)</option>
                        <option value="DD/MM/YYYY">DD/MM/YYYY (EU)</option>
                      </select>
                    </Field>
                    <Field label="Time Zone" className="flex-1">
                      <select
                        value={general.timeZone}
                        onChange={e => setGeneral({ ...general, timeZone: e.target.value })}
                        className={controlClass}
                      >
                        <option value="UTC-5 (EST)">UTC-5 (Eastern Time)</option>
                        <option value="UTC-6 (CST)">UTC-6 (Central Time)</option>
                        <option value="UTC-8 (PST)">UTC-8 (Pacific Time)</option>
                        <option value="UTC+0 (GMT)">UTC+0 (London / GMT)</option>
                      </select>
                    </Field>
                  </HStack>

                  <HStack gap={4}>
                    <Field label="Default Landing Workspace" className="flex-1">
                      <select
                        value={general.landingPage}
                        onChange={e => setGeneral({ ...general, landingPage: e.target.value })}
                        className={controlClass}
                      >
                        <option value="/dashboard">Clinical Dashboard</option>
                        <option value="/analysis">Diagnostic Analysis Intake</option>
                        <option value="/patients">Patient Registry</option>
                      </select>
                    </Field>
                    <Field label="Auto Save Draft Interval" className="flex-1">
                      <select
                        value={general.autoSave}
                        onChange={e => setGeneral({ ...general, autoSave: e.target.value })}
                        className={controlClass}
                      >
                        <option value="15s">Every 15 Seconds</option>
                        <option value="30s">Every 30 Seconds</option>
                        <option value="60s">Every 1 Minute</option>
                      </select>
                    </Field>
                  </HStack>
                </VStack>
              )}

              {activeTab === 'appearance' && (
                <VStack gap={5}>
                  <Banner
                    status="info"
                    container="section"
                    title="Clinical Workstation Light Theme Active"
                    description="Optimized for high contrast and diagnostic readability across clinical environments."
                  />

                  <VStack gap={2}>
                    <Text className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Font Size &amp; Typography
                    </Text>
                    <HStack gap={3}>
                      {[
                        { id: 'compact', label: 'Compact' },
                        { id: 'comfortable', label: 'Comfortable' },
                        { id: 'large', label: 'Large' },
                      ].map(item => (
                        <Button
                          key={item.id}
                          label={item.label}
                          variant={fontSize === item.id ? 'primary' : 'secondary'}
                          size="sm"
                          className="flex-1"
                          onClick={() => setFontSize(item.id)}
                        />
                      ))}
                    </HStack>
                  </VStack>

                  <VStack gap={3}>
                    <Text className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Visual Effects &amp; Animations
                    </Text>
                    <HStack gap={3}>
                      <ToggleCard
                        title="Enable Animations"
                        description="Smooth micro-interactions"
                        isActive={motionPref === 'full'}
                        onClick={() => setMotion(motionPref === 'full' ? 'reduced' : 'full')}
                        icon={<Sun size={15} aria-hidden="true" />}
                      />
                      <ToggleCard
                        title="Glassmorphism Effects"
                        description="Backdrop blurred cards"
                        isActive={appearance.glassEffects}
                        onClick={() => setAppearance({ ...appearance, glassEffects: !appearance.glassEffects })}
                        icon={<Layers size={15} aria-hidden="true" />}
                      />
                    </HStack>
                  </VStack>
                </VStack>
              )}

              {activeTab === 'profile' && (
                <VStack gap={4}>
                  <HStack gap={4} padding={4} className="border-b border-border">
                    <HStack
                      gap={0}
                      hAlign="center"
                      vAlign="center"
                      className="h-14 w-14 flex-shrink-0 rounded-lg bg-primary text-lg font-semibold text-primary-foreground"
                    >
                      {initials}
                    </HStack>
                    <VStack gap={0} className="min-w-0">
                      <Heading level={4} className="font-editorial text-base">{profile.name || '—'}</Heading>
                      <Text type="supporting" className="truncate">{profile.department || '—'}</Text>
                    </VStack>
                  </HStack>

                  <HStack gap={4}>
                    <Field label="Clinician Name" className="flex-1">
                      <input
                        value={profile.name}
                        onChange={e => setProfile({ ...profile, name: e.target.value })}
                        placeholder="—"
                        className={controlClass}
                      />
                    </Field>
                    <Field label="Medical License No." className="flex-1">
                      <input
                        value={profile.license || '—'}
                        disabled={!profile.license}
                        onChange={e => setProfile({ ...profile, license: e.target.value })}
                        className={controlClass}
                      />
                    </Field>
                  </HStack>

                  <HStack gap={4}>
                    <Field label="Department" className="flex-1">
                      <input
                        value={profile.department || '—'}
                        disabled={!profile.department}
                        onChange={e => setProfile({ ...profile, department: e.target.value })}
                        className={controlClass}
                      />
                    </Field>
                    <Field label="Hospital / Affiliation" className="flex-1">
                      <input
                        value={profile.hospital || '—'}
                        disabled={!profile.hospital}
                        onChange={e => setProfile({ ...profile, hospital: e.target.value })}
                        className={controlClass}
                      />
                    </Field>
                  </HStack>

                  <HStack gap={4}>
                    <Field label="Email" className="flex-1">
                      <input value={profile.email || '—'} disabled className={controlClass} />
                    </Field>
                    <Field label="Role" className="flex-1">
                      <input
                        value={profile.role ? (profile.role.charAt(0).toUpperCase() + profile.role.slice(1)) : '—'}
                        disabled
                        className={controlClass}
                      />
                    </Field>
                  </HStack>
                </VStack>
              )}

              {activeTab === 'security' && (
                <VStack gap={5}>
                  <VStack gap={3} padding={4} className="rounded-lg border border-border bg-surface-secondary/60">
                    <Heading level={4} className="font-editorial text-base">Change Credentials</Heading>
                    <HStack gap={3}>
                      <input type="password" placeholder="Current Password" aria-label="Current Password" className={controlClass} />
                      <input type="password" placeholder="New Password" aria-label="New Password" className={controlClass} />
                    </HStack>
                  </VStack>

                  <HStack gap={3} padding={3} hAlign="between" className="rounded-lg border border-border bg-card">
                    <VStack gap={0.5} className="min-w-0">
                      <Text className="text-sm font-semibold text-foreground">Two-Factor Authentication (2FA)</Text>
                      <Text type="supporting">Hardware token or authenticator app</Text>
                    </VStack>
                    <Badge label="Coming Soon" variant="warning" />
                  </HStack>
                </VStack>
              )}

              {activeTab === 'about' && (
                <VStack gap={2} padding={4} className="rounded-lg border border-border bg-surface-secondary/60">
                  <Heading level={4} className="font-editorial text-base text-accent">
                    NeuroSense AI Enterprise
                  </Heading>
                  <Text type="supporting">
                    Multimodal Diagnostic Decision Support System for Neurodegenerative Disorders.
                  </Text>
                  <VStack gap={0.5} padding={2} className="font-mono text-xs text-muted">
                    <Text>Version: 2.4.0-production</Text>
                    <Text>Build: #8849-2026.07</Text>
                    <Text>Engine: PyTorch 2.2 + Flask AI Orchestrator</Text>
                    <Text>License: HIPAA Enterprise Certified</Text>
                  </VStack>
                </VStack>
              )}
            </VStack>

            <HStack gap={2} padding={4} hAlign="end" className="flex-shrink-0 border-t border-border bg-surface-secondary/40">
              <Button label="Save Preferences" variant="primary" size="sm" onClick={onClose} />
            </HStack>
          </VStack>
        </MotionVStack>
      </HStack>
    </AnimatePresence>
  )
}

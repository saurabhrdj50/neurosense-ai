import React, { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, BarChart3, Zap, Users, FileText, Clock, Shield, ClipboardList,
  ArrowRight, Star, Plus, CheckCircle, FileUp, CornerDownLeft, Command,
  History, Sparkles
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { List, ListItem } from '@astryxdesign/core/List'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { useAuth } from '../../providers/AuthProvider'
import { patientsApi } from '../../features/patients/api/patientsApi'
import { softSpring, useReducedMotionPref } from '../motion'

const MotionVStack = motion.create(VStack)

function fuzzyMatch(text, query) {
  if (!text) return false
  if (!query) return true
  const cleanText = text.toLowerCase()
  const cleanQuery = query.toLowerCase()
  let queryIdx = 0
  for (let textIdx = 0; textIdx < cleanText.length; textIdx++) {
    if (cleanText[textIdx] === cleanQuery[queryIdx]) {
      queryIdx++
      if (queryIdx === cleanQuery.length) return true
    }
  }
  return false
}

const RECENT_PAGES_KEY = 'ns_recent_pages'
const RECENT_SEARCHES_KEY = 'ns_recent_searches'
const FAVORITES_KEY = 'ns_favorite_commands'

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable
  }
}

export default function CommandPalette({ isOpen, onClose }) {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const reduced = useReducedMotionPref()
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [recentSearches, setRecentSearches] = useState([])
  const [recentPages, setRecentPages] = useState([])
  const [favorites, setFavorites] = useState([])
  const resultsContainerRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    /* eslint-disable react-hooks/set-state-in-effect -- intentional palette reset on open transition */
    setQuery('')
    setSelectedIndex(0)
    const storedFavorites = readStorage(FAVORITES_KEY, [])
    setFavorites(isAdmin ? storedFavorites : storedFavorites.filter(id => id !== 'admin'))
    const storedRecents = readStorage(RECENT_SEARCHES_KEY, [])
    setRecentSearches(isAdmin ? storedRecents : storedRecents.filter(s => s !== 'System Admin Workstation'))
    const storedPages = readStorage(RECENT_PAGES_KEY, [])
    const filteredPages = isAdmin
      ? storedPages.filter(p => String(p.path || '').startsWith('/admin'))
      : storedPages.filter(p => !String(p.path || '').startsWith('/admin'))
    setRecentPages(filteredPages.slice(0, 4))
    /* eslint-enable react-hooks/set-state-in-effect */

    let cancelled = false
    patientsApi.getAll()
      .then(data => { if (!cancelled) setPatients(data.patients || []) })
      .catch(() => { if (!cancelled) setPatients([]) })
    return () => { cancelled = true }
  }, [isOpen, isAdmin])

  const toggleFavorite = (cmdId, e) => {
    e.stopPropagation()
    const updated = favorites.includes(cmdId)
      ? favorites.filter(id => id !== cmdId)
      : [...favorites, cmdId]
    setFavorites(updated)
    writeStorage(FAVORITES_KEY, updated)
  }

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') e.preventDefault()
      if (!isOpen) return
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const COMMANDS = useMemo(() => [
    { id: 'dash', label: 'Clinical Overview', group: 'Navigation', icon: BarChart3, path: '/dashboard', keywords: 'home dashboard overview' },
    { id: 'patients', label: 'Patients', group: 'Navigation', icon: Users, path: '/patients', keywords: 'registry roster' },
    { id: 'assessments', label: 'Assessment Records', group: 'Navigation', icon: ClipboardList, path: '/assessments', keywords: 'completed evaluations' },
    { id: 'results', label: 'Latest Diagnostic Results', group: 'Navigation', icon: FileText, path: '/results', keywords: 'report findings' },
    { id: 'history', label: 'Patient Assessment History', group: 'Navigation', icon: Clock, path: '/patients', keywords: 'timeline longitudinal' },
    ...(isAdmin ? [{ id: 'admin', label: 'System Admin Workstation', group: 'Navigation', icon: Shield, path: '/admin/dashboard', keywords: 'admin operations' }] : []),
    { id: 'analysis', label: 'Start New Diagnostic Analysis', group: 'Actions', icon: Zap, path: '/analysis', keywords: 'new assessment run' },
    { id: 'new-patient', label: 'Register New Patient', group: 'Actions', icon: Plus, action: 'new-patient', keywords: 'add create patient' },
    { id: 'high-risk', label: 'Show Priority Follow-Up Patients', group: 'Actions', icon: Sparkles, action: 'high-risk', keywords: 'urgent triage high risk' },
    { id: 'resume-analysis', label: 'Resume Analysis', group: 'Actions', icon: FileUp, path: '/analysis', keywords: 'continue draft' },
    { id: 'generate-report', label: 'Generate Clinical Report', group: 'Actions', icon: CheckCircle, path: '/results', keywords: 'export report' },
  ], [isAdmin])

  const searchItems = useMemo(() => {
    const q = query.trim()
    const matchedCommands = COMMANDS.map(cmd => ({
      ...cmd,
      type: 'command',
      isFavorite: favorites.includes(cmd.id),
      searchKey: `${cmd.label} ${cmd.group} ${cmd.keywords || ''}`,
    }))

    const patientItems = patients.map(p => {
      const diagnosis = p.stage || p.status || 'Unknown Stage'
      return {
        id: `patient-${p.patient_id}`,
        type: 'patient',
        label: p.name,
        group: 'Patients',
        patientId: p.patient_id,
        diagnosis,
        path: `/history/${p.patient_id}`,
        icon: Users,
        searchKey: `${p.name} ${p.patient_id} ${p.mrn || ''} ${diagnosis}`,
      }
    })

    const recentItems = !q ? recentPages.map((p, idx) => ({
      id: `recent-${p.path}-${idx}`,
      type: 'recent',
      label: p.label,
      group: 'Recent',
      path: p.path,
      icon: History,
      searchKey: p.label,
    })) : []

    const all = [...new Map([...matchedCommands, ...patientItems, ...recentItems].map(item => [item.id, item])).values()]

    const filtered = q ? all.filter(item => fuzzyMatch(item.searchKey, q)) : all

    return filtered.sort((a, b) => {
      if (!q) {
        const groupOrder = { Recent: 0, Actions: 1, Navigation: 2, Patients: 3 }
        const ga = groupOrder[a.group] ?? 9
        const gb = groupOrder[b.group] ?? 9
        if (ga !== gb) return ga - gb
      }
      if (a.isFavorite && !b.isFavorite) return -1
      if (!a.isFavorite && b.isFavorite) return 1
      if (a.type === 'command' && b.type === 'patient') return -1
      if (a.type === 'patient' && b.type === 'command') return 1
      return 0
    })
  }, [query, patients, favorites, COMMANDS, recentPages])

  const groupedItems = useMemo(() => {
    const groups = []
    const map = new Map()
    for (const item of searchItems) {
      const g = item.group || 'Other'
      if (!map.has(g)) {
        const entry = { label: g, items: [] }
        map.set(g, entry)
        groups.push(entry)
      }
      map.get(g).items.push(item)
    }
    return groups
  }, [searchItems])

  const flatIndexById = useMemo(() => {
    const m = new Map()
    searchItems.forEach((item, idx) => m.set(item.id, idx))
    return m
  }, [searchItems])

  const recordRecentPage = (item) => {
    if (!item?.path || !item?.label) return
    const next = [
      { path: item.path, label: item.label },
      ...recentPages.filter(p => p.path !== item.path),
    ].slice(0, 6)
    setRecentPages(next)
    writeStorage(RECENT_PAGES_KEY, next)
  }

  const handleSelect = (item) => {
    if (query.trim()) {
      const updatedRecents = [query, ...recentSearches.filter(q => q !== query)].slice(0, 5)
      setRecentSearches(updatedRecents)
      writeStorage(RECENT_SEARCHES_KEY, updatedRecents)
    }

    recordRecentPage(item)
    onClose()

    if (item.action === 'new-patient') {
      navigate('/patients?add=true')
    } else if (item.action === 'high-risk') {
      navigate('/patients?risk=High')
    } else if (item.path) {
      navigate(item.path)
    }
  }

  const handleInputKeyDown = (e) => {
    if (!searchItems.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => (prev + 1) % searchItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => (prev - 1 + searchItems.length) % searchItems.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (searchItems[selectedIndex]) handleSelect(searchItems[selectedIndex])
    }
  }

  useEffect(() => {
    if (!resultsContainerRef.current) return
    const activeEl = resultsContainerRef.current.querySelector(`[data-command-index="${selectedIndex}"]`)
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  if (!isOpen) return null

  return (
    <AnimatePresence>
      <motion.button
        key="command-palette-backdrop"
        type="button"
        aria-label="Close command palette"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.16, ease: 'easeOut' }}
        onClick={onClose}
        className="fixed inset-0 z-60 bg-foreground/40 backdrop-blur-sm"
      />

      <HStack
        key="command-palette-panel"
        gap={0}
        hAlign="center"
        className="pointer-events-none fixed inset-0 z-60 items-start justify-center p-4 pt-16 sm:pt-20"
      >
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, y: -12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.99 }}
          transition={reduced ? { duration: 0 } : softSpring}
          className="surface-glass hairline-highlight pointer-events-auto w-full max-w-2xl overflow-hidden rounded-xl border border-border text-foreground"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <HStack gap={3} padding={4} className="border-b border-border bg-surface-secondary/50">
            <VStack gap={0} className="h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-muted text-accent">
              <Search size={16} aria-hidden="true" />
            </VStack>
            <input
              autoFocus
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setSelectedIndex(0)
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Search commands, patients, or jump to a page..."
              aria-label="Search clinical commands and patient records"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted focus-visible:outline-none"
            />
            <kbd className="hidden shrink-0 rounded-md border border-border bg-card px-2 py-1 font-mono text-[10px] text-muted sm:inline-flex">
              ESC
            </kbd>
          </HStack>

          {recentSearches.length > 0 && !query && (
            <HStack gap={2} padding={3} className="border-b border-border bg-surface-secondary/30">
              <Text type="label" weight="semibold" className="shrink-0 font-mono uppercase tracking-widest text-subtle">Recent</Text>
              <HStack gap={2} className="overflow-x-auto">
                {recentSearches.map((s, idx) => (
                  <AstryxButton
                    key={`${s}-${idx}`}
                    label={s}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQuery(s)
                      setSelectedIndex(0)
                    }}
                    className="shrink-0"
                  />
                ))}
              </HStack>
            </HStack>
          )}

          <VStack ref={resultsContainerRef} gap={0} padding={2} className="max-h-[min(28rem,60vh)] overflow-y-auto">
            {searchItems.length === 0 ? (
              <VStack gap={2} padding={8} align="center" className="text-center">
                <VStack gap={0} className="h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-secondary text-muted">
                  <Search size={18} />
                </VStack>
                <VStack gap={0.5}>
                  <Text weight="semibold" color="primary">No matches found</Text>
                  <Text type="supporting" color="secondary">Try a patient name, ID, diagnosis, or command.</Text>
                </VStack>
              </VStack>
            ) : (
              <VStack gap={3}>
                {groupedItems.map((group) => (
                  <VStack key={group.label} gap={1}>
                    <HStack gap={2} padding={2} vAlign="center">
                      <Text type="label" weight="semibold" className="font-mono text-[11px] uppercase tracking-widest text-subtle">
                        {group.label}
                      </Text>
                      <VStack gap={0} className="h-px flex-1 bg-border" />
                    </HStack>
                    <List density="compact" edge="padded">
                      {group.items.map((item) => {
                        const Icon = item.icon || Users
                        const idx = flatIndexById.get(item.id) ?? 0
                        const isFocused = idx === selectedIndex
                        return (
                          <ListItem
                            key={item.id}
                            itemKey={item.id}
                            isSelected={isFocused}
                            onClick={() => handleSelect(item)}
                            data-command-index={idx}
                            className={`rounded-lg transition-colors ${isFocused ? 'bg-accent-muted/60' : ''}`}
                            label={
                              <Text className="truncate text-sm font-medium text-foreground">
                                {item.label}
                              </Text>
                            }
                            description={
                              <Text type="supporting" className="truncate">
                                {item.type === 'patient'
                                  ? `${item.diagnosis} · Patient record`
                                  : item.type === 'recent'
                                    ? 'Recent page'
                                    : item.group}
                              </Text>
                            }
                            startContent={
                              <HStack
                                gap={0}
                                hAlign="center"
                                vAlign="center"
                                className={`h-8 w-8 shrink-0 rounded-lg border transition-colors ${
                                  isFocused
                                    ? 'border-accent/30 bg-accent text-primary-foreground'
                                    : 'border-border bg-surface-secondary text-muted'
                                }`}
                              >
                                <Icon size={15} aria-hidden="true" />
                              </HStack>
                            }
                            endContent={
                              <HStack gap={1} className="shrink-0">
                                {item.type === 'command' && (
                                  <AstryxButton
                                    label={item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                                    icon={<Star size={14} fill={item.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />}
                                    variant="ghost"
                                    size="sm"
                                    isIconOnly
                                    onClick={(e) => toggleFavorite(item.id, e)}
                                    className={item.isFavorite ? 'text-warning' : 'text-muted'}
                                  />
                                )}
                                {isFocused && (
                                  <HStack gap={1} vAlign="center" className="hidden text-accent sm:flex">
                                    <Text type="supporting" weight="semibold">Open</Text>
                                    <CornerDownLeft size={13} />
                                  </HStack>
                                )}
                                {!isFocused && (
                                  <ArrowRight
                                    size={14}
                                    aria-hidden="true"
                                    className="text-muted opacity-0 transition-opacity group-hover:opacity-100"
                                  />
                                )}
                              </HStack>
                            }
                          />
                        )
                      })}
                    </List>
                  </VStack>
                ))}
              </VStack>
            )}
          </VStack>

          <HStack gap={3} padding={3} hAlign="between" wrap="wrap" className="border-t border-border bg-surface-secondary/50">
            <HStack gap={3} wrap="wrap">
              <HStack gap={1.5} vAlign="center">
                <kbd className="inline-flex items-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted">↑↓</kbd>
                <Text type="supporting" color="secondary">Navigate</Text>
              </HStack>
              <HStack gap={1.5} vAlign="center">
                <kbd className="inline-flex items-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted"><CornerDownLeft size={10} /></kbd>
                <Text type="supporting" color="secondary">Open</Text>
              </HStack>
              <HStack gap={1.5} vAlign="center">
                <kbd className="inline-flex items-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted">Esc</kbd>
                <Text type="supporting" color="secondary">Close</Text>
              </HStack>
            </HStack>
            <HStack gap={1.5} vAlign="center" className="text-subtle">
              <Command size={12} />
              <Text type="supporting" className="font-mono text-[11px]">NeuroSense Command</Text>
            </HStack>
          </HStack>
        </MotionVStack>
      </HStack>
    </AnimatePresence>
  )
}

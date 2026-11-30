import React, { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, BarChart3, Zap, Users, FileText, Clock, Shield, ClipboardList,
  ArrowRight, Star, Plus, CheckCircle, FileUp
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

export default function CommandPalette({ isOpen, onClose }) {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const reduced = useReducedMotionPref()
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [recentSearches, setRecentSearches] = useState([])
  const [favorites, setFavorites] = useState([])
  const resultsContainerRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      // Reset-on-open is intentional.
      setQuery('')
      setSelectedIndex(0)

      const storedFavorites = JSON.parse(localStorage.getItem('ns_favorite_commands') || '[]')
      setFavorites(isAdmin ? storedFavorites : storedFavorites.filter(id => id !== 'admin'))

      const storedRecents = JSON.parse(localStorage.getItem('ns_recent_searches') || '[]')
      setRecentSearches(
        isAdmin ? storedRecents : storedRecents.filter(s => s !== 'System Admin Workstation')
      )

      patientsApi.getAll()
        .then(data => {
          setPatients(data.patients || [])
        })
        .catch(() => {
          setPatients([])
        })
    }
  }, [isOpen, isAdmin])

  const toggleFavorite = (cmdId, e) => {
    e.stopPropagation()
    const updated = favorites.includes(cmdId)
      ? favorites.filter(id => id !== cmdId)
      : [...favorites, cmdId]
    setFavorites(updated)
    localStorage.setItem('ns_favorite_commands', JSON.stringify(updated))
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

  const COMMANDS = [
    { id: 'dash', label: 'Clinical Overview', category: 'Navigation', icon: BarChart3, path: '/dashboard' },
    { id: 'patients', label: 'Patients', category: 'Navigation', icon: Users, path: '/patients' },
    { id: 'assessments', label: 'Assessment Records', category: 'Navigation', icon: ClipboardList, path: '/assessments' },
    { id: 'analysis', label: 'Start New Diagnostic Analysis', category: 'Actions', icon: Zap, path: '/analysis' },
    { id: 'results', label: 'Latest Diagnostic Results', category: 'Navigation', icon: FileText, path: '/results' },
    { id: 'history', label: 'Patient Assessment History', category: 'Navigation', icon: Clock, path: '/patients' },
    ...(isAdmin ? [{ id: 'admin', label: 'System Admin Workstation', category: 'Admin', icon: Shield, path: '/admin/dashboard' }] : []),
    { id: 'new-patient', label: 'Register New Patient', category: 'Patient actions', icon: Plus, action: 'new-patient' },
    { id: 'high-risk', label: 'Show Priority Follow-Up Patients', category: 'Patient actions', icon: Users, action: 'high-risk' },
    { id: 'resume-analysis', label: 'Resume Analysis', category: 'Analysis actions', icon: FileUp, path: '/analysis' },
    { id: 'generate-report', label: 'Generate Clinical Report', category: 'Analysis actions', icon: CheckCircle, path: '/results' }
  ]

  const searchItems = useMemo(() => {
    const matchedCommands = COMMANDS.map(cmd => ({
      ...cmd,
      type: 'command',
      isFavorite: favorites.includes(cmd.id),
      searchKey: `${cmd.label} ${cmd.category}`
    }))

    const patientItems = patients.map(p => {
      const diagnosis = p.stage || p.status || 'Unknown Stage'
      const biomarkersList = p.biomarkers
        ? `Abeta: ${p.biomarkers.abeta42 || p.biomarkers.abeta || 'N/A'} Tau: ${p.biomarkers.tau || 'N/A'} pTau: ${p.biomarkers.ptau181 || 'N/A'} NfL: ${p.biomarkers.nfl || 'N/A'}`
        : ''
      const mriInfo = p.mriMetrics ? `MRI Brain Volume: ${p.mriMetrics.brainVolume || 'N/A'} Hippocampal: ${p.mriMetrics.hippocampalVolume || 'N/A'}` : ''
      const recentActivity = p.scanDate || p.lastAnalysis || ''

      return {
        id: `patient-${p.patient_id}`,
        type: 'patient',
        label: p.name,
        category: 'Patients',
        patientId: p.patient_id,
        diagnosis,
        path: `/history/${p.patient_id}`,
        icon: Users,
        searchKey: `${p.name} ${p.patient_id} ${p.mrn || ''} ${diagnosis} ${biomarkersList} ${mriInfo} ${recentActivity}`
      }
    })

    // Patient records can share an id across demo/synced sources; React keys
    // must still be unique, so collapse on id before sorting/filtering.
    const allItems = [...new Map([...matchedCommands, ...patientItems].map(item => [item.id, item])).values()]

    if (!query.trim()) {
      return allItems.sort((a, b) => {
        if (a.type === 'command' && b.type === 'command') {
          if (a.isFavorite && !b.isFavorite) return -1
          if (!a.isFavorite && b.isFavorite) return 1
        }
        if (a.type === 'command' && b.type === 'patient') return -1
        if (a.type === 'patient' && b.type === 'command') return 1
        return 0
      })
    }

    return allItems
      .filter(item => fuzzyMatch(item.searchKey, query))
      .sort((a, b) => {
        if (a.isFavorite && !b.isFavorite) return -1
        if (!a.isFavorite && b.isFavorite) return 1
        return 0
      })
    // COMMANDS is recreated per render; query/patients/favorites are the real inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, patients, favorites])

  const handleSelect = (item) => {
    if (query.trim()) {
      const updatedRecents = [query, ...recentSearches.filter(q => q !== query)].slice(0, 5)
      setRecentSearches(updatedRecents)
      localStorage.setItem('ns_recent_searches', JSON.stringify(updatedRecents))
    }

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
    const rows = resultsContainerRef.current.querySelectorAll('li')
    const activeEl = rows[selectedIndex]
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
        className="pointer-events-none fixed inset-0 z-60 items-start justify-center p-4 pt-20"
      >
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.99 }}
          transition={reduced ? { duration: 0 } : softSpring}
          className="surface-glass hairline-highlight pointer-events-auto w-full max-w-xl overflow-hidden rounded-lg border border-border text-foreground"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <HStack gap={3} padding={4} className="border-b border-border bg-surface-secondary/60">
            <Search size={18} className="flex-shrink-0 text-accent" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={e => {
                setQuery(e.target.value)
                setSelectedIndex(0)
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Search patients, reports, biomarkers, studies..."
              aria-label="Search clinical commands and patient records"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted focus-visible:outline-none"
            />
            <kbd className="flex-shrink-0 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-xs text-muted">
              ESC
            </kbd>
          </HStack>

          {recentSearches.length > 0 && !query && (
            <HStack gap={2} padding={2} className="border-b border-border bg-surface-secondary/40">
              <Text weight="semibold" className="whitespace-nowrap text-muted">Recent:</Text>
              <HStack gap={2} className="overflow-x-auto">
                {recentSearches.map((s, idx) => (
                  <AstryxButton
                    key={idx}
                    label={s}
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQuery(s)
                      setSelectedIndex(0)
                    }}
                  />
                ))}
              </HStack>
            </HStack>
          )}

          <VStack ref={resultsContainerRef} gap={0} padding={2} className="max-h-96 overflow-y-auto">
            {searchItems.length === 0 ? (
              <VStack gap={0} padding={8} className="text-center">
                <Text type="supporting">No matching clinical command or patient records found</Text>
              </VStack>
            ) : (
              <List density="compact" edge="padded">
                {searchItems.map((item, idx) => {
                  const Icon = item.icon || Users
                  const isFocused = idx === selectedIndex
                  return (
                    <ListItem
                      key={item.id}
                      itemKey={item.id}
                      isSelected={isFocused}
                      onClick={() => handleSelect(item)}
                      label={
                        <Text className="truncate text-sm font-medium text-foreground">
                          {item.label}
                        </Text>
                      }
                      description={
                        <Text type="supporting" className="truncate">
                          {item.type === 'patient'
                            ? `${item.diagnosis} · Patient record`
                            : item.category}
                        </Text>
                      }
                      startContent={
                        <HStack
                          gap={0}
                          hAlign="center"
                          vAlign="center"
                          className={`h-8 w-8 flex-shrink-0 rounded-lg border transition-colors ${
                            isFocused
                              ? 'border-accent bg-accent text-primary-foreground'
                              : 'border-border bg-surface-secondary text-muted'
                          }`}
                        >
                          <Icon size={16} aria-hidden="true" />
                        </HStack>
                      }
                      endContent={
                        <HStack gap={1} className="flex-shrink-0">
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
                          <ArrowRight
                            size={14}
                            aria-hidden="true"
                            className={`transition-opacity ${
                              isFocused ? 'text-accent opacity-100' : 'text-muted opacity-0 group-hover:opacity-100'
                            }`}
                          />
                        </HStack>
                      }
                    />
                  )
                })}
              </List>
            )}
          </VStack>

          <HStack gap={4} padding={3} hAlign="between" className="border-t border-border bg-surface-secondary/60">
            <Text type="supporting">
              Press <kbd className="font-mono font-semibold text-foreground">↑↓</kbd> to navigate
            </Text>
            <Text type="supporting">
              Press <kbd className="font-mono font-semibold text-foreground">Enter</kbd> to execute
            </Text>
          </HStack>
        </MotionVStack>
      </HStack>
    </AnimatePresence>
  )
}

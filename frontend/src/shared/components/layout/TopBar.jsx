import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Menu, Search, Shield,
  Settings, HelpCircle, User, LogOut, ChevronDown
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../../../providers/AuthProvider'
import { softSpring, useReducedMotionPref } from '../../../shared/motion'
import ThemeToggle from '../ThemeToggle'
import SettingsModal from '../SettingsModal'
import CommandPalette from '../CommandPalette'
import HelpCenterModal from '../HelpCenterModal'

const MotionVStack = motion.create(VStack)

const PAGE_TITLES = {
  '/admin/dashboard': { title: 'Admin Dashboard',      subtitle: 'System overview & user management' },
  '/admin/panel':     { title: 'User Management',       subtitle: 'Manage user access & permissions' },
  '/dashboard':       { title: 'Patient Dashboard',     subtitle: 'Patient overview & quick health insights' },
  '/analysis':        { title: 'Patient Assessment',    subtitle: 'Step-by-step patient diagnostic testing' },
  '/patients':        { title: 'Patient List',          subtitle: 'All patient records & test history' },
  '/results':         { title: 'Diagnostic Report',     subtitle: 'Detailed test results & recommendations' },
  '/history':         { title: 'Health History',        subtitle: 'Patient test history over time' },
}

/** Top bar rendered inside the authenticated layout shell. */
export default function TopBar({ onMenuClick, headerRef }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, isAdmin, logout } = useAuth()
  const reduced = useReducedMotionPref()

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const profileRef = useRef(null)

  const pageKey = Object.keys(PAGE_TITLES).find(k => pathname.startsWith(k)) || '/dashboard'
  const { title, subtitle } = PAGE_TITLES[pageKey]

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setPaletteOpen(o => !o)
      }
      if (e.key === '?' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault()
        setHelpOpen(o => !o)
      }
      if (e.key === 'Escape') setProfileOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <>
      <HStack
        ref={headerRef}
        as="header"
        hAlign="between"
        padding={4}
        data-scrolled="false"
        className="surface-glass hairline-highlight sticky top-0 z-20 h-16 flex-shrink-0 border-b border-border px-4 sm:px-6"
      >
        {/* Breadcrumb */}
        <HStack gap={3} className="min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open mobile navigation menu"
            className="tactile-control flex h-9 w-9 min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-surface-secondary text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent lg:hidden"
          >
            <Menu size={20} />
          </button>

          <VStack gap={0} className="min-w-0">
            <HStack gap={2} className="text-sm">
              <Text className="tracking-tight text-muted">
                {pathname.startsWith('/admin') ? 'Admin' : 'Clinic'}
              </Text>
              <Text className="font-mono text-xs text-subtle">/</Text>
              <Text className="truncate font-medium tracking-tight text-accent">{title}</Text>
            </HStack>
            <Text className="mt-0.5 hidden truncate text-xs text-muted sm:block">{subtitle}</Text>
          </VStack>
        </HStack>

        {/* Actions */}
        <HStack gap={2} className="shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            data-tour="command-palette"
            title="Search patients, navigate (Ctrl+K)"
            aria-label="Open command palette"
            className="tactile-control hidden h-9 items-center gap-2 rounded-lg border border-border bg-surface-secondary pl-3 pr-2 text-subtle transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent sm:flex"
          >
            <Search size={14} />
            <Text className="text-xs">Search…</Text>
            <kbd className="ml-2 rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-xs text-subtle">
              {navigator.platform?.toLowerCase().includes('mac') ? '⌘' : 'Ctrl'} K
            </kbd>
          </button>

          {isAdmin && (
            <HStack gap={1.5} padding={2} className="hidden rounded-full border border-accent/20 bg-accent-muted text-accent md:flex">
              <Shield size={13} />
              <Text className="text-xs font-medium">Admin</Text>
            </HStack>
          )}

          <ThemeToggle compact className="tactile-control bg-surface-secondary hover:bg-hover" />

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="System Settings"
            aria-label="System Settings"
            className="tactile-control flex h-9 w-9 min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-surface-secondary text-muted transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Settings size={16} />
          </button>

          <HStack ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen(o => !o)}
              aria-label="User account menu"
              aria-expanded={profileOpen}
              className="tactile-control flex min-h-9 items-center gap-1.5 rounded-lg border border-transparent p-1 transition-colors hover:border-border hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent"
            >
              <VStack className="h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                {(user?.full_name || user?.username || 'U')[0].toUpperCase()}
              </VStack>
              <ChevronDown size={14} className="hidden text-subtle sm:block" />
            </button>

            <AnimatePresence>
              {profileOpen && (
                <MotionVStack
                  gap={0}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={reduced ? { duration: 0 } : softSpring}
                  className="surface-glass absolute right-0 top-full z-50 mt-2 w-56 rounded-lg border border-border p-1.5"
                >
                  <VStack gap={0} padding={2} className="border-b border-border">
                    <Text className="truncate text-sm font-medium text-foreground">
                      {user?.full_name || user?.username || 'User'}
                    </Text>
                    <Text className="truncate text-xs text-muted">{user?.email || '—'}</Text>
                  </VStack>

                  <VStack gap={0.5} padding={1}>
                    {isAdmin && (
                      <HStack
                        as="button"
                        type="button"
                        gap={2}
                        padding={2}
                        onClick={() => {
                          setProfileOpen(false)
                          navigate(pathname.startsWith('/admin') ? '/dashboard' : '/admin/dashboard')
                        }}
                        className="min-h-8 w-full rounded-md text-left text-foreground transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <Shield size={14} className="text-accent" />
                        <Text className="text-xs">{pathname.startsWith('/admin') ? 'Clinical Workspace' : 'Admin Console'}</Text>
                      </HStack>
                    )}
                    <HStack as="button" type="button" gap={2} padding={2} onClick={() => { setProfileOpen(false); navigate('/') }} className="min-h-8 w-full rounded-md text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent">
                      <User size={14} className="text-muted" />
                      <Text className="text-xs">Landing Page</Text>
                    </HStack>
                    <HStack as="button" type="button" gap={2} padding={2} onClick={() => { setProfileOpen(false); setSettingsOpen(true) }} className="min-h-8 w-full rounded-md text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent">
                      <Settings size={14} className="text-muted" />
                      <Text className="text-xs">Profile & Settings</Text>
                    </HStack>
                    <HStack as="button" type="button" gap={2} padding={2} onClick={() => { setProfileOpen(false); setHelpOpen(true) }} className="min-h-8 w-full rounded-md text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent">
                      <HelpCircle size={14} className="text-muted" />
                      <Text className="text-xs">Help & Documentation</Text>
                    </HStack>
                  </VStack>

                  <VStack gap={0} padding={1} className="border-t border-border">
                    <HStack as="button" type="button" gap={2} padding={2} onClick={() => { setProfileOpen(false); logout(); navigate('/login') }} className="min-h-8 w-full rounded-md text-left font-medium text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-danger">
                      <LogOut size={14} />
                      <Text className="text-xs">Log Out</Text>
                    </HStack>
                  </VStack>
                </MotionVStack>
              )}
            </AnimatePresence>
          </HStack>
        </HStack>
      </HStack>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <HelpCenterModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  )
}

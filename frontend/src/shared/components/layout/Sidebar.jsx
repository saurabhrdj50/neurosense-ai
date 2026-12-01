import React from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, Brain, Users, LogOut,
  ChevronLeft, Activity, Shield, ClipboardList, UserCog, FileText,
} from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../../../providers/AuthProvider'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionHStack = motion.create(HStack)

const DOCTOR_NAV_ITEMS = [
  { to: '/dashboard',   icon: LayoutDashboard, label: 'Overview' },
  { to: '/patients',    icon: Users,           label: 'Patients' },
  { to: '/assessments', icon: ClipboardList,   label: 'Assessments' },
]

const ADMIN_NAV_ITEMS = [
  { to: '/admin/dashboard',            icon: LayoutDashboard, label: 'Overview', section: 'Workspace' },
  { to: '/admin/panel?tab=doctors',    icon: UserCog,          label: 'People & Access', section: 'Management' },
  { to: '/admin/panel?tab=analyses',   icon: FileText,         label: 'Clinical Activity', section: 'Management' },
  { to: '/admin/panel?tab=audit',      icon: Shield,           label: 'Audit & System', section: 'Governance' },
]

/** Clinical Sidebar navigation panel. */
export default function Sidebar({ open, onToggle, isMobile = false }) {
  const { logout, user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const reduced = useReducedMotionPref()
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : DOCTOR_NAV_ITEMS

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <motion.aside
      animate={{ width: open || isMobile ? 250 : 64 }}
      transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
      className="relative flex h-full flex-shrink-0 select-none flex-col overflow-hidden border-r border-border bg-shell text-foreground z-30"
      aria-label="Primary sidebar"
    >
      {/* Brand */}
      <HStack gap={3} padding={4} className="h-16 min-h-16">
        <button
          type="button"
          onClick={() => navigate('/')}
          title="Go to NeuroSense AI Landing Page"
          className="flex min-w-0 items-center gap-3 text-left rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <VStack className="h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Activity size={18} strokeWidth={2.2} />
          </VStack>
          <AnimatePresence>
            {open && (
              <MotionHStack
                gap={0}
                initial={reduced ? false : { opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: reduced ? 0 : 0.16, ease: 'easeOut' }}
                className="min-w-0"
              >
                <VStack gap={0} className="min-w-0">
                  <Text weight="semibold" className="truncate text-base tracking-tight text-foreground">
                    NeuroSense AI
                  </Text>
                  <Text className="truncate font-mono text-xs uppercase tracking-widest text-accent">
                    Clinical Precision
                  </Text>
                </VStack>
              </MotionHStack>
            )}
          </AnimatePresence>
        </button>
      </HStack>

      {/* Collapse toggle */}
      {!isMobile && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
          className="tactile-control absolute top-16 -right-3 z-50 hidden h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent lg:flex"
        >
          <ChevronLeft size={12} className={open ? 'transition-transform duration-200' : 'rotate-180 transition-transform duration-200'} />
        </button>
      )}

      {/* Quiet system status */}
      <HStack padding={3} className="my-2">
        <HStack
          gap={2}
          padding={2}
          className={`rounded-lg border border-accent/20 bg-accent/10 ${open ? '' : 'justify-center'}`}
        >
          <VStack className="h-2 w-2 flex-shrink-0 rounded-full bg-accent animate-pulse" />
          {open && (
            <Text className="whitespace-nowrap font-mono text-xs uppercase tracking-widest text-accent">
              System Active
            </Text>
          )}
        </HStack>
      </HStack>

      {/* Navigation */}
      <VStack as="nav" gap={1.5} padding={2} className="mt-2 flex-1" aria-label="Primary navigation" data-tour="sidebar-nav">
        {open && (
          <Text className="px-2.5 pb-1.5 pt-2 text-xs font-semibold uppercase tracking-widest text-muted">
            {isAdmin ? 'Administration' : 'Clinical workspace'}
          </Text>
        )}
        {navItems.map(({ to, icon: Icon, label, section }) => (
          <React.Fragment key={to}>
            {isAdmin && open && section && (
              <Text className="px-2.5 pt-2 text-[10px] font-semibold uppercase tracking-widest text-subtle">{section}</Text>
            )}
            <NavLink to={to} title={!open ? label : undefined}>
              {({ isActive }) => {
                const active = to.includes('?') ? `${pathname}${search}` === to : isActive
                return (
                  <HStack
                    gap={3}
                    padding={3}
                    className={`relative min-h-12 rounded-lg border transition-colors duration-150 ${
                      open ? '' : 'justify-center'
                    } ${
                      active
                        ? 'border-accent/30 bg-accent-muted text-foreground shadow-sm'
                        : 'border-transparent text-muted hover:bg-hover hover:text-foreground'
                    }`}
                  >
                    {active && !reduced && (
                      <motion.span
                        layoutId="sidebar-active-indicator"
                        className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      />
                    )}
                    {active && (
                      <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent" aria-hidden="true" />
                    )}
                    <Icon size={19} className={`flex-shrink-0 ${active ? 'text-accent' : 'text-muted'}`} />
                    {open && <Text className="truncate text-sm font-medium">{label}</Text>}
                  </HStack>
                )
              }}
            </NavLink>
          </React.Fragment>
        ))}
        {!isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/analysis')}
            className={`mt-3 flex min-h-11 items-center gap-3 rounded-lg bg-primary px-3 text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${open ? '' : 'justify-center'}`}
            aria-label="Start a new assessment"
          >
            <Brain size={19} aria-hidden="true" />
            {open && <Text className="text-sm font-semibold">New assessment</Text>}
          </button>
        )}
      </VStack>

      {/* User footer */}
      <VStack gap={2} padding={2} className="border-t border-border bg-surface-secondary/40">
        {open ? (
          <HStack gap={2} padding={2} className="rounded-lg border border-border bg-card">
            <VStack className="h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
              {(user?.full_name || user?.username || 'U')[0].toUpperCase()}
            </VStack>
            <VStack gap={0} className="min-w-0 flex-1">
              <Text className="truncate text-sm font-medium text-foreground">
                {user?.full_name || user?.username}
              </Text>
              <Text className="truncate text-xs capitalize text-muted">
                {user?.role || 'Clinician'}
              </Text>
            </VStack>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-subtle transition-colors hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-danger"
            >
              <LogOut size={15} />
            </button>
          </HStack>
        ) : (
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="flex w-full items-center justify-center rounded-lg p-2 text-subtle transition-colors hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-danger"
          >
            <LogOut size={18} />
          </button>
        )}
      </VStack>
    </motion.aside>
  )
}

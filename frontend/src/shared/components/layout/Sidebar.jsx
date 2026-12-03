import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, Brain, Users, FileText,
  ChevronLeft, Activity, Shield, KeyRound,
} from 'lucide-react'
import { useAuth } from '../../../providers/AuthProvider'

/* ── Nav items ────────────────────────────────────────────────────────────── */
const DOCTOR_NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Clinical Overview' },
  { to: '/patients',  icon: Users,           label: 'Patients' },
  { to: '/results',   icon: FileText,        label: 'Diagnostic Reports' },
]

const ADMIN_NAV_ITEMS = [
  { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Admin Dashboard' },
  { to: '/admin/panel',     icon: Shield,          label: 'Management' },
  { to: '/admin/env',       icon: KeyRound,        label: 'Env & API Keys' },
]

/**
 * Clinical Sidebar navigation panel.
 */
export default function Sidebar({ open, onToggle, isMobile = false }) {
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : DOCTOR_NAV_ITEMS

  return (
    <motion.aside
      animate={{ width: open ? 250 : 64 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className={`relative flex flex-col h-full flex-shrink-0 overflow-hidden select-none bg-shell border-r border-border text-foreground z-30 ${
        isMobile ? 'w-[250px]' : ''
      }`}
    >
      {/* ── Brand Header ────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4" style={{ minHeight: 60 }}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0 shadow-2xs">
            <Activity size={18} strokeWidth={2.5} />
          </div>

          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.1 }}
                className="min-w-0"
              >
                <div className="font-extrabold text-base text-foreground tracking-tight leading-tight truncate">
                  NeuroSense AI
                </div>
                <div className="text-xs text-foreground-muted font-semibold truncate">
                  Clinical System
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Collapse Toggle (Desktop only) ─────────────────────────────── */}
      {!isMobile && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
          className="absolute top-[68px] -right-3 w-6 h-6 rounded-full hidden lg:flex items-center justify-center cursor-pointer z-50 bg-card border border-border text-muted hover:text-foreground shadow-2xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ChevronLeft size={12} className={open ? 'transition-transform duration-200' : 'rotate-180 transition-transform duration-200'} />
        </button>
      )}

      {/* ── Nav items ─────────────────────────────────────────────────── */}
      <nav className="flex-1 px-2.5 space-y-1 mt-3" role="navigation" aria-label="Primary navigation" data-tour="sidebar-nav">
        {open && (
          <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-foreground-subtle">
            {isAdmin ? 'Admin System' : 'Clinical Workspace'}
          </div>
        )}
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} title={!open ? label : undefined}>
            {({ isActive }) => (
              <div
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-150 relative min-h-[42px] ${
                  open ? '' : 'justify-center'
                } ${
                  isActive
                    ? 'text-primary font-semibold'
                    : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground font-medium'
                }`}
              >
                {isActive && (
                  <>
                    {/* Sliding active pill — glides between nav items */}
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', damping: 30, stiffness: 420 }}
                      className="absolute inset-0 rounded-xl bg-primary/10"
                      aria-hidden="true"
                    />
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-primary" aria-hidden="true" />
                  </>
                )}
                <Icon size={18} className={`relative z-1 shrink-0 transition-transform duration-150 ${isActive ? 'text-primary scale-105' : 'text-foreground-muted'}`} />
                {open && (
                  <span className="relative z-1 text-sm font-semibold whitespace-nowrap truncate">{label}</span>
                )}
              </div>
            )}
          </NavLink>
        ))}

        {!isAdmin && (
          <div className="pt-3">
            <button
              type="button"
              onClick={() => navigate('/analysis')}
              title={!open ? 'New Assessment' : undefined}
              aria-label="Start new assessment"
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-sm shadow-xs transition-colors cursor-pointer min-h-[42px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
                open ? '' : 'justify-center'
              }`}
            >
              <Brain size={18} className="shrink-0" aria-hidden="true" />
              {open && <span className="whitespace-nowrap truncate">New Assessment</span>}
            </button>
          </div>
        )}
      </nav>

      {/* ── Clinician Footer ─────────────────────────────────────────────── */}
      <div className="p-2.5 border-t border-border bg-surface-secondary/40">
        {open ? (
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border/80 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-sm font-extrabold shrink-0 shadow-xs">
              {(user?.full_name || user?.username || 'U')[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                {user?.full_name || user?.username}
              </p>
              <p className="text-xs text-foreground-muted capitalize truncate font-medium">
                {user?.institution || user?.role || 'Clinician'}
              </p>
            </div>
          </div>
        ) : (
          <div
            title={user?.full_name || user?.username || 'Clinician'}
            className="w-8 h-8 mx-auto rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-sm font-extrabold shadow-xs"
          >
            {(user?.full_name || user?.username || 'U')[0].toUpperCase()}
          </div>
        )}
      </div>
    </motion.aside>
  )
}

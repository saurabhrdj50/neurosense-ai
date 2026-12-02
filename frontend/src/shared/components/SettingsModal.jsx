import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Sun, Moon, User, SlidersHorizontal } from 'lucide-react'
import { useTheme } from '../../providers/ThemeProvider'
import { useAuth } from '../../providers/AuthProvider'

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'display', label: 'Display', icon: SlidersHorizontal },
]

export default function SettingsModal({ isOpen, onClose }) {
  const { theme, setTheme, fontSize, setFontSize } = useTheme()
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('profile')

  if (!isOpen) return null

  const displayName = user?.full_name || user?.username || 'Clinician'
  const roleLabel = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'Doctor'
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U'

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.16 }}
          className="w-full max-w-xl bg-card border border-border rounded-3xl shadow-2xl text-foreground flex flex-col overflow-hidden font-sans"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-secondary/40">
            <div className="flex items-center gap-4">
              <h2 className="text-base font-bold tracking-tight text-foreground font-heading">
                Profile & Settings
              </h2>
              <div className="inline-flex items-center p-0.5 rounded-xl bg-surface-secondary border border-border">
                {TABS.map((tab) => {
                  const Icon = tab.icon
                  const active = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings dialog"
              className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-5">
            {activeTab === 'profile' && (
              <div className="space-y-4">
                <div className="flex items-center gap-4 pb-4 border-b border-border">
                  <div className="w-14 h-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center text-lg font-extrabold shadow-xs shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-foreground truncate">{displayName}</h3>
                    <p className="text-xs font-semibold text-foreground-muted">{roleLabel}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-surface-secondary/50 border border-border">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted block">
                      Email
                    </span>
                    <span className="font-semibold text-foreground mt-0.5 block truncate">
                      {user?.email || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-secondary/50 border border-border">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted block">
                      Role
                    </span>
                    <span className="font-semibold text-foreground mt-0.5 block">{roleLabel}</span>
                  </div>
                  {user?.institution && (
                    <div className="p-3 rounded-xl bg-surface-secondary/50 border border-border sm:col-span-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted block">
                        Hospital / Institution
                      </span>
                      <span className="font-semibold text-foreground mt-0.5 block truncate">
                        {user.institution}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'display' && (
              <div className="space-y-5">
                {/* Theme */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-foreground-muted block">
                    Theme
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                    ].map((opt) => {
                      const Icon = opt.icon
                      const active = theme === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTheme(opt.id)}
                          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                              : 'border-border bg-surface-secondary/50 text-foreground-muted hover:text-foreground'
                          }`}
                        >
                          <Icon size={15} aria-hidden="true" />
                          <span>{opt.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Text Size */}
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-foreground-muted block">
                    Text Size
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: 'compact', label: 'Compact' },
                      { id: 'comfortable', label: 'Comfortable' },
                      { id: 'large', label: 'Large' },
                    ].map((item) => {
                      const active = fontSize === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setFontSize(item.id)}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                              : 'border-border bg-surface-secondary/50 text-foreground-muted hover:text-foreground'
                          }`}
                        >
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-border flex justify-end bg-surface-secondary/40">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary-hover transition-colors shadow-xs cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}

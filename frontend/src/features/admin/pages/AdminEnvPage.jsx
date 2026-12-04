import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import Card from '../../../shared/components/ui/Card'
import Badge from '../../../shared/components/ui/Badge'
import Modal from '../../../shared/components/ui/Modal'
import ConfirmModal from '../../../shared/components/ui/ConfirmModal'
import { adminApi } from '../api/adminApi'

const KEY_REGEX = /^[A-Z][A-Z0-9_]{1,63}$/
const CATEGORIES = ['All', 'AI & Speech', 'Email & Verification', 'Runtime', 'Custom', 'Protected']

export default function AdminEnvPage() {
  const [loading, setLoading] = useState(true)
  const [envFile, setEnvFile] = useState('.env')
  const [variables, setVariables] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')

  const [editingItem, setEditingItem] = useState(null) // { key, value, isNew, isSecret }
  const [showDraftValue, setShowDraftValue] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testingGroq, setTestingGroq] = useState(false)
  const [testingSmtp, setTestingSmtp] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [pendingRestart, setPendingRestart] = useState(false)
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const pollTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    }
  }, [])

  const loadEnv = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    try {
      const res = await adminApi.getEnvVars()
      setEnvFile(res.env_file || '.env')
      setVariables(res.variables || [])
    } catch (err) {
      toast.error(err?.message || 'Failed to load environment settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadEnv()
  }, [loadEnv])

  const stats = useMemo(() => {
    const total = variables.length
    const configured = variables.filter((v) => v.is_set).length
    const live = variables.filter((v) => v.hot_reload).length
    const locked = variables.filter((v) => v.is_protected).length
    return { total, configured, live, locked }
  }, [variables])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return variables.filter((item) => {
      if (category !== 'All' && item.category !== category) return false
      if (!q) return true
      return (
        item.key.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q)
      )
    })
  }, [variables, category, search])

  const openAddModal = () => {
    setShowDraftValue(false)
    setEditingItem({ key: '', value: '', isNew: true, isSecret: true })
  }

  const openEditModal = (item) => {
    setShowDraftValue(false)
    setEditingItem({
      key: item.key,
      value: item.is_secret ? '' : (item.value || ''),
      isNew: false,
      isSecret: item.is_secret,
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!editingItem) return
    const cleanKey = editingItem.key.trim().toUpperCase()
    if (!KEY_REGEX.test(cleanKey)) {
      toast.error('Key must be 2–64 uppercase letters, numbers, or underscores (e.g. GROQ_API_KEY).')
      return
    }
    if (!editingItem.value) {
      toast.error('Please enter a value.')
      return
    }

    setSaving(true)
    try {
      const res = await adminApi.upsertEnvVar(cleanKey, editingItem.value)
      toast.success(
        res.hot_reload
          ? `${cleanKey} saved and applied live.`
          : `${cleanKey} saved to ${envFile}. Restart server to apply.`
      )
      if (!res.hot_reload) setPendingRestart(true)
      setEditingItem(null)
      await loadEnv({ silent: true })
    } catch (err) {
      toast.error(err?.message || 'Failed to save environment variable')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await adminApi.deleteEnvVar(deleteTarget.key)
      toast.success(`Removed ${deleteTarget.key} from ${envFile}`)
      if (!deleteTarget.hot_reload) setPendingRestart(true)
      setDeleteTarget(null)
      await loadEnv({ silent: true })
    } catch (err) {
      toast.error(err?.message || 'Failed to delete environment variable')
    } finally {
      setDeleting(false)
    }
  }

  const handleTestGroq = async () => {
    setTestingGroq(true)
    try {
      const res = await adminApi.testGroqKey()
      if (res.valid) toast.success(res.message || 'Groq API key is valid')
      else toast.error(res.message || 'Groq API key check failed')
    } catch (err) {
      toast.error(err?.message || 'Failed to test Groq API key')
    } finally {
      setTestingGroq(false)
    }
  }

  const handleTestSmtp = async () => {
    setTestingSmtp(true)
    try {
      const res = await adminApi.testSmtp()
      if (res.valid) toast.success(res.message || 'SMTP connection successful')
      else toast.error(res.message || 'SMTP connection failed')
    } catch (err) {
      toast.error(err?.message || 'Failed to test SMTP connection')
    } finally {
      setTestingSmtp(false)
    }
  }

  const pollUntilHealthy = useCallback((attempt = 0) => {
    const MAX_ATTEMPTS = 40
    pollTimerRef.current = setTimeout(async () => {
      try {
        await adminApi.getHealth()
        setRestarting(false)
        setPendingRestart(false)
        toast.success('API server is back online!')
        loadEnv({ silent: true })
      } catch {
        if (attempt + 1 < MAX_ATTEMPTS) {
          pollUntilHealthy(attempt + 1)
        } else {
          setRestarting(false)
          toast.error('Server is taking longer than expected to restart. Please refresh or check container logs.')
        }
      }
    }, attempt === 0 ? 2000 : 1500)
  }, [loadEnv])

  const handleRestartServer = async () => {
    setConfirmRestartOpen(false)
    setRestarting(true)
    try {
      await adminApi.restartServer()
      toast.loading('Restarting API server...', { id: 'server-restart', duration: 2500 })
      pollUntilHealthy(0)
    } catch (err) {
      setRestarting(false)
      toast.error(err?.message || 'Failed to initiate server restart')
    }
  }

  return (
    <div className="w-full space-y-5 font-sans">
      {/* Page Header */}
      <Card className="p-5 rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-subtle border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <KeyRound size={20} aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-foreground font-heading">
                Environment &amp; API Keys ({envFile})
              </h1>
              <p className="text-xs text-foreground-muted mt-0.5">
                Manage API keys, Gmail SMTP verification, and runtime settings. Secrets are write-only and never sent back to the browser.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmRestartOpen(true)}
              disabled={restarting}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors disabled:opacity-50 ${
                pendingRestart
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
                  : 'border-border bg-surface hover:bg-surface-hover text-foreground'
              }`}
              title="Gracefully restart the API container to apply non-hot-reload environment changes"
            >
              <RotateCcw size={13} className={restarting ? 'animate-spin' : ''} />
              {restarting ? 'Restarting...' : pendingRestart ? 'Restart Required' : 'Restart Server'}
            </button>
            <button
              type="button"
              onClick={loadEnv}
              disabled={loading || restarting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-border bg-surface hover:bg-surface-hover text-foreground transition-colors"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openAddModal}
              disabled={restarting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              <Plus size={14} />
              Add Variable
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-border">
          <div className="rounded-xl bg-surface-secondary/50 border border-border p-3">
            <span className="text-[11px] font-bold text-foreground-muted uppercase">Total Keys</span>
            <p className="text-xl font-extrabold font-mono text-foreground mt-0.5">{stats.total}</p>
          </div>
          <div className="rounded-xl bg-surface-secondary/50 border border-border p-3">
            <span className="text-[11px] font-bold text-foreground-muted uppercase">Configured</span>
            <p className="text-xl font-extrabold font-mono text-emerald-500 mt-0.5">{stats.configured}</p>
          </div>
          <div className="rounded-xl bg-surface-secondary/50 border border-border p-3">
            <span className="text-[11px] font-bold text-foreground-muted uppercase">Live Hot-Reload</span>
            <p className="text-xl font-extrabold font-mono text-primary mt-0.5">{stats.live}</p>
          </div>
          <div className="rounded-xl bg-surface-secondary/50 border border-border p-3">
            <span className="text-[11px] font-bold text-foreground-muted uppercase">Protected</span>
            <p className="text-xl font-extrabold font-mono text-amber-500 mt-0.5">{stats.locked}</p>
          </div>
        </div>
      </Card>

      {/* Quick Integration & Setup Guides */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-foreground">
              <Mic size={14} className="text-primary" /> Groq Whisper Multi-Key Failover
            </span>
            <button
              type="button"
              onClick={handleTestGroq}
              disabled={testingGroq}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 hover:bg-indigo-500/20"
            >
              <Zap size={11} />
              {testingGroq ? 'Testing...' : 'Test All Groq Keys'}
            </button>
          </div>
          <p className="text-xs text-foreground-muted leading-relaxed">
            Set <span className="font-mono text-foreground">GROQ_API_KEY</span>, <span className="font-mono text-foreground">GROQ_API_KEY_2</span>, or <span className="font-mono text-foreground">GROQ_API_KEY_3</span> (keys from <span className="font-mono">console.groq.com/keys</span>). Requests rotate round-robin and auto-failover with smart cooldowns.
          </p>
        </Card>

        <Card className="p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-foreground">
              <Mail size={14} className="text-primary" /> Gmail SMTP Email Verification
            </span>
            <button
              type="button"
              onClick={handleTestSmtp}
              disabled={testingSmtp}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 hover:bg-indigo-500/20"
            >
              <Zap size={11} />
              {testingSmtp ? 'Testing...' : 'Test SMTP'}
            </button>
          </div>
          <p className="text-xs text-foreground-muted leading-relaxed">
            Set <span className="font-mono text-foreground">SMTP_USER</span> to your plain Gmail address, <span className="font-mono text-foreground">SMTP_PASSWORD</span> to your 16-char Google App Password (<span className="font-mono">myaccount.google.com/apppasswords</span>), and <span className="font-mono text-foreground">MAIL_FROM</span> to <span className="font-mono">NeuroSense AI &lt;you@gmail.com&gt;</span>.
          </p>
        </Card>
      </div>

      {/* Security Notice + Search & Category Filter */}
      <Card className="p-4 rounded-2xl space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  category === cat
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface-secondary/50 border-border text-foreground-muted hover:text-foreground'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search key or description..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2 text-xs text-foreground-muted">
          <ShieldCheck size={15} className="text-emerald-500 shrink-0" />
          <span>
            Critical infrastructure keys (<span className="font-mono text-foreground">SECRET_KEY</span>, <span className="font-mono text-foreground">DATABASE_URL</span>, <span className="font-mono text-foreground">ADMIN_PASSWORD</span>) are locked against web edits. All edits are audit-logged without recording secret values.
          </span>
        </div>
      </Card>

      {/* Variables Table */}
      <Card className="rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-surface-secondary/70 border-b border-border text-foreground-muted uppercase tracking-wider font-extrabold">
              <tr>
                <th className="py-3 px-4">Key</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Value / Status</th>
                <th className="py-3 px-4">Apply Mode</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((item) => (
                <tr key={item.key} className="hover:bg-surface-hover/50 transition-colors">
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex items-center gap-1.5 font-mono font-bold text-foreground">
                      {item.is_protected && <Lock size={12} className="text-amber-500 shrink-0" />}
                      {item.key}
                    </div>
                    <p className="text-[11px] text-foreground-muted mt-0.5 max-w-md">
                      {item.description}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <Badge variant={item.is_protected ? 'warning' : 'neutral'}>
                      {item.category}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 align-top font-mono">
                    {item.is_set ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 size={11} />
                        {item.masked_value}
                      </span>
                    ) : (
                      <span className="text-foreground-subtle italic">Not set</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <Badge variant={item.hot_reload ? 'success' : 'info'}>
                      {item.hot_reload ? 'Live (No Restart)' : 'Restart Needed'}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 align-top text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {(item.key === 'GROQ_API_KEY' || item.key === 'GROQ_API_KEYS' || item.key.startsWith('GROQ_API_KEY_')) && item.is_set && (
                        <button
                          type="button"
                          onClick={handleTestGroq}
                          disabled={testingGroq}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 hover:bg-indigo-500/20"
                        >
                          <Zap size={11} />
                          {testingGroq ? 'Testing...' : 'Test'}
                        </button>
                      )}
                      {item.key === 'SMTP_PASSWORD' && item.is_set && (
                        <button
                          type="button"
                          onClick={handleTestSmtp}
                          disabled={testingSmtp}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 hover:bg-indigo-500/20"
                        >
                          <Zap size={11} />
                          {testingSmtp ? 'Testing...' : 'Test'}
                        </button>
                      )}
                      {!item.is_protected && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-border bg-surface hover:bg-surface-hover text-foreground"
                          >
                            <Edit3 size={11} />
                            {item.is_set ? 'Edit' : 'Set'}
                          </button>
                          {item.in_env_file && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20 hover:bg-rose-500/20"
                            >
                              <Trash2 size={11} />
                              Delete
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-foreground-muted">
                    No matching environment variables found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        open={editingItem !== null}
        onClose={() => setEditingItem(null)}
        title={editingItem?.isNew ? 'Add Environment Variable' : `Update ${editingItem?.key}`}
      >
        {editingItem && (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                Variable Name
              </label>
              <input
                type="text"
                value={editingItem.key}
                disabled={!editingItem.isNew}
                onChange={(e) =>
                  setEditingItem((prev) => ({ ...prev, key: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. GROQ_API_KEY"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs font-mono text-foreground disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground mb-1">
                {editingItem.isSecret ? 'New Secret Value (never shown after saving)' : 'Value'}
              </label>
              <div className="relative">
                <input
                  type={editingItem.isSecret && !showDraftValue ? 'password' : 'text'}
                  value={editingItem.value}
                  onChange={(e) =>
                    setEditingItem((prev) => ({ ...prev, value: e.target.value }))
                  }
                  placeholder={editingItem.isSecret ? 'Paste new key or secret...' : 'Enter value...'}
                  className="w-full rounded-xl border border-border bg-surface pl-3 pr-9 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
                {editingItem.isSecret && (
                  <button
                    type="button"
                    onClick={() => setShowDraftValue((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                    aria-label={showDraftValue ? 'Hide value' : 'Show value'}
                  >
                    {showDraftValue ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border border-border text-foreground-muted hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Variable'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmModal
        open={deleteTarget !== null}
        title={`Delete ${deleteTarget?.key}?`}
        message={`This will remove ${deleteTarget?.key} from ${envFile} and clear it from the running process environment.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Key'}
        confirmVariant="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Restart Server Confirmation */}
      <ConfirmModal
        open={confirmRestartOpen}
        title="Restart API Server?"
        message="This gracefully restarts the backend container so environment changes take effect. Active analyses will be interrupted; the dashboard will reconnect automatically within a few seconds."
        confirmLabel={restarting ? 'Restarting...' : 'Restart Server'}
        confirmVariant="danger"
        onConfirm={handleRestartServer}
        onClose={() => setConfirmRestartOpen(false)}
      />
    </div>
  )
}


import React, { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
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

export default function EnvManagerTab() {
  const [loading, setLoading] = useState(true)
  const [envFile, setEnvFile] = useState('.env')
  const [variables, setVariables] = useState([])
  const [editingItem, setEditingItem] = useState(null) // { key, value, isNew, isSecret }
  const [showDraftValue, setShowDraftValue] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testingGroq, setTestingGroq] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadEnv = useCallback(async () => {
    setLoading(true)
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
          : `${cleanKey} saved to ${envFile}. Restart backend to apply.`
      )
      setEditingItem(null)
      await loadEnv()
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
      setDeleteTarget(null)
      await loadEnv()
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
      if (res.valid) {
        toast.success(res.message || 'Groq API key is valid')
      } else {
        toast.error(res.message || 'Groq API key check failed')
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to test Groq API key')
    } finally {
      setTestingGroq(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Security & Header Card */}
      <Card className="p-5 rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-subtle border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <KeyRound size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-foreground font-heading">
                Environment &amp; API Keys ({envFile})
              </h2>
              <p className="text-xs text-foreground-muted mt-0.5">
                Write-only secret storage: API keys are masked in responses, protected system keys are locked, and all changes are audit-logged.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadEnv}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-border bg-surface hover:bg-surface-hover text-foreground transition-colors"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-90 transition-opacity"
            >
              <Plus size={14} />
              Add Key
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 text-xs text-foreground-muted">
          <ShieldCheck size={15} className="text-emerald-500 shrink-0" />
          <span>
            Critical keys (<span className="font-mono text-foreground">SECRET_KEY</span>,{' '}
            <span className="font-mono text-foreground">DATABASE_URL</span>) are locked against web edits. Secret values are never sent back to the browser.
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
              {variables.map((item) => (
                <tr key={item.key} className="hover:bg-surface-hover/50 transition-colors">
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex items-center gap-1.5 font-mono font-bold text-foreground">
                      {item.is_protected && <Lock size={12} className="text-amber-500 shrink-0" />}
                      {item.key}
                    </div>
                    <p className="text-[11px] text-foreground-muted mt-0.5 max-w-sm">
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
                          title="Verify all configured Groq failover keys server-side"
                        >
                          <Zap size={11} />
                          {testingGroq ? 'Testing...' : 'Test All'}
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
              {!loading && variables.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-foreground-muted">
                    No environment variables found.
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
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}


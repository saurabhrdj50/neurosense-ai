import React, { useEffect, useState, useCallback } from 'react'
import {
  Users, UserCog, Brain, FileText, TrendingUp, Activity, RefreshCw,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import StatCard from '../../../shared/components/ui/StatCard'
import Badge from '../../../shared/components/ui/Badge'
import { useAuth } from '../../../providers/AuthProvider'
import { SectionSkeleton } from '../../../shared/components/ui/Skeleton'
import { adminApi } from '../api/adminApi'

const STAGE_BADGE_VARIANT = {
  'Cognitively Normal (CN)': 'success',
  'Mild Cognitive Impairment (MCI)': 'warning',
  "Alzheimer's Disease (AD)": 'danger',
  'Non-Demented':       'success',
  'Non Demented':       'success',
  'Very Mild Demented': 'purple',
  'Mild Demented':      'warning',
  'Moderate Demented':  'danger',
  'Normal':             'success',
  'Very Mild':          'purple',
  'Mild':               'warning',
  'Moderate':           'danger',
  'Severe':             'danger',
}

const STAGE_BAR_COLOR = {
  'Cognitively Normal (CN)': 'bg-emerald-500',
  'Mild Cognitive Impairment (MCI)': 'bg-amber-500',
  "Alzheimer's Disease (AD)": 'bg-red-500',
  'Non-Demented':       'bg-emerald-500',
  'Non Demented':       'bg-emerald-500',
  'Very Mild Demented': 'bg-violet-500',
  'Mild Demented':      'bg-amber-500',
  'Moderate Demented':  'bg-red-500',
  'Normal':             'bg-emerald-500',
  'Very Mild':          'bg-violet-500',
  'Mild':               'bg-amber-500',
  'Moderate':           'bg-orange-500',
  'Severe':             'bg-red-500',
}

function StageBar({ stage, count, total }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  const barColor = STAGE_BAR_COLOR[stage] ?? 'bg-primary'
  return (
    <div className="space-y-1.5 font-sans">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant={STAGE_BADGE_VARIANT[stage] ?? 'neutral'}>{stage}</Badge>
        </div>
        <span className="text-xs font-semibold text-foreground-muted">
          {count} <span className="font-normal text-foreground-subtle">({pct}%)</span>
        </span>
      </div>
      <div className="h-2 rounded-full overflow-hidden bg-surface-secondary border border-border" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${stage}: ${pct}%`}>
        <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function SystemStatusItem({ label, status, healthy }) {
  return (
    <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-surface-secondary border border-border font-sans">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <div
          className={`w-2 h-2 rounded-full ${healthy ? 'bg-emerald-500' : 'bg-amber-400'}`}
          aria-hidden="true"
        />
        <span className={`text-xs font-bold ${healthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
          {status}
        </span>
      </div>
    </div>
  )
}

export default function AdminDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({})
  const [systemStatus, setSystemStatus] = useState([])
  const [lastUpdated, setLastUpdated] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [dashData, healthData] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getHealth().catch(() => null),
      ])
      setStats(dashData)

      const services = []
      if (healthData) {
        services.push({
          label: 'FastAPI Server',
          status: healthData.status === 'healthy' ? 'Online' : healthData.status || 'Degraded',
          healthy: healthData.status === 'healthy',
        })
        const models = healthData.models || {}
        const mriLoaded = models['MRI Classification Model']?.loaded ?? true
        const speechLoaded = models['Speech NLP Classifier']?.loaded ?? true
        services.push({ label: 'ResNet-18 MRI Model', status: mriLoaded ? 'Loaded' : 'Offline', healthy: mriLoaded })
        services.push({ label: 'Speech NLP Classifier', status: speechLoaded ? 'Loaded' : 'Offline', healthy: speechLoaded })
        const dbStatus = healthData.services?.database || 'Connected'
        services.push({
          label: 'Database Engine',
          status: dbStatus === 'connected' ? 'Connected' : dbStatus,
          healthy: dbStatus === 'connected',
        })
      } else {
        services.push({ label: 'API Health Telemetry', status: 'Unavailable', healthy: false })
      }
      setSystemStatus(services)
      setLastUpdated(new Date())
    } catch {
      toast.error('Failed to load admin overview')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  if (loading) {
    return (
      <div className="w-full space-y-5">
        <SectionSkeleton rows={4} />
      </div>
    )
  }

  const totalAnalyses = stats.total_analyses || 0
  const stageDist = stats.stage_distribution || {}

  return (
    <div className="w-full space-y-5 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-subtle border border-primary/20 text-primary flex items-center justify-center font-bold">
            <Activity size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-foreground tracking-tight font-heading">Admin Dashboard</h1>
            <p className="text-xs font-medium text-foreground-muted mt-0.5 font-sans">
              {user?.full_name || user?.username}
              {lastUpdated && (
                <span className="ml-2 text-foreground-subtle">
                  · Updated {lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          aria-label="Refresh dashboard data"
          className="p-2.5 rounded-xl bg-surface border border-border text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin/panel?tab=doctors')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/admin/panel?tab=doctors') } }}
          className="cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <StatCard icon={Users} iconVariant="blue" label="Registered Users" value={stats.total_users || 0} />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin/panel?tab=doctors')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/admin/panel?tab=doctors') } }}
          className="cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <StatCard icon={UserCog} iconVariant="cyan" label="Active Clinicians" value={stats.total_doctors || 0} />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin/panel?tab=patients')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/admin/panel?tab=patients') } }}
          className="cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <StatCard icon={Brain} iconVariant="emerald" label="Patient Roster" value={stats.total_patients || 0} />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/admin/panel?tab=assessments')}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/admin/panel?tab=assessments') } }}
          className="cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <StatCard icon={FileText} iconVariant="amber" label="Executed Analyses" value={totalAnalyses} />
        </div>
      </div>

      {/* System Overview Grid */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Stage Distribution */}
        <div className="bg-surface border border-border rounded-2xl p-5 lg:col-span-2 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 pb-2 border-b border-border">
            <TrendingUp size={18} className="text-amber-500" aria-hidden="true" />
            <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-heading">Platform Stage Distribution</h2>
          </div>
          {Object.keys(stageDist).length === 0 ? (
            <p className="text-xs text-foreground-subtle text-center py-8 font-medium">No analysis telemetry recorded yet</p>
          ) : (
            <div className="space-y-4">
              {Object.entries(stageDist).map(([stage, count]) => (
                <StageBar key={stage} stage={stage} count={count} total={totalAnalyses} />
              ))}
            </div>
          )}
        </div>

        {/* System Telemetry */}
        <div className="bg-surface border border-border rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 pb-2 border-b border-border">
            <Activity size={18} className="text-emerald-500" aria-hidden="true" />
            <h2 className="text-sm font-bold text-foreground uppercase tracking-wider font-heading">System Telemetry</h2>
          </div>
          <div className="space-y-2.5">
            {systemStatus.map((item) => (
              <SystemStatusItem key={item.label} {...item} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

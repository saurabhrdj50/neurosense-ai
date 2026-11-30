import React, { Suspense, lazy } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { VStack } from '@astryxdesign/core/VStack'
import { useAuth } from '../providers/AuthProvider'
import { usePageTransition } from '../shared/motion'
import AppLayout from './AppLayout'
import PageLoader from '../shared/components/ui/PageLoader'
import ErrorBoundary from '../shared/components/common/ErrorBoundary'

const MotionVStack = motion.create(VStack)

const LandingPage     = lazy(() => import('../features/landing/LandingPage'))
const LoginPage       = lazy(() => import('../features/auth/LoginPage'))
const DashboardPage   = lazy(() => import('../features/dashboard/DashboardPage'))
const AssessmentsPage = lazy(() => import('../features/assessments/AssessmentsPage'))
const AnalysisPage    = lazy(() => import('../features/analysis/AnalysisPage'))
const PatientsPage    = lazy(() => import('../features/patients/pages/PatientsPage'))
const HistoryPage     = lazy(() => import('../features/history/HistoryPage'))
const ResultsPage     = lazy(() => import('../features/results/ResultsPage'))
const AdminDashboard  = lazy(() => import('../features/admin/pages/AdminDashboard'))
const AdminPanel      = lazy(() => import('../features/admin/pages/AdminPanel'))

function PageTransition({ children }) {
  const location = useLocation()
  const transition = usePageTransition()
  return (
    <AnimatePresence mode="wait">
      <MotionVStack
        key={location.pathname}
        gap={0}
        variants={transition}
        initial="initial"
        animate="animate"
        exit="exit"
        className="h-full w-full flex-1"
      >
        {children}
      </MotionVStack>
    </AnimatePresence>
  )
}

/**
 * Route-level crash recovery: keeps the app shell usable when any routed
 * analysis step throws instead of showing a white screen. Keyed by pathname
 * so navigating to another route automatically resets the boundary.
 */
function RouteErrorBoundary({ children }) {
  const location = useLocation()
  return (
    <ErrorBoundary
      key={location.pathname}
      title="This Page Encountered an Error"
      onReset={() => {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then((regs) => {
            regs.forEach((r) => r.unregister())
          })
        }
        if (typeof caches !== 'undefined') {
          caches.keys().then((keys) => {
            keys.forEach((k) => caches.delete(k))
          })
        }
        window.location.reload()
      }}
    >
      {children}
    </ErrorBoundary>
  )
}

function AdminRoute({ children }) {
  const { user, loading, isAdmin } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (!isAdmin) return <Navigate to="/dashboard" replace />
  return children
}

function ClinicianRoute({ children }) {
  const { user, loading, isAdmin } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (isAdmin) return <Navigate to="/admin/dashboard" replace />
  return children
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
        <Route path="/login" element={<PageTransition><LoginPage /></PageTransition>} />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <RouteErrorBoundary>
                <AppLayout />
              </RouteErrorBoundary>
            </AdminRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<PageTransition><AdminDashboard /></PageTransition>} />
          <Route path="panel" element={<PageTransition><AdminPanel /></PageTransition>} />
        </Route>
        <Route
          element={
            <ClinicianRoute>
              <RouteErrorBoundary>
                <AppLayout />
              </RouteErrorBoundary>
            </ClinicianRoute>
          }
        >
          <Route path="/dashboard" element={<PageTransition><DashboardPage /></PageTransition>} />
          <Route path="/analysis"  element={<PageTransition><AnalysisPage /></PageTransition>} />
          <Route path="/patients"  element={<PageTransition><PatientsPage /></PageTransition>} />
          <Route path="/assessments" element={<PageTransition><AssessmentsPage /></PageTransition>} />
          <Route path="/history/:patientId" element={<PageTransition><HistoryPage /></PageTransition>} />
          <Route path="/results"   element={<PageTransition><ResultsPage /></PageTransition>} />
          <Route path="/results/:sessionId" element={<PageTransition><ResultsPage /></PageTransition>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

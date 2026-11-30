import React, { useState, useEffect, useRef } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, X } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import Sidebar from '../shared/components/layout/Sidebar'
import TopBar from '../shared/components/layout/TopBar'
import OnboardingTour from '../shared/components/OnboardingTour'
import { useAuth } from '../providers/AuthProvider'
import { useDataSync } from '../shared/utils/dataSync'
import { useReducedMotionPref } from '../shared/motion'

const MotionVStack = motion.create(VStack)

const ONBOARDING_KEY = 'neurosense_onboarding_done'

const ROUTE_TITLES = {
  '/dashboard': 'Overview',
  '/patients': 'Patients',
  '/assessments': 'Assessments',
  '/analysis': 'New Assessment',
  '/results': 'Diagnostic Report',
  '/admin/dashboard': 'Admin Dashboard',
  '/admin/panel': 'Admin Panel',
  '/login': 'Sign In',
}

function routeTitleDefault() {
  if (window.location.pathname.startsWith('/history')) return 'Patient History'
  return 'Clinical Workspace'
}

/** AppLayout — Main dashboard shell wrapping all protected pages. */
export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const reduced = useReducedMotionPref()
  const headerRef = useRef(null)
  const mainRef = useRef(null)
  useDataSync()

  const navigate = useNavigate()
  const location = useLocation()
  const { isAdmin } = useAuth()

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileDrawerOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
    headerRef.current?.setAttribute('data-scrolled', 'false')
    window.scrollTo(0, 0)
    document.title = `${ROUTE_TITLES[location.pathname] || routeTitleDefault()} · NeuroSense AI`
  }, [location.pathname])

  /* Mirror the workstation scroll position into a data attribute so the shell
     header can gain depth without re-rendering on every scroll frame. */
  useEffect(() => {
    const main = mainRef.current
    const header = headerRef.current
    if (!main || !header) return undefined

    let frame = 0
    const sync = () => {
      header.setAttribute('data-scrolled', main.scrollTop > 8 ? 'true' : 'false')
    }
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        sync()
        frame = 0
      })
    }

    main.addEventListener('scroll', onScroll, { passive: true })
    sync()
    return () => {
      main.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [location.pathname])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const [tourOpen, setTourOpen] = useState(false)
  useEffect(() => {
    if (isAdmin || location.pathname !== '/dashboard') return undefined
    try {
      if (localStorage.getItem(ONBOARDING_KEY)) return undefined
    } catch {
      return undefined
    }
    if (window.innerWidth < 1024) return undefined
    const t = setTimeout(() => setTourOpen(true), 1500)
    return () => clearTimeout(t)
  }, [isAdmin, location.pathname])

  const closeTour = () => {
    setTourOpen(false)
    try {
      localStorage.setItem(ONBOARDING_KEY, '1')
    } catch {
      // Storage unavailable — tour simply re-offers next session
    }
  }

  const isAssessmentPage = location.pathname === '/analysis'

  if (isAssessmentPage) {
    return (
      <VStack className="relative z-1 h-screen w-screen overflow-hidden bg-background text-foreground">
        <Outlet />
      </VStack>
    )
  }

  return (
    <HStack className="relative z-1 h-screen overflow-hidden bg-background text-foreground">
      {/* Desktop sidebar */}
      <VStack className="hidden h-full lg:block">
        <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen(o => !o)} />
      </VStack>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close navigation menu"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.16, ease: 'easeOut' }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-foreground/40 lg:hidden"
            />

            <MotionVStack
              gap={0}
              initial={reduced ? false : { x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
              className="fixed inset-y-0 left-0 z-50 flex lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation Menu"
            >
              <HStack gap={0} className="relative h-full">
                <Sidebar open isMobile />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="tactile-control absolute right-3 top-4 rounded-lg border border-border bg-surface-secondary p-1.5 text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                  aria-label="Close menu"
                >
                  <X size={16} />
                </button>
              </HStack>
            </MotionVStack>
          </>
        )}
      </AnimatePresence>

      {/* Workstation */}
      <VStack gap={0} className="min-w-0 flex-1 overflow-hidden">
        <TopBar headerRef={headerRef} onMenuClick={() => setMobileDrawerOpen(o => !o)} />
        <VStack ref={mainRef} as="main" gap={0} className="mx-auto w-full max-w-screen-2xl flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          <Outlet />
        </VStack>
      </VStack>

      {/* Mobile new-assessment action */}
      {!isAdmin && (
        <motion.button
          initial={reduced ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={reduced ? undefined : { scale: 1.03 }}
          whileTap={reduced ? undefined : { scale: 0.98 }}
          transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
          aria-label="Start new analysis intake"
          data-tour="new-assessment"
          onClick={() => navigate('/analysis')}
          className="fixed bottom-5 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-lg border border-primary/20 bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:hidden"
        >
          <Plus size={22} strokeWidth={2} />
        </motion.button>
      )}

      {!isAdmin && <OnboardingTour open={tourOpen} onClose={closeTour} />}
    </HStack>
  )
}

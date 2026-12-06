import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Brain,
  Sliders,
  RotateCcw,
  Maximize2,
  Minimize2,
  Eye,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'

export function NiiVueViewer({ mri }) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const containerRef = useRef(null)

  // Grad-CAM layer inspector state
  const gradcamOverlay = mri?.gradcam_image_base64 || mri?.gradcam_image
  const heatmapLayer = mri?.gradcam_heatmap
  const originalLayer = mri?.mri_image
  const hasInteractiveLayers = Boolean(heatmapLayer && originalLayer)

  const [heatmapOpacity, setHeatmapOpacity] = useState(65)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [zoomLevel, setZoomLevel] = useState(1.0)
  const [inspectCoords, setInspectCoords] = useState(null)
  const [showCrosshairs, setShowCrosshairs] = useState(true)
  const [isInverted, setIsInverted] = useState(false)

  // Fullscreen handler
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {})
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.().catch(() => {})
      setIsFullscreen(false)
    }
  }, [])

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => document.removeEventListener('fullscreenchange', handleFsChange)
  }, [])

  // Crosshair mouse inspection on Grad-CAM
  const handleGradcamMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
    setInspectCoords({ x, y })
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-2xl border border-border bg-background/95 backdrop-blur-md overflow-hidden flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'relative w-full'
      }`}
    >
      {/* Top Header / Mode Switcher */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface/60 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Brain size={18} className="text-indigo-500" />
          <span className="text-xs sm:text-sm font-bold text-foreground">
            3D Neuroimaging & Saliency Explorer
          </span>
          {mri?.stage && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              {mri.stage}
            </span>
          )}
        </div>

        {/* Fullscreen Action */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      {/* Main Viewer Body */}
      <div className="p-4 space-y-4">
          {/* Controls Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-surface/50 border border-border text-xs">
            {/* Opacity Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-foreground-muted font-medium">
                <span>Grad-CAM Opacity</span>
                <span className="font-mono font-bold text-foreground">{heatmapOpacity}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={heatmapOpacity}
                onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>

            {/* Brightness / Window */}
            <div className="space-y-1">
              <div className="flex justify-between text-foreground-muted font-medium">
                <span>Intensity / Brightness</span>
                <span className="font-mono font-bold text-foreground">{brightness}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="180"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>

            {/* Contrast / Level */}
            <div className="space-y-1">
              <div className="flex justify-between text-foreground-muted font-medium">
                <span>Contrast Window</span>
                <span className="font-mono font-bold text-foreground">{contrast}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="200"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full h-1.5 bg-border rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(Number((z + 0.25).toFixed(2)), 2.5))}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[32px]"
                aria-label="Zoom in"
              >
                <ZoomIn size={13} aria-hidden="true" />
                <span>Zoom ({Math.round(zoomLevel * 100)}%)</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(Number((z - 0.25).toFixed(2)), 0.75))}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[32px]"
                aria-label="Zoom out"
              >
                <ZoomOut size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setShowCrosshairs((c) => !c)}
                aria-pressed={showCrosshairs}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[32px] ${
                  showCrosshairs
                    ? 'border-primary/50 bg-primary/10 text-primary font-bold'
                    : 'border-border bg-surface text-foreground-muted hover:text-foreground'
                }`}
              >
                <Eye size={13} aria-hidden="true" />
                <span>Crosshair Guide</span>
              </button>
              <button
                type="button"
                onClick={() => setIsInverted((v) => !v)}
                aria-pressed={isInverted}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[32px] ${
                  isInverted
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-400 font-bold'
                    : 'border-border bg-surface text-foreground-muted hover:text-foreground'
                }`}
              >
                <span>Invert Lut</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setHeatmapOpacity(65)
                setBrightness(100)
                setContrast(100)
                setZoomLevel(1.0)
                setIsInverted(false)
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary min-h-[32px]"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset View</span>
            </button>
          </div>

          {/* Interactive Canvas Display Area */}
          <div
            className="relative rounded-xl overflow-hidden border border-indigo-500/30 bg-black flex items-center justify-center min-h-[320px] max-h-[520px] select-none cursor-crosshair group"
            onMouseMove={handleGradcamMouseMove}
            onMouseLeave={() => setInspectCoords(null)}
          >
            {(originalLayer || gradcamOverlay) ? (
              <div
                className="relative transition-transform duration-150 ease-out"
                style={{
                  transform: `scale(${zoomLevel})`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                    isInverted ? 'invert(1)' : ''
                  }`,
                }}
              >
                {/* Base MRI scan layer */}
                {(hasInteractiveLayers || (!gradcamOverlay && originalLayer)) ? (
                  <img
                    src={`data:image/png;base64,${originalLayer}`}
                    alt="Original patient MRI scan"
                    className="max-h-[460px] w-auto object-contain block mx-auto"
                  />
                ) : null}

                {/* Blended Grad-CAM Heatmap layer */}
                {hasInteractiveLayers ? (
                  <img
                    src={`data:image/png;base64,${heatmapLayer}`}
                    alt="Grad-CAM activation heatmap overlay"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    style={{ opacity: heatmapOpacity / 100 }}
                  />
                ) : gradcamOverlay ? (
                  <img
                    src={`data:image/png;base64,${gradcamOverlay}`}
                    alt="Grad-CAM activation overlay"
                    className="max-h-[460px] w-auto object-contain block mx-auto"
                    style={{ opacity: Math.max(heatmapOpacity / 100, 0.2) }}
                  />
                ) : null}

                {/* Interactive Dynamic Crosshairs */}
                {showCrosshairs && inspectCoords && (
                  <>
                    <div
                      className="absolute top-0 bottom-0 w-px bg-indigo-400/70 pointer-events-none"
                      style={{ left: `${inspectCoords.x}%` }}
                    />
                    <div
                      className="absolute left-0 right-0 h-px bg-indigo-400/70 pointer-events-none"
                      style={{ top: `${inspectCoords.y}%` }}
                    />
                    <div
                      className="absolute w-3 h-3 rounded-full border border-indigo-300 pointer-events-none -translate-x-1/2 -translate-y-1/2"
                      style={{ left: `${inspectCoords.x}%`, top: `${inspectCoords.y}%` }}
                    />
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 p-8 text-foreground-muted text-xs">
                <Brain size={28} className="text-indigo-400/60" />
                <span>No Grad-CAM visualization image available for this MRI session.</span>
              </div>
            )}

            {/* Live Coordinate Badge Overlay */}
            {inspectCoords && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/80 border border-white/10 text-[10px] font-mono text-white/90 backdrop-blur-xs pointer-events-none">
                <span>Voxel Plane: X={inspectCoords.x}% · Y={inspectCoords.y}%</span>
              </div>
            )}

            {/* Saliency Legend Bar */}
            <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/80 border border-white/10 text-[10px] text-white/90 backdrop-blur-xs pointer-events-none flex items-center gap-2">
              <span className="font-semibold text-white/70">Activation:</span>
              <div className="w-16 h-2 rounded-full bg-gradient-to-r from-blue-600 via-amber-400 to-rose-600" />
              <span className="text-[9px] text-rose-400 font-bold">Max Saliency</span>
            </div>
          </div>

          <p className="text-xs text-foreground-muted leading-relaxed">
            {mri?.heatmap_explanation ||
              'Grad-CAM highlights neural regions that contributed most to the stage classification. Warmer regions represent higher feature saliency.'}
          </p>
        </div>
    </div>
  )
}
export default NiiVueViewer

import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Brain,
  Layers,
  RotateCcw,
  Maximize2,
  Minimize2,
  Eye,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Upload,
} from 'lucide-react'

import { Niivue, SLICE_TYPE } from '@niivue/niivue'
import { Badge as AstryxBadge } from '@astryxdesign/core/Badge'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { useReducedMotionPref } from '../../../shared/motion'

const SLICE_TYPES = SLICE_TYPE || {
  AXIAL: 0,
  CORONAL: 1,
  SAGITTAL: 2,
  MULTIPLANAR: 3,
  RENDER: 4,
}

const COLORMAPS = [
  { id: 'gray', label: 'Grayscale (T1/T2)' },
  { id: 'viridis', label: 'Viridis' },
  { id: 'magma', label: 'Magma' },
  { id: 'turbo', label: 'Turbo / Jet' },
  { id: 'warm', label: 'Warm (PET)' },
  { id: 'bone', label: 'Bone' },
]

export function NiiVueViewer({ mri }) {
  const [activeTab, setActiveTab] = useState('gradcam') // 'gradcam' | 'niivue3d'
  const [isFullscreen, setIsFullscreen] = useState(false)
  const containerRef = useRef(null)
  const reduced = useReducedMotionPref()
  const interactionMotion = reduced ? '' : 'transition-colors duration-200 ease-out'
  const imageMotion = reduced ? '' : 'transition-transform duration-150 ease-out'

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

  // NiiVue 3D state
  const canvasRef = useRef(null)
  const nvInstanceRef = useRef(null)
  const [sliceType, setSliceType] = useState('multiplanar')
  const [colormap, setColormap] = useState('gray')
  const [nvCrosshair, setNvCrosshair] = useState(true)
  const [nvColorbar, setNvColorbar] = useState(true)
  const [webglError, setWebglError] = useState(null)
  const [nvLoadError, setNvLoadError] = useState(null)
  const [isNvLoading, setIsNvLoading] = useState(false)
  const [nvLocation, setNvLocation] = useState({ vox: [0, 0, 0], mm: [0, 0, 0], val: 0 })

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

  // NiiVue WebGL Lifecycle — renderer settings are internals and intentionally
  // unchanged; only the surrounding chrome has been tokenized.
  useEffect(() => {
    if (activeTab !== 'niivue3d') return
    if (!canvasRef.current) return

    // Verify WebGL2 support
    const canvas = canvasRef.current
    let gl = null
    try {
      gl = canvas.getContext('webgl2')
    } catch {
      gl = null
    }

    if (!gl) {
      setWebglError('WebGL 2.0 is not supported or hardware accelerated in this browser environment.')
      return
    }

    let isDisposed = false
    setIsNvLoading(true)
    setWebglError(null)

    try {
      const nv = new Niivue({
        show3Dcrosshair: nvCrosshair,
        backColor: [0.03, 0.04, 0.07, 1],
        isColorbar: nvColorbar,
        crosshairColor: [0.39, 0.4, 0.95, 0.8],
      })
      nvInstanceRef.current = nv

      nv.onLocationChange = (data) => {
        if (!isDisposed && data) {
          setNvLocation({
            vox: data.vox || [0, 0, 0],
            mm: data.mm ? data.mm.map((v) => Math.round(v)) : [0, 0, 0],
            val: data.values && data.values.length ? Number(data.values[0].value).toFixed(2) : 0,
          })
        }
      }

      nv.attachToCanvas(canvas).then(async () => {
        if (isDisposed) return
        nv.setSliceType(SLICE_TYPES.MULTIPLANAR)
        try {
          setNvLoadError(null)
          // Load local ADNI sample NIfTI volume (falls back to MNI152 template if absent)
          await nv.loadVolumes([
            {
              url: '/sample/sample_mri.nii.gz',
              colormap: colormap,
              opacity: 1,
            },
          ])
        } catch {
          if (!isDisposed) {
            setNvLoadError('Unable to stream the 3D reference volume in this network. Upload a local .nii / .nii.gz scan or use the Grad-CAM Inspector tab.')
          }
        } finally {
          if (!isDisposed) setIsNvLoading(false)
        }
      }).catch((err) => {
        if (!isDisposed) {
          setWebglError(`NiiVue initialization error: ${err?.message || 'Failed to attach to canvas'}`)
          setIsNvLoading(false)
        }
      })
    } catch (e) {
      setWebglError(`NiiVue error: ${e?.message || 'WebGL initialization failure'}`)
      setIsNvLoading(false)
    }

    return () => {
      isDisposed = true
      if (nvInstanceRef.current) {
        try {
          nvInstanceRef.current = null
        } catch {
          // ignore cleanup errors
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  // Update NiiVue options on state change
  const handleSliceTypeChange = (type) => {
    setSliceType(type)
    const nv = nvInstanceRef.current
    if (!nv) return
    const code = {
      multiplanar: SLICE_TYPES.MULTIPLANAR,
      axial: SLICE_TYPES.AXIAL,
      coronal: SLICE_TYPES.CORONAL,
      sagittal: SLICE_TYPES.SAGITTAL,
      render: SLICE_TYPES.RENDER,
    }[type] ?? SLICE_TYPES.MULTIPLANAR
    nv.setSliceType(code)
  }

  const handleColormapChange = (cmap) => {
    setColormap(cmap)
    const nv = nvInstanceRef.current
    if (!nv || !nv.volumes || !nv.volumes.length) return
    try {
      nv.setColormap(nv.volumes[0].id, cmap)
    } catch {
      // fallback
    }
  }

  const toggleNvCrosshair = () => {
    const next = !nvCrosshair
    setNvCrosshair(next)
    const nv = nvInstanceRef.current
    if (!nv) return
    nv.opts.show3Dcrosshair = next
    nv.updateGLVolume?.()
  }

  const toggleNvColorbar = () => {
    const next = !nvColorbar
    setNvColorbar(next)
    const nv = nvInstanceRef.current
    if (!nv) return
    nv.opts.isColorbar = next
    nv.drawScene?.()
  }

  const handleCustomFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setNvLoadError(null)
    const nv = nvInstanceRef.current
    if (!nv) return
    setIsNvLoading(true)
    nv.loadFromFile(file)
      .then(() => {
        setIsNvLoading(false)
      })
      .catch((err) => {
        setWebglError(`Failed to load file: ${err.message}`)
        setIsNvLoading(false)
      })
  }

  // Crosshair mouse inspection on Grad-CAM
  const handleGradcamMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100)
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100)
    setInspectCoords({ x, y })
  }

  return (
    <VStack
      ref={containerRef}
      gap={0}
      className={`overflow-hidden rounded-xl border border-border bg-card ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'relative w-full'
      }`}
    >
      {/* Top Header / Mode Switcher */}
      <HStack
        gap={2}
        justify="between"
        wrap="wrap"
        paddingInline={4}
        paddingBlock={3}
        className="border-b border-border bg-surface"
      >
        <HStack gap={2} wrap="wrap">
          <Brain size={18} aria-hidden="true" className="text-accent" />
          <Text type="supporting" weight="semibold" className="text-foreground">
            3D Neuroimaging &amp; Saliency Explorer
          </Text>
          {mri?.stage && (
            <AstryxBadge variant="neutral" label={mri.stage} />
          )}
        </HStack>

        {/* View Mode Tabs */}
        <HStack gap={2} wrap="wrap">
          <HStack gap={0.5} padding={0.5} className="rounded-lg border border-border bg-card">
            <AstryxButton
              label="Patient Grad-CAM Inspector"
              size="sm"
              variant={activeTab === 'gradcam' ? 'primary' : 'ghost'}
              icon={<Layers size={13} aria-hidden="true" />}
              aria-pressed={activeTab === 'gradcam'}
              onClick={() => setActiveTab('gradcam')}
            />
            <AstryxButton
              label="NiiVue 3D Multi-Planar"
              size="sm"
              variant={activeTab === 'niivue3d' ? 'primary' : 'ghost'}
              icon={<Sparkles size={13} aria-hidden="true" />}
              aria-pressed={activeTab === 'niivue3d'}
              onClick={() => setActiveTab('niivue3d')}
            />
          </HStack>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className={`rounded-lg border border-border bg-card p-1.5 text-muted hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent ${interactionMotion}`}
          >
            {isFullscreen ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          </button>
        </HStack>
      </HStack>

      {/* Main Viewer Body */}
      {activeTab === 'gradcam' ? (
        <VStack gap={4} padding={4}>
          {/* Controls Bar */}
          <Grid columns={{ minWidth: 220, max: 3 }} gap={3} className="rounded-xl border border-border bg-surface p-3">
            <VStack gap={1}>
              <HStack gap={2} justify="between">
                <Text type="supporting" className="font-medium text-muted">Grad-CAM Opacity</Text>
                <Text as="span" className="font-mono font-bold text-foreground">{heatmapOpacity}%</Text>
              </HStack>
              <input
                type="range"
                min="0"
                max="100"
                value={heatmapOpacity}
                aria-label="Grad-CAM Opacity"
                onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </VStack>

            <VStack gap={1}>
              <HStack gap={2} justify="between">
                <Text type="supporting" className="font-medium text-muted">Intensity / Brightness</Text>
                <Text as="span" className="font-mono font-bold text-foreground">{brightness}%</Text>
              </HStack>
              <input
                type="range"
                min="50"
                max="180"
                value={brightness}
                aria-label="Intensity / Brightness"
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </VStack>

            <VStack gap={1}>
              <HStack gap={2} justify="between">
                <Text type="supporting" className="font-medium text-muted">Contrast Window</Text>
                <Text as="span" className="font-mono font-bold text-foreground">{contrast}%</Text>
              </HStack>
              <input
                type="range"
                min="50"
                max="200"
                value={contrast}
                aria-label="Contrast Window"
                onChange={(e) => setContrast(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </VStack>
          </Grid>

          {/* Action Row */}
          <HStack gap={2} justify="between" wrap="wrap">
            <HStack gap={2} wrap="wrap">
              <AstryxButton
                label="Zoom in"
                size="sm"
                variant="secondary"
                icon={<ZoomIn size={13} aria-hidden="true" />}
                onClick={() => setZoomLevel((z) => Math.min(Number((z + 0.25).toFixed(2)), 2.5))}
              >
                <Text as="span">Zoom ({Math.round(zoomLevel * 100)}%)</Text>
              </AstryxButton>
              <AstryxButton
                label="Zoom out"
                size="sm"
                variant="secondary"
                isIconOnly
                icon={<ZoomOut size={13} aria-hidden="true" />}
                onClick={() => setZoomLevel((z) => Math.max(Number((z - 0.25).toFixed(2)), 0.75))}
              />
              <AstryxButton
                label="Crosshair Guide"
                size="sm"
                variant={showCrosshairs ? 'primary' : 'secondary'}
                icon={<Eye size={13} aria-hidden="true" />}
                aria-pressed={showCrosshairs}
                onClick={() => setShowCrosshairs((c) => !c)}
              />
              <AstryxButton
                label="Invert Lut"
                size="sm"
                variant={isInverted ? 'primary' : 'secondary'}
                aria-pressed={isInverted}
                onClick={() => setIsInverted((v) => !v)}
              />
            </HStack>

            <AstryxButton
              label="Reset View"
              size="sm"
              variant="secondary"
              icon={<RotateCcw size={13} aria-hidden="true" />}
              onClick={() => {
                setHeatmapOpacity(65)
                setBrightness(100)
                setContrast(100)
                setZoomLevel(1.0)
                setIsInverted(false)
              }}
            />
          </HStack>

          {/* Interactive Canvas Display Area */}
          <VStack
            gap={0}
            minHeight={320}
            hAlign="center"
            vAlign="center"
            onMouseMove={handleGradcamMouseMove}
            onMouseLeave={() => setInspectCoords(null)}
            className="relative max-h-96 cursor-crosshair select-none overflow-hidden rounded-xl border border-border bg-surface"
          >
            {gradcamOverlay ? (
              /* Dynamic image geometry only: zoom, brightness/contrast/invert,
                 overlay opacity and crosshair positions all follow live input. */
              <VStack
                gap={0}
                className={imageMotion}
                style={{
                  transform: `scale(${zoomLevel})`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                    isInverted ? 'invert(1)' : ''
                  }`,
                }}
              >
                {hasInteractiveLayers ? (
                  <img
                    src={`data:image/png;base64,${originalLayer}`}
                    alt="Original patient MRI scan"
                    className="mx-auto block max-h-96 w-auto object-contain"
                  />
                ) : null}

                {hasInteractiveLayers ? (
                  <img
                    src={`data:image/png;base64,${heatmapLayer}`}
                    alt="Grad-CAM activation heatmap overlay"
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                    style={{ opacity: heatmapOpacity / 100 }}
                  />
                ) : (
                  <img
                    src={`data:image/png;base64,${gradcamOverlay}`}
                    alt="Grad-CAM activation overlay"
                    className="mx-auto block max-h-96 w-auto object-contain"
                    style={{ opacity: Math.max(heatmapOpacity / 100, 0.2) }}
                  />
                )}

                {showCrosshairs && inspectCoords && (
                  <>
                    <VStack
                      gap={0}
                      className="pointer-events-none absolute bottom-0 top-0 w-px bg-accent"
                      style={{ left: `${inspectCoords.x}%` }}
                    />
                    <VStack
                      gap={0}
                      className="pointer-events-none absolute left-0 right-0 h-px bg-accent"
                      style={{ top: `${inspectCoords.y}%` }}
                    />
                    <VStack
                      gap={0}
                      className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent"
                      style={{ left: `${inspectCoords.x}%`, top: `${inspectCoords.y}%` }}
                    />
                  </>
                )}
              </VStack>
            ) : (
              <VStack gap={2} hAlign="center" padding={8} className="text-muted">
                <Brain size={28} aria-hidden="true" className="text-accent opacity-60" />
                <Text type="supporting">No Grad-CAM visualization image available for this MRI session.</Text>
              </VStack>
            )}

            {/* Live Coordinate Badge Overlay */}
            {inspectCoords && (
              <VStack
                gap={0}
                paddingInline={3}
                paddingBlock={1}
                className="pointer-events-none absolute left-3 top-3 rounded-md border border-border bg-card/95 font-mono text-xs text-foreground"
              >
                <Text as="span">Voxel Plane: X={inspectCoords.x}% · Y={inspectCoords.y}%</Text>
              </VStack>
            )}

            {/* Saliency Legend — labelled, without a decorative heat gradient */}
            <HStack
              gap={2}
              paddingInline={3}
              paddingBlock={1.5}
              className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-border bg-card/95"
            >
              <Text type="label" className="text-muted">Activation:</Text>
              <Text type="label" weight="semibold" className="text-accent">Low → Max Saliency</Text>
            </HStack>
          </VStack>

          <Text type="supporting" className="leading-relaxed text-muted">
            {mri?.heatmap_explanation ||
              'Grad-CAM highlights neural regions that contributed most to the stage classification. Warmer regions represent higher feature saliency.'}
          </Text>
        </VStack>
      ) : (
        /* NiiVue 3D WebGL Multi-Planar View */
        <VStack gap={3} padding={4}>
          {/* NiiVue Toolbar */}
          <HStack gap={3} justify="between" wrap="wrap" padding={3} className="rounded-xl border border-border bg-surface">
            <HStack
              gap={0.5}
              padding={0.5}
              role="tablist"
              aria-label="NiiVue Planar Projections"
              className="rounded-lg border border-border bg-card"
            >
              {[
                { id: 'multiplanar', label: 'Multi-Planar' },
                { id: 'axial', label: 'Axial' },
                { id: 'coronal', label: 'Coronal' },
                { id: 'sagittal', label: 'Sagittal' },
                { id: 'render', label: '3D Raycast Render' },
              ].map((v) => (
                <AstryxButton
                  key={v.id}
                  label={v.label}
                  type="button"
                  role="tab"
                  size="sm"
                  variant={sliceType === v.id ? 'primary' : 'ghost'}
                  aria-selected={sliceType === v.id}
                  aria-controls="niivue-slice-panel"
                  onClick={() => handleSliceTypeChange(v.id)}
                />
              ))}
            </HStack>

            {/* Colormap & Display Toggles */}
            <HStack gap={2} wrap="wrap">
              <HStack gap={1.5}>
                <Text type="label" className="font-bold text-muted">LUT:</Text>
                <select
                  value={colormap}
                  onChange={(e) => handleColormapChange(e.target.value)}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                  aria-label="Colormap look-up table"
                >
                  {COLORMAPS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </HStack>

              <AstryxButton
                label="Crosshairs"
                size="sm"
                variant={nvCrosshair ? 'primary' : 'secondary'}
                aria-pressed={nvCrosshair}
                onClick={toggleNvCrosshair}
              />
              <AstryxButton
                label="Colorbar"
                size="sm"
                variant={nvColorbar ? 'primary' : 'secondary'}
                aria-pressed={nvColorbar}
                onClick={toggleNvColorbar}
              />

              {/* Load Custom NIfTI File */}
              <HStack
                as="label"
                gap={1.5}
                align="center"
                className={`cursor-pointer rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-hover hover:text-foreground focus-within:outline-2 focus-within:outline-accent ${interactionMotion}`}
              >
                <Upload size={12} aria-hidden="true" />
                <Text as="span">Load .nii / .nii.gz</Text>
                <input
                  type="file"
                  accept=".nii,.nii.gz,.dcm"
                  onChange={handleCustomFileUpload}
                  className="hidden"
                />
              </HStack>
            </HStack>
          </HStack>

          {/* Canvas Viewport */}
          <VStack
            gap={0}
            id="niivue-slice-panel"
            role="tabpanel"
            height={520}
            minHeight={380}
            className="relative overflow-hidden rounded-xl border border-border bg-surface"
          >
            {webglError || nvLoadError ? (
              <VStack
                gap={2}
                hAlign="center"
                vAlign="center"
                padding={6}
                className="absolute inset-0 bg-card/95 text-center text-muted"
              >
                <Brain size={32} aria-hidden="true" className="text-warning" />
                <Text type="supporting" weight="semibold" className="text-foreground">{webglError || nvLoadError}</Text>
                <Text type="supporting" className="max-w-md">
                  You can load a local NIfTI (.nii / .nii.gz) scan using the button above or switch to the
                  Patient Grad-CAM Inspector tab for full slice &amp; heatmap exploration.
                </Text>
                <AstryxButton
                  label="Switch to Grad-CAM Inspector"
                  size="sm"
                  variant="primary"
                  onClick={() => setActiveTab('gradcam')}
                />
              </VStack>
            ) : (
              <canvas ref={canvasRef} className="block h-full w-full" />
            )}

            {isNvLoading && (
              <VStack gap={2} hAlign="center" vAlign="center" className="absolute inset-0 bg-card/95 text-sm text-foreground">
                <VStack gap={0} className="h-3 w-3 rounded-full border border-accent" />
                <Text type="supporting">Streaming 3D neuroimaging volume...</Text>
              </VStack>
            )}

            {/* Coordinate Status Bar */}
            {!webglError && (
              <HStack
                gap={3}
                paddingInline={3}
                paddingBlock={1.5}
                className="absolute bottom-3 left-3 rounded-lg border border-border bg-card/95 font-mono text-xs text-muted"
              >
                <Text as="span">Voxel: [{nvLocation.vox.join(', ')}]</Text>
                <Text as="span">World: [{nvLocation.mm.join(', ')} mm]</Text>
                <Text as="span">Intensity: {nvLocation.val}</Text>
              </HStack>
            )}
          </VStack>

          <Text type="supporting" className="text-muted">
            Use primary click to pan, secondary click to window/level contrast, and scroll wheel to traverse orthogonal slices.
          </Text>
        </VStack>
      )}
    </VStack>
  )
}
export default NiiVueViewer

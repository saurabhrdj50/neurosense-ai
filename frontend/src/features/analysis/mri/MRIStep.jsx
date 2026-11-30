import React, { useState, useEffect, useCallback, useRef } from 'react'
import { motion as Motion } from 'framer-motion'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import { Layers, CheckCircle2, Brain, Loader2 } from 'lucide-react'
import DropZone from '../../../shared/components/ui/DropZone'
import { analysisApi } from '../api/analysisApi'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionVStack = Motion.create(VStack)

export function MRIStep({ mriFile, setMriFile }) {
  const [previewSrc, setPreviewSrc] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState(null)
  const previewUrlRef = useRef(null)
  const reduced = useReducedMotionPref()

  const handleFileSelect = (file) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setMriFile(file)
    setPreviewError(null)
    setPreviewLoading(!isRasterImage(file))

    if (isRasterImage(file)) {
      const objectUrl = URL.createObjectURL(file)
      previewUrlRef.current = objectUrl
      setPreviewSrc(objectUrl)
    } else {
      setPreviewSrc(null)
    }
  }

  const isRasterImage = (file) => {
    if (!file) return false
    const name = (file.name || '').toLowerCase()
    return /\.(png|jpe?g|gif|bmp|tif{1,2})$/.test(name)
  }

  // NIfTI volumes need a backend-rendered slice for preview.
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!mriFile) return
    if (isRasterImage(mriFile)) return

    let cancelled = false

    analysisApi.mriPreview(mriFile)
      .then((url) => {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url)
          return
        }
        if (url) {
          previewUrlRef.current = url
          setPreviewSrc(url)
        }
        else throw new Error('No preview generated')
      })
      .catch((err) => {
        if (cancelled) return
        setPreviewError(err?.message || 'Unable to render MRI preview')
        setPreviewSrc(null)
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })

    return () => { cancelled = true }
  }, [mriFile])

  const handleClear = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setMriFile(null)
    setPreviewSrc(null)
    setPreviewError(null)
    setPreviewLoading(false)
  }, [setMriFile])

  return (
    <VStack gap={6}>
      {/* ── Intake header ─────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <HStack gap={4} justify="between" vAlign="center" className="flex-col sm:flex-row">
          <HStack gap={3.5} vAlign="center">
            <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
              <Brain size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0.5}>
              <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                Structural Brain MRI Scan
              </Heading>
              <Text type="body" color="secondary">
                Upload a brain MRI image for classification. NIfTI volumes are processed as multi-slice input.
              </Text>
            </VStack>
          </HStack>

          {mriFile && (
            <HStack
              gap={2}
              vAlign="center"
              className="self-start rounded-xl border border-success/25 bg-success/5 px-4 py-2 text-success sm:self-auto"
            >
              <CheckCircle2 size={17} aria-hidden="true" />
              <Text type="body" weight="semibold" className="text-success">Scan loaded &amp; ready</Text>
            </HStack>
          )}
        </HStack>
      </AstryxCard>

      {/* MRI Dropzone Uploader */}
      <DropZone
        accept={{
          'image/*': ['.jpg', '.jpeg', '.png', '.tif', '.tiff'],
          'application/x-nifti': ['.nii', '.nii.gz'],
          'application/octet-stream': ['.nii', '.nii.gz']
        }}
        label="Upload Structural MRI Scan"
        hint="Supports NIfTI (.nii / .nii.gz), JPG, PNG, and TIFF"
        file={mriFile}
        onFile={handleFileSelect}
        onClear={handleClear}
        type="image"
      />

      {/* Main Review Viewport (When MRI is attached) */}
      {mriFile && (
        <MotionVStack
          gap={0}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.28, ease: 'easeOut' }}
        >
          <AstryxCard padding={5} elevation="low" className="border border-border bg-surface">
            <VStack gap={4}>
              <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-3">
                <HStack gap={2.5} vAlign="center" className="min-w-0">
                  <Layers size={19} className="shrink-0 text-accent" aria-hidden="true" />
                  <Text type="body" weight="semibold" className="max-w-sm truncate">{mriFile.name}</Text>
                </HStack>
                <HStack gap={2} vAlign="center" className="rounded-full border border-success/25 bg-success/5 px-3 py-1">
                  <Text type="label" weight="semibold" className="font-mono text-success">Scan Loaded</Text>
                </HStack>
              </HStack>

              {/* MRI Image Display Area — quiet paper mat, not a glowing viewport */}
              <VStack
                gap={0}
                className="relative aspect-video items-center justify-center overflow-hidden border border-border bg-canvas"
              >
                {previewLoading ? (
                  <VStack gap={3} vAlign="center" className="text-muted">
                    <Loader2 size={30} className="animate-spin text-accent" aria-hidden="true" />
                    <Text type="body" weight="semibold">Rendering scan preview…</Text>
                  </VStack>
                ) : previewError ? (
                  <VStack gap={2} vAlign="center" className="max-w-sm px-6 text-center">
                    <Brain size={30} className="text-subtle" aria-hidden="true" />
                    <Text type="body" weight="semibold">Preview unavailable</Text>
                    <Text type="supporting" color="secondary">{previewError}</Text>
                  </VStack>
                ) : (
                  <img
                    src={previewSrc || '/images/mri_3d_brain_scan.png'}
                    alt="MRI Structural Scan"
                    className="max-h-full object-contain contrast-125"
                    onError={(e) => { e.target.style.display = 'none' }}
                  />
                )}
              </VStack>

              <Divider />
              <Text type="supporting" color="secondary">
                Review the rendered slice before analysis. NIfTI previews are generated from the uploaded volume.
              </Text>
            </VStack>
          </AstryxCard>
        </MotionVStack>
      )}
    </VStack>
  )
}

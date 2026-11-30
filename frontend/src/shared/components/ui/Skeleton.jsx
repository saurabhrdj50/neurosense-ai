/**
 * @fileoverview Clinical skeleton shimmer placeholders.
 * No framer-motion, no dark rgba backgrounds — token-based pulse surfaces.
 * Layout uses Astryx stacks so skeletons inherit the same spacing system as
 * the screens they stand in for.
 */
import React from 'react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'

/**
 * Generic shimmer block.
 * Callers may pass any CSS width/height/radius; those are the only dynamic
 * geometry values, handled through layout props plus a minimal radius style.
 */
export function Skeleton({ width = '100%', height = 20, rounded = 6, className = '' }) {
  return (
    <VStack
      width={width}
      height={height}
      gap={0}
      aria-hidden="true"
      className={`animate-pulse bg-surface-hover ${className}`}
      style={{ borderRadius: rounded }}
    />
  )
}

/**
 * Stat card skeleton.
 */
export function StatCardSkeleton() {
  return (
    <VStack gap={0} padding={4} className="rounded-lg border border-border bg-card">
      <HStack gap={3} hAlign="between" vAlign="start" className="mb-4">
        <Skeleton width={36} height={36} rounded={8} />
        <Skeleton width={56} height={20} rounded={4} />
      </HStack>
      <Skeleton width="40%" height={28} rounded={4} className="mb-2" />
      <Skeleton width="60%" height={12} rounded={3} />
    </VStack>
  )
}

/**
 * Section list skeleton.
 */
export function SectionSkeleton({ rows = 3 }) {
  return (
    <VStack gap={2} role="status" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} height={52} rounded={8} />
      ))}
    </VStack>
  )
}

/**
 * Results page full-layout skeleton.
 */
export function ResultsPageSkeleton() {
  return (
    <VStack gap={4} role="status" aria-label="Loading results" className="mx-auto max-w-6xl">
      {/* Patient bar */}
      <Skeleton height={40} rounded={8} />

      {/* Verdict hero */}
      <VStack gap={0} padding={5} className="rounded-lg border border-border bg-card">
        <HStack gap={5} vAlign="center">
          <Skeleton width={96} height={96} rounded="50%" />
          <VStack gap={2} className="flex-1">
            <Skeleton width={100} height={20} rounded={4} />
            <Skeleton width={200} height={28} rounded={4} />
            <Skeleton width="70%" height={16} rounded={4} />
          </VStack>
          <VStack gap={2} className="hidden sm:flex">
            <Skeleton width={100} height={32} rounded={6} />
            <Skeleton width={100} height={32} rounded={6} />
          </VStack>
        </HStack>
      </VStack>

      {/* Tabs */}
      <Skeleton height={40} rounded={6} />

      {/* Content panels */}
      {[1, 2].map(i => (
        <VStack key={i} gap={3} padding={4} className="rounded-lg border border-border bg-card">
          <Skeleton width={150} height={18} rounded={4} />
          <Skeleton width="100%" height={60} rounded={6} />
        </VStack>
      ))}
    </VStack>
  )
}

/**
 * Patient table row skeleton.
 */
export function PatientRowSkeleton() {
  return (
    <HStack gap={4} vAlign="center" className="border-b border-border-subtle px-3.5 py-3">
      <Skeleton width={72} height={14} rounded={3} />
      <HStack vAlign="center" className="gap-2.5">
        <Skeleton width={28} height={28} rounded={6} />
        <Skeleton width={110} height={14} rounded={3} />
      </HStack>
      <Skeleton width={36} height={14} rounded={3} />
      <Skeleton width={56} height={20} rounded={4} />
      <Skeleton width={90} height={14} rounded={3} />
      <HStack gap={1.5} className="ml-auto">
        <Skeleton width={28} height={28} rounded={6} />
        <Skeleton width={28} height={28} rounded={6} />
      </HStack>
    </HStack>
  )
}

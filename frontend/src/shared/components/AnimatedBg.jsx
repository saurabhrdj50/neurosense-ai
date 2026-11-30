import React from 'react'
import { VStack } from '@astryxdesign/core/VStack'

/**
 * Calm, glare-free clinical workstation canvas rendered at root level (z-index 0).
 * Keeps the background quiet and distraction-free in both light and dark themes.
 */
export default function AnimatedBg() {
  return (
    <VStack
      as="div"
      gap={0}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <VStack as="div" gap={0} className="ambient-wash absolute inset-0" />
      <VStack as="div" gap={0} className="ambient-orb ambient-orb--one" />
      <VStack as="div" gap={0} className="ambient-orb ambient-orb--two" />
      <VStack as="div" gap={0} className="grid-pattern absolute inset-0 opacity-50" />
    </VStack>
  )
}

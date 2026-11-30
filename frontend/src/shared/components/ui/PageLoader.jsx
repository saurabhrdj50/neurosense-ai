/**
 * @fileoverview Full-screen editorial page loader for auth verification and route chunks.
 */
import React from 'react'
import { Activity } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'

export default function PageLoader() {
  return (
    <VStack
      gap={0}
      role="status"
      aria-label="Loading NeuroSense AI"
      className="fixed inset-0 z-loader items-center justify-center bg-background"
    >
      <VStack
        gap={0}
        hAlign="center"
        vAlign="center"
        className="mb-6 h-14 w-14 rounded-lg bg-primary text-primary-foreground"
      >
        <Activity size={28} strokeWidth={2} aria-hidden="true" />
      </VStack>

      <Heading level={2} className="font-editorial text-lg tracking-tight">
        NeuroSense AI
      </Heading>
      <Text type="supporting" className="mt-1">Initializing clinical modules…</Text>

      <VStack gap={0} className="mt-8 h-0.5 w-44 overflow-hidden rounded-full bg-surface-secondary">
        <VStack gap={0} className="loading-bar h-full w-1/3 rounded-full bg-primary" />
      </VStack>

      <HStack gap={1.5} className="mt-4" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <VStack key={i} gap={0} className="loader-dot h-1.5 w-1.5 rounded-full bg-border-strong" />
        ))}
      </HStack>
    </VStack>
  )
}

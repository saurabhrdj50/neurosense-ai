import React from 'react'
import { VStack } from '@astryxdesign/core/VStack'

export default function Card({ children, className = '' }) {
  return (
    <VStack
      gap={4}
      padding={5}
      className={`rounded-lg border border-border bg-card transition-colors hover:border-border-strong ${className}`}
    >
      {children}
    </VStack>
  )
}

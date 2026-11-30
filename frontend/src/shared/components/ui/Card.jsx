import React from 'react'
import { VStack } from '@astryxdesign/core/VStack'

export default function Card({ children, className = '' }) {
  return (
    <VStack
      gap={4}
      padding={5}
      className={`surface-luminous tactile-lift rounded-lg border border-border bg-card hover:border-accent/30 ${className}`}
    >
      {children}
    </VStack>
  )
}

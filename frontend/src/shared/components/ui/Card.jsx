import React from 'react'

export default function Card({ children, className = '' }) {
  return (
    <div className={`rounded-2xl border border-border bg-card p-5 transition-colors hover:border-border-strong ${className}`}>
      {children}
    </div>
  )
}

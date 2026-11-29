import React from 'react'

export default function Card({ children, className = '' }) {
  return (
    <div className={`rounded-2xl border border-border/60 bg-card p-5 shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-all hover:border-border-strong ${className}`}>
      {children}
    </div>
  )
}

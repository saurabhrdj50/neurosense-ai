import React from 'react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'

/** Quiet case-sheet field: label above a hairline input, error only when invalid. */
export function LabeledInput({ label, required, error, hint, className = '', ...props }) {
  const id = React.useId()
  return (
    <VStack gap={1.5}>
      <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
        <Text as="label" htmlFor={id} type="label" weight="semibold" className="cursor-pointer">
          {label}{required && <Text as="span" className="text-danger"> *</Text>}
        </Text>
        {hint && <Text type="supporting" color="secondary">{hint}</Text>}
      </HStack>
      <input
        id={id}
        aria-invalid={!!error}
        className={`h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-foreground transition-colors duration-150 ease-out focus:outline-none ${
          error ? 'border-danger' : 'border-border hover:border-border-strong'
        } ${className}`}
        {...props}
      />
      {error && <Text type="supporting" className="text-danger">{error}</Text>}
    </VStack>
  )
}

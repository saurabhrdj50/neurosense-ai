/**
 * @fileoverview Tokenized destructive-action confirmation dialog.
 * Replaces ad-hoc window.confirm() and library confirm dialogs with the
 * shared Modal primitive so every delete flow looks and behaves the same.
 */
import React, { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import Modal from './Modal'
import Button from './Button'

/**
 * Confirmation modal for destructive actions.
 *
 * @param {boolean}  props.open          Controls visibility.
 * @param {function} props.onClose       Called when dismissed (cancel/close/Esc).
 * @param {function} props.onConfirm     Async handler; modal closes on resolve, stays open + shows error on reject.
 * @param {string}   [props.title]       Heading text.
 * @param {string}   [props.message]     Body copy.
 * @param {string}   [props.confirmLabel='Delete']
 * @param {string}   [props.confirmVariant='danger']
 */
export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmLabel = 'Delete',
  confirmVariant = 'danger',
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (open) {
      setBusy(false)
      setError(null)
    }
  }, [open])

  const handleConfirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(err?.message || 'The action failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={title} maxWidth={440}>
      <VStack gap={4}>
        <HStack gap={3} vAlign="start">
          <HStack
            gap={0}
            hAlign="center"
            vAlign="center"
            className="h-9 w-9 shrink-0 rounded-xl border border-danger/20 bg-danger/10 text-danger"
          >
            <AlertTriangle size={18} aria-hidden="true" />
          </HStack>
          <Text as="p" type="body" color="secondary" className="pt-1 leading-relaxed">{message}</Text>
        </HStack>

        {error && (
          <Text
            as="p"
            role="alert"
            type="supporting"
            weight="semibold"
            className="rounded-lg border border-danger/20 bg-danger/10 p-2.5 text-danger"
          >
            {error}
          </Text>
        )}

        <HStack hAlign="end" className="gap-2.5 pt-1">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={confirmVariant} size="sm" onClick={handleConfirm} disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Working…
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </HStack>
      </VStack>
    </Modal>
  )
}

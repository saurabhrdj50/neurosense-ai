/**
 * @fileoverview Editorial drag-and-drop file upload zone.
 * No dark hardcoded backgrounds, no neon accent hovers — semantic tokens only.
 */
import React, { useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, X, CheckCircle, Image, FileAudio, FileText } from 'lucide-react'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'

const ICON_MAP = {
  image:   Image,
  audio:   FileAudio,
  default: FileText,
}

/**
 * Enterprise drop zone.
 *
 * @param {object}   [props.accept]        react-dropzone accept MIME map.
 * @param {string}   [props.label]         Primary label.
 * @param {string}   [props.hint]          Sub-label.
 * @param {File|null} props.file           Selected file or null.
 * @param {function} props.onFile          Called with chosen File.
 * @param {function} props.onClear         Clears selected file.
 * @param {'image'|'audio'|'default'} [props.type]
 */
export default function DropZone({
  accept,
  label = 'Upload File',
  hint = 'Drag & drop or click to browse',
  file,
  onFile,
  onClear,
  type = 'default',
}) {
  const onDrop = useCallback(accepted => { if (accepted[0]) onFile(accepted[0]) }, [onFile])
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept, maxFiles: 1, multiple: false })
  const Icon = ICON_MAP[type] || ICON_MAP.default

  if (file) {
    return (
      <HStack
        gap={3}
        vAlign="center"
        className="rounded-lg border border-success/20 bg-success/10 p-3.5"
      >
        <CheckCircle size={18} className="shrink-0 text-success" aria-hidden="true" />
        <VStack gap={0} className="min-w-0 flex-1">
          <Text type="supporting" weight="semibold" className="truncate text-foreground">{file.name}</Text>
          <Text type="supporting" color="secondary" className="mt-0.5 text-xs">
            {(file.size / 1024).toFixed(1)} KB · Ready for analysis
          </Text>
        </VStack>
        <button
          type="button"
          onClick={onClear}
          aria-label="Remove selected file"
          className="rounded-md border border-border bg-card p-1.5 text-muted transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </HStack>
    )
  }

  return (
    <VStack
      {...getRootProps()}
      gap={3}
      hAlign="center"
      vAlign="center"
      minHeight={130}
      padding={8}
      className={`cursor-pointer rounded-lg border-2 border-dashed text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isDragActive
          ? 'border-accent bg-primary-soft'
          : 'border-border-strong bg-surface-secondary/50 hover:border-accent hover:bg-primary-soft'
      }`}
    >
      <input {...getInputProps()} />

      <HStack
        gap={0}
        hAlign="center"
        vAlign="center"
        className={`h-12 w-12 rounded-lg transition-colors ${
          isDragActive
            ? 'border border-accent/30 bg-primary-soft text-accent'
            : 'border border-border bg-surface-secondary text-muted'
        }`}
      >
        {isDragActive
          ? <Upload size={22} aria-hidden="true" />
          : <Icon    size={22} aria-hidden="true" />
        }
      </HStack>

      <VStack gap={0}>
        <Text type="body" weight="semibold" className="text-foreground">
          {isDragActive ? 'Drop file here…' : label}
        </Text>
        <Text type="supporting" color="secondary" className="mt-1">{hint}</Text>
      </VStack>
    </VStack>
  )
}

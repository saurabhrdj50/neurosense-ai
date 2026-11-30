import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Plus, Search, FileText, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@astryxdesign/core/Button'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHeaderCell } from '@astryxdesign/core/Table'
import { SectionSkeleton } from '../../shared/components/ui/Skeleton'
import { historyApi } from '../history/api/historyApi'
import { getAnalysisStage, stageToBadgeVariant } from '../../shared/utils/clinicalMappers'

const EMPTY_ANALYSES = []

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Clinician-facing index of completed assessment records. */
export default function AssessmentsPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const assessmentsQuery = useQuery({
    queryKey: ['analyses', 'assessments'],
    queryFn: () => historyApi.getAllAnalyses(),
  })
  const analyses = assessmentsQuery.data?.analyses ?? EMPTY_ANALYSES
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return analyses
    return analyses.filter((item) => [item.patient_name, item.patient_id, getAnalysisStage(item)]
      .some((value) => String(value || '').toLowerCase().includes(term)))
  }, [analyses, query])

  return (
    <VStack as="section" gap={5} className="mx-auto w-full max-w-6xl pb-8">
      <HStack gap={4} justify="between" vAlign="start" wrap="wrap">
        <VStack gap={1} className="max-w-2xl">
          <HStack gap={2} vAlign="center">
            <ClipboardList size={18} className="text-accent" aria-hidden="true" />
            <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest text-accent">Clinical workspace</Text>
          </HStack>
          <Heading level={1} className="font-editorial text-3xl text-foreground">Assessments</Heading>
          <Text type="body" color="secondary">Review completed clinical assessments and return to the relevant patient dossier.</Text>
        </VStack>
        <Button variant="primary" size="md" label="New assessment" icon={<Plus size={16} />} onClick={() => navigate('/analysis')} />
      </HStack>

      <Card padding={4} elevation="none" className="border border-border bg-card">
        <TextInput
          label="Search assessments"
          isLabelHidden
          type="search"
          value={query}
          onChange={setQuery}
          placeholder="Search patient name, ID, or assessment outcome"
          startIcon={<Search size={16} />}
          hasClear
          width="100%"
        />
      </Card>

      {assessmentsQuery.isError ? (
        <Banner status="error" title="Could not load assessment records." endContent={<Button variant="secondary" size="sm" label="Retry" onClick={() => assessmentsQuery.refetch()} />} />
      ) : assessmentsQuery.isLoading ? (
        <SectionSkeleton rows={6} />
      ) : (
        <Card padding={0} elevation="none" className="overflow-hidden border border-border bg-card">
          <Table hasHover dividers="rows" density="balanced" aria-label="Completed clinical assessments">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Patient</TableHeaderCell>
                <TableHeaderCell>Assessment outcome</TableHeaderCell>
                <TableHeaderCell>Date</TableHeaderCell>
                <TableHeaderCell>Action</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item, index) => {
                const stage = getAnalysisStage(item)
                const patientId = item.patient_id || ''
                return (
                  <TableRow key={item.session_id || `${patientId}-${index}`}>
                    <TableCell>
                      <VStack gap={0.5}>
                        <Text type="body" weight="semibold">{item.patient_name || 'Unnamed patient'}</Text>
                        <Text type="code" color="secondary">{patientId || 'ID unavailable'}</Text>
                      </VStack>
                    </TableCell>
                    <TableCell><Badge variant={stageToBadgeVariant(stage)} label={stage} /></TableCell>
                    <TableCell><Text type="supporting" color="secondary">{formatDate(item.timestamp || item.date || item.created_at)}</Text></TableCell>
                    <TableCell><Button variant="ghost" size="sm" label="Open patient" icon={<Users size={14} />} isDisabled={!patientId} onClick={() => navigate(`/history/${patientId}`)} /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {filtered.length === 0 && (
            <VStack gap={3} padding={7} hAlign="center" className="text-center">
              <FileText size={28} className="text-subtle" aria-hidden="true" />
              <Text type="body" color="secondary">No completed assessments match this search.</Text>
              <Button variant="secondary" size="sm" label="Start an assessment" onClick={() => navigate('/analysis')} />
            </VStack>
          )}
        </Card>
      )}
    </VStack>
  )
}

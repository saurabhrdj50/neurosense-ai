import React, { useEffect, useRef, useState } from 'react'
import { UserCheck, Sparkles, Mic, MicOff, Check, Plus, ShieldAlert, ShieldCheck, User, FileText, Camera, Trash2 } from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import { useAuth } from '../../../providers/AuthProvider'
import toast from 'react-hot-toast'

const ESSENTIAL_SYMPTOM_CHIPS = [
  'Memory loss',
  'Word finding difficulty',
  'Confusion',
  'Sleep problems',
  'Mood changes',
  'Executive dysfunction',
  'Spatial disorientation',
  'Caregiver concerns'
]

const ETHNICITIES = [
  'Caucasian / European',
  'African / African American',
  'East Asian',
  'South Asian',
  'Hispanic / Latino',
  'Native / Indigenous',
  'Other / Mixed Ancestry'
]

/** Quiet case-sheet field: label above a hairline input, error only when touched. */
function IntakeField({ label, required, error, hint, id: idProp, ...inputProps }) {
  const generatedId = React.useId()
  const id = idProp || generatedId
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
        }`}
        {...inputProps}
      />
      {error && <Text type="supporting" className="text-danger">{error}</Text>}
    </VStack>
  )
}

export function PatientStep({ patient, setPatient, patientText, setPatientText, onSelectRoster, onLoadSample }) {
  const { user } = useAuth()
  const patSet = (k) => (e) => setPatient(p => ({ ...p, [k]: e.target.value }))
  const [isListening, setIsListening] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const recognitionRef = useRef(null)
  // Required-field errors surface only after the user has interacted with a
  // field (on blur) — a freshly opened step must not scream "required" at
  // fields the clinician hasn't reached yet.
  const [touched, setTouched] = useState({})
  const markTouched = (k) => () => setTouched(t => ({ ...t, [k]: true }))

  // Doctor-scoped Patient ID generator (e.g. DOC-PAT-8492)
  const generateDoctorPatientId = () => {
    const docPrefix = user?.username ? user.username.slice(0, 4).toUpperCase() : 'DOC'
    const randomNum = Math.floor(1000 + Math.random() * 9000)
    const newId = `${docPrefix}-PAT-${randomNum}`
    setPatient(p => ({ ...p, patient_id: newId }))
  }

  // One less field to think about: a fresh assessment starts with a valid
  // Medical ID already filled in (regenerate button stays for overrides;
  // drafts/prefills with an existing ID are never overwritten).
  useEffect(() => {
    if (!patient.patient_id) generateDoctorPatientId()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Photo: downscale client-side (max 512px JPEG) before it enters the draft
  // — the backend re-encodes avatars anyway, so this just keeps uploads small
  // and instant even from a phone camera.
  const MAX_PHOTO_BYTES = 5 * 1024 * 1024
  const photoInputRef = useRef(null)

  const handlePhotoSelect = (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file (JPG, PNG, …)')
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error('Photo is too large — please choose an image under 5 MB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 512 / Math.max(img.width, img.height))
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        setPatient(p => ({ ...p, photo: canvas.toDataURL('image/jpeg', 0.85) }))
        toast.success('Patient photo added')
      }
      img.onerror = () => toast.error('Could not read that image — try another file')
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  // Voice-to-Text Speech Recognition Dictation
  const toggleDictation = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      toast.error('Voice dictation unavailable in this browser')
      return
    }

    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
      toast('Dictation stopped')
    } else {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = 'en-US'

      /* Interim results are retranscribed on every event; appending each one
         duplicated the text. Keep the interim tail separate and replace it:
         only isFinal results are committed permanently. */
      const interimRef = { current: '' }
      const committedFinalsRef = { current: 0 }

      const stripInterim = (prev) => {
        const withoutInterim = interimRef.current ? prev.slice(0, prev.length - interimRef.current.length) : prev
        return withoutInterim.replace(/\s+$/, '')
      }

      recognition.onresult = (event) => {
        const finals = []
        let interim = ''
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) {
            finals.push(result[0].transcript.replace(/\s+/g, ' ').trim())
          } else {
            interim += result[0].transcript
          }
        }

        const newFinals = finals.slice(committedFinalsRef.current)
        if (newFinals.length > 0) {
          committedFinalsRef.current = finals.length
          setPatientText(prev => {
            const base = stripInterim(prev)
            const addition = newFinals.filter(Boolean).join(' ').trim()
            if (!addition) return base
            return base ? `${base} ${addition}` : addition
          })
        }

        if (interim.trim()) {
          const nextInterim = interim.replace(/\s+/g, ' ').trim()
          setPatientText(prev => {
            const base = stripInterim(prev)
            return base ? `${base} ${nextInterim}` : nextInterim
          })
          interimRef.current = nextInterim
        } else {
          interimRef.current = ''
        }
      }

      recognition.onerror = () => {
        setIsListening(false)
        toast.error('Voice dictation error')
      }

      recognition.onend = () => {
        setIsListening(false)
      }

      recognition.start()
      recognitionRef.current = recognition
      setIsListening(true)
      toast.success('Listening… Speak observations aloud')
    }
  }

  const toggleSymptomChip = (chip) => {
    if (patientText.includes(chip)) {
      setPatientText(prev => prev.replace(chip, '').replace(/,\s*,/g, ',').replace(/^,\s*|\s*,\s*$/g, '').trim())
    } else {
      setPatientText(prev => prev ? `${prev}, ${chip}` : chip)
    }
  }

  return (
    <VStack gap={6}>
      {/* ── Intake case sheet header ───────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <HStack gap={4} justify="between" vAlign="center" className="flex-col sm:flex-row">
          <HStack gap={3.5} vAlign="center">
            <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
              <User size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0.5}>
              <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                Patient Intake &amp; Details
              </Heading>
              <Text type="body" color="secondary">
                Enter primary demographics, medical ID, and chief presenting clinical observations
              </Text>
            </VStack>
          </HStack>

          <HStack gap={2} wrap="wrap" className="self-start sm:self-auto">
            {onSelectRoster && (
              <AstryxButton
                type="button"
                variant="secondary"
                size="sm"
                label={patient.patient_id ? 'Switch Patient' : 'Select Patient'}
                icon={<UserCheck size={16} aria-hidden="true" />}
                onClick={onSelectRoster}
              />
            )}
            {onLoadSample && (
              <AstryxButton
                type="button"
                variant="primary"
                size="sm"
                label="Sample Case"
                icon={<Sparkles size={16} aria-hidden="true" />}
                onClick={onLoadSample}
              />
            )}
          </HStack>
        </HStack>
      </AstryxCard>

      {/* ── Privacy & clinical data assurance ──────────────────────────── */}
      <AstryxBanner
        status="info"
        title="Confidential & local evaluation"
        description="Diagnostic inference runs on-device. No patient identifiers or protected health information leave this clinical workstation."
        icon={<ShieldCheck size={16} aria-hidden="true" />}
      />

      {/* ── Demographics ───────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-surface">
        <VStack gap={4}>
          <VStack gap={2}>
            <Heading level={3} className="font-editorial text-xl text-foreground">
              Primary Demographic Indicators
            </Heading>
            <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
              Record identity &amp; baseline details
            </Text>
          </VStack>

          {/* Patient photo — stored with the record and shown in the registry */}
          <HStack
            gap={4}
            vAlign="center"
            className="border border-border bg-card p-3.5"
          >
            <VStack gap={0} className="h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface">
              {patient.photo ? (
                <img src={patient.photo} alt="Patient" className="h-full w-full object-cover" />
              ) : (
                <User size={26} className="text-subtle" aria-hidden="true" />
              )}
            </VStack>
            <VStack gap={0} className="min-w-0 flex-1">
              <Text type="body" weight="semibold">Patient Photo</Text>
              <Text type="supporting" color="secondary">Optional — shown on the patient record</Text>
            </VStack>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handlePhotoSelect(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {patient.photo ? (
              <AstryxButton
                type="button"
                variant="ghost"
                size="sm"
                label="Remove"
                icon={<Trash2 size={14} aria-hidden="true" />}
                onClick={() => setPatient(p => ({ ...p, photo: null }))}
              />
            ) : (
              <AstryxButton
                type="button"
                variant="secondary"
                size="sm"
                label="Upload"
                icon={<Camera size={14} aria-hidden="true" />}
                onClick={() => photoInputRef.current?.click()}
              />
            )}
          </HStack>

          <Grid columns={{ minWidth: 200, max: 5 }} gap={4}>
            <VStack gap={0} className="sm:col-span-2">
              <IntakeField
                label="Full Patient Name"
                required
                autoFocus
                value={patient.name}
                onChange={patSet('name')}
                onBlur={markTouched('name')}
                placeholder="e.g. Eleanor Vance"
                error={touched.name && !patient.name ? 'Patient name is required' : ''}
              />
            </VStack>

            <VStack gap={0}>
              <HStack gap={2} justify="between" vAlign="center" className="mb-1.5">
                <Text type="label" weight="semibold">Medical ID <Text as="span" className="text-danger">*</Text></Text>
                <AstryxButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  label="Auto Generate"
                  onClick={generateDoctorPatientId}
                  className="-my-1"
                />
              </HStack>
              <input
                value={patient.patient_id}
                onChange={patSet('patient_id')}
                onBlur={markTouched('patient_id')}
                placeholder="e.g. DOC-PAT-9042"
                aria-invalid={!!(touched.patient_id && !patient.patient_id)}
                className={`h-11 w-full rounded-xl border bg-surface px-4 font-mono text-base text-foreground transition-colors duration-150 ease-out focus:outline-none ${
                  touched.patient_id && !patient.patient_id ? 'border-danger' : 'border-border hover:border-border-strong'
                }`}
              />
              {touched.patient_id && !patient.patient_id && (
                <Text type="supporting" className="mt-1 text-danger">Medical ID is required</Text>
              )}
            </VStack>

            <IntakeField
              label="Age (Years)"
              required
              value={patient.age}
              onChange={patSet('age')}
              onBlur={markTouched('age')}
              placeholder="e.g. 72"
              type="number"
              error={touched.age && !patient.age ? 'Age is required' : ''}
            />

            <VStack gap={1.5}>
              <Text type="label" weight="semibold">Biological Sex <Text as="span" className="text-danger">*</Text></Text>
              <HStack gap={1.5} role="group" aria-label="Biological Sex">
                {['M', 'F', 'Other'].map(s => (
                  <AstryxButton
                    key={s}
                    type="button"
                    aria-pressed={patient.sex === s}
                    variant={patient.sex === s ? 'primary' : 'secondary'}
                    size="sm"
                    label={s === 'M' ? 'Male' : s === 'F' ? 'Female' : 'Other'}
                    onClick={() => setPatient(p => ({ ...p, sex: s }))}
                    className="flex-1"
                  />
                ))}
              </HStack>
            </VStack>
          </Grid>
        </VStack>
      </AstryxCard>

      {/* ── Presenting symptoms & chief complaint ──────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-surface">
        <VStack gap={4}>
          <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className="border-b border-border pb-2.5">
            <HStack gap={2} vAlign="center">
              <FileText size={16} className="shrink-0 text-accent" aria-hidden="true" />
              <Heading level={3} className="font-editorial text-xl text-foreground">
                Chief Clinical Complaint &amp; Symptom Intake
              </Heading>
            </HStack>
            <AstryxButton
              type="button"
              variant={isListening ? 'primary' : 'secondary'}
              size="sm"
              label={isListening ? 'Stop Dictating' : 'Voice Dictate Notes'}
              icon={isListening ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
              onClick={toggleDictation}
              className={isListening ? 'text-danger' : undefined}
            />
          </HStack>

          <VStack gap={2}>
            <Text type="label" color="secondary" className="font-mono uppercase tracking-widest">
              Click to toggle presenting symptoms
            </Text>
            <HStack gap={2} wrap="wrap" role="group" aria-label="Essential Presenting Symptoms">
              {ESSENTIAL_SYMPTOM_CHIPS.map(chip => {
                const active = patientText.includes(chip)
                return (
                  <AstryxButton
                    key={chip}
                    type="button"
                    aria-pressed={active}
                    variant={active ? 'primary' : 'secondary'}
                    size="sm"
                    label={chip}
                    icon={active ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    onClick={() => toggleSymptomChip(chip)}
                  />
                )
              })}
            </HStack>
          </VStack>

          <textarea
            value={patientText}
            onChange={(e) => setPatientText(e.target.value)}
            placeholder="Describe symptom onset timeline, memory complaints, speech pauses, or caregiver observations…"
            rows={3}
            aria-label="Clinical Observations and Chief Complaint"
            className="min-h-28 w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-base text-foreground transition-colors duration-150 ease-out focus:outline-none"
          />
        </VStack>
      </AstryxCard>

      {/* ── Optional secondary details ────────────────────────────────── */}
      <VStack gap={3} className="border-t border-border pt-4">
        <AstryxButton
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={showAdvanced}
          label={showAdvanced
            ? 'Hide Secondary Demographics & MRI Clearance'
            : 'Show Secondary Demographics & MRI Safety Clearance'}
          onClick={() => setShowAdvanced(!showAdvanced)}
          icon={<Text as="span" className="text-base leading-none text-accent">{showAdvanced ? '−' : '+'}</Text>}
        />

        {showAdvanced && (
          <AstryxCard padding={5} elevation="low" className="border border-border bg-surface">
            <VStack gap={4}>
              <Grid columns={{ minWidth: 200, max: 3 }} gap={4}>
                <IntakeField
                  label="Education (Years)"
                  value={patient.education_years}
                  onChange={patSet('education_years')}
                  placeholder="e.g. 16"
                  type="number"
                />

                <VStack gap={1.5}>
                  <Text type="label" weight="semibold">Handedness</Text>
                  <HStack gap={1.5} role="group" aria-label="Handedness">
                    {['Right', 'Left', 'Ambi'].map(h => (
                      <AstryxButton
                        key={h}
                        type="button"
                        aria-pressed={patient.handedness === h}
                        variant={patient.handedness === h ? 'primary' : 'secondary'}
                        size="sm"
                        label={h}
                        onClick={() => setPatient(p => ({ ...p, handedness: h }))}
                        className="flex-1"
                      />
                    ))}
                  </HStack>
                </VStack>

                <VStack gap={1.5}>
                  <Text as="label" htmlFor="patient-ethnicity" type="label" weight="semibold">
                    Ancestry / Population Cohort
                  </Text>
                  <select
                    id="patient-ethnicity"
                    value={patient.ethnicity || ''}
                    onChange={patSet('ethnicity')}
                    className="h-11 w-full cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm text-foreground focus:outline-none"
                  >
                    <option value="">Select Ancestry</option>
                    {ETHNICITIES.map(eth => (
                      <option key={eth} value={eth}>{eth}</option>
                    ))}
                  </select>
                </VStack>
              </Grid>

              <VStack gap={2} className="border border-warning/25 bg-warning/5 p-4">
                <HStack gap={2} vAlign="center">
                  <ShieldAlert size={18} className="text-warning" aria-hidden="true" />
                  <Text type="body" weight="semibold">MRI Safety Clearance Flags</Text>
                </HStack>
                <Divider />
                <HStack gap={6} wrap="wrap" className="pt-1">
                  <CheckboxInput
                    label="Pacemaker / Metallic Implants"
                    value={!!patient.pacemaker_flag}
                    onChange={(checked) => setPatient(p => ({ ...p, pacemaker_flag: checked }))}
                  />
                  <CheckboxInput
                    label="Severe Claustrophobia"
                    value={!!patient.claustrophobia_flag}
                    onChange={(checked) => setPatient(p => ({ ...p, claustrophobia_flag: checked }))}
                  />
                </HStack>
              </VStack>
            </VStack>
          </AstryxCard>
        )}
      </VStack>
    </VStack>
  )
}

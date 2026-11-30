import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import toast from 'react-hot-toast'
import {
  Mic, Square, Play, Volume2, CheckCircle2, ChevronRight, ChevronLeft,
  MessageSquare, Maximize2, X, Activity, FileText, Globe, VolumeX,
  Type, Sun, Moon, Image as ImageIcon, RotateCcw, Trash2
} from 'lucide-react'
import { Button as AstryxButton } from '@astryxdesign/core/Button'
import { Card as AstryxCard } from '@astryxdesign/core/Card'
import { Banner as AstryxBanner } from '@astryxdesign/core/Banner'
import { Grid } from '@astryxdesign/core/Grid'
import { HStack } from '@astryxdesign/core/HStack'
import { VStack } from '@astryxdesign/core/VStack'
import { Text } from '@astryxdesign/core/Text'
import { Heading } from '@astryxdesign/core/Heading'
import { Divider } from '@astryxdesign/core/Divider'
import DropZone from '../../../shared/components/ui/DropZone'
import { mergeAudioBlobs } from './audioMerger'
import { useReducedMotionPref } from '../../../shared/motion'

const MotionVStack = Motion.create(VStack)

/* High-contrast patient presentation swaps semantic foreground/background
   tokens instead of hardcoding a palette, so it stays legible in either theme. */
const HC_PAPER = 'bg-background text-foreground'
const HC_INK = 'bg-foreground text-background'

const GUIDED_TASKS = [
  { id: 1, title: 'Introduce Yourself', prompt: 'Please state your full name, age, and where you live.', sampleText: 'My name is Arthur Pendelton, I am 68 years old, and I live in Boston, Massachusetts.' },
  { id: 2, title: 'Describe Your Morning', prompt: 'Describe what you did from the time you woke up this morning until now.', sampleText: 'I woke up at seven, made coffee, read the morning paper, and had toast before coming to the clinic.' },
  { id: 3, title: 'Animal Category Naming', prompt: 'Name as many animals as you can in 60 seconds.', sampleText: 'Dog, cat, horse, elephant, tiger, lion, bear, eagle, hawk, dolphin, whale.' },
  { id: 4, title: 'Cookie Theft Picture Description', prompt: 'Tell me everything happening in this picture.', sampleText: 'A woman is washing dishes while the sink overflows. Two children are trying to reach the cookie jar.', isVisual: true },
  { id: 5, title: 'Delayed Story Recall', prompt: 'Tell me back the story details we read to you earlier.', sampleText: 'The woman lost her handbag at the train station, but a conductor returned it to her.' },
]

const SUPPORTED_LANGUAGES = [
  { code: 'auto', label: 'Auto-Detect (Multilingual AI)', ttsLang: 'en-US' },
  { code: 'en', label: 'English (US / UK / IN)', ttsLang: 'en-US' },
  { code: 'hi', label: 'Hindi (हिंदी)', ttsLang: 'hi-IN' },
]

const LOCALIZED_PROMPTS = {
  hi: {
    1: { title: 'अपना परिचय दें', prompt: 'कृपया अपना पूरा नाम, उम्र और आप कहां रहते हैं बताएं।' },
    2: { title: 'अपनी सुबह का वर्णन करें', prompt: 'आज सुबह उठने से लेकर अब तक आपने क्या-क्या किया, उसका विवरण दें।' },
    3: { title: 'जानवरों के नाम (Category Naming)', prompt: '60 सेकंड में जितने जानवरों के नाम बता सकते हैं, बताएं।' },
    4: { title: 'चित्र विवरण (Cookie Theft)', prompt: 'इस चित्र में जो कुछ भी हो रहा है, मुझे सब कुछ बताएं।' },
    5: { title: 'कहानी दोहराएं (Story Recall)', prompt: 'जो कहानी हमने आपको पढ़कर सुनाई थी, उसके विवरण मुझे वापस बताएं।' },
  },
}

/* Sample texts are prompt DISPLAY ONLY (see GUIDED_TASKS.sampleText):
   they are never attached to a submission as if the patient spoke them. */

/* ── Editorial Boston Cookie Theft scene illustration ─────────────────── */
function CookieTheftIllustration() {
  return (
    <VStack gap={3} className="mx-auto w-full max-w-lg select-none border border-border bg-card p-4">
      <HStack gap={2} justify="between" vAlign="center">
        <HStack gap={1.5} vAlign="center">
          <ImageIcon size={14} className="text-accent" aria-hidden="true" />
          <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest">Boston Cookie Theft Clinical Scene</Text>
        </HStack>
        <Text type="supporting" color="secondary" className="rounded-full border border-border bg-surface px-2 py-0.5">Picture Description Task</Text>
      </HStack>

      <svg viewBox="0 0 500 320" className="h-auto w-full border border-border bg-canvas" role="img" aria-label="Kitchen scene showing a sink overflowing, a woman washing dishes, and children reaching for cookies">
        {/* Kitchen Window & Curtain */}
        <rect x="20" y="20" width="120" height="90" rx="4" className="fill-surface stroke-border-strong" strokeWidth="2" />
        <line x1="80" y1="20" x2="80" y2="110" className="stroke-border" strokeWidth="1.5" />
        <line x1="20" y1="65" x2="140" y2="65" className="stroke-border" strokeWidth="1.5" />
        <path d="M 20 20 Q 50 50 20 110 L 20 20 Z" className="fill-accent/10" />
        <path d="M 140 20 Q 110 50 140 110 L 140 20 Z" className="fill-accent/10" />

        {/* Countertop & Sink */}
        <rect x="10" y="150" width="200" height="150" rx="4" className="fill-surface-secondary stroke-border" strokeWidth="1.5" />
        <ellipse cx="90" cy="165" rx="55" ry="18" className="fill-canvas stroke-border-strong" strokeWidth="2" />

        {/* Faucet & Water Overflowing */}
        <path d="M 90 145 C 90 120, 110 120, 110 135" fill="none" className="stroke-foreground-muted" strokeWidth="5" strokeLinecap="round" />
        <path d="M 90 145 L 90 190" fill="none" className="stroke-accent" strokeWidth="3" />
        <path d="M 50 170 Q 90 200 130 170" className="fill-accent/20" />
        {/* Water Splashes on Floor */}
        <ellipse cx="90" cy="285" rx="65" ry="12" className="fill-accent/15" />
        <ellipse cx="60" cy="275" rx="25" ry="6" className="fill-accent/10" />

        {/* Mother Figure Washing Dishes */}
        <circle cx="85" cy="80" r="18" className="fill-foreground-muted/20 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 70 98 Q 85 110 100 98 L 110 160 L 60 160 Z" className="fill-foreground-muted/15 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 60 110 L 35 155" className="stroke-foreground-muted" strokeWidth="5" strokeLinecap="round" />
        <path d="M 105 110 L 85 155" className="stroke-foreground-muted" strokeWidth="5" strokeLinecap="round" />

        {/* Cabinets & Cookie Jar (Right Side) */}
        <rect x="300" y="20" width="180" height="90" rx="4" className="fill-surface stroke-border-strong" strokeWidth="2" />
        <rect x="310" y="30" width="75" height="70" rx="3" className="fill-canvas stroke-border" strokeWidth="1.5" />
        <rect x="395" y="30" width="75" height="70" rx="3" className="fill-canvas stroke-border" strokeWidth="1.5" />

        {/* Cookie Jar on Top Shelf */}
        <rect x="330" y="10" width="35" height="20" rx="3" className="fill-surface-secondary stroke-border-strong" strokeWidth="1.5" />
        <text x="334" y="24" className="fill-foreground" fontSize="8" fontWeight="600" fontFamily="sans-serif">COOKIES</text>

        {/* Tipping Stool */}
        <g transform="rotate(15, 360, 230)">
          <rect x="340" y="190" width="50" height="10" rx="2" className="fill-surface-secondary stroke-border-strong" strokeWidth="1.5" />
          <line x1="345" y1="200" x2="340" y2="260" className="stroke-foreground-muted" strokeWidth="4" />
          <line x1="385" y1="200" x2="390" y2="260" className="stroke-foreground-muted" strokeWidth="4" />
          <line x1="342" y1="230" x2="388" y2="230" className="stroke-foreground-muted" strokeWidth="2.5" />
        </g>

        {/* Boy Reaching for Cookie Jar */}
        <circle cx="375" cy="70" r="16" className="fill-foreground-muted/20 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 360 86 Q 375 95 390 86 L 395 160 L 355 160 Z" className="fill-foreground-muted/15 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 385 90 L 350 25" className="stroke-foreground-muted" strokeWidth="5" strokeLinecap="round" />

        {/* Girl Reaching Up for Cookie */}
        <circle cx="435" cy="150" r="14" className="fill-foreground-muted/20 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 420 164 Q 435 172 450 164 L 455 230 L 415 230 Z" className="fill-foreground-muted/15 stroke-foreground-muted" strokeWidth="1.5" />
        <path d="M 425 170 L 380 120" className="stroke-foreground-muted" strokeWidth="4" strokeLinecap="round" />

        {/* Labels for Diagnostic Clarity */}
        <rect x="35" y="290" width="112" height="20" rx="3" className="fill-surface stroke-border-strong" strokeWidth="1" />
        <text x="42" y="304" className="fill-foreground" fontSize="10" fontWeight="600">1. Sink Overflowing</text>

        <rect x="308" y="290" width="162" height="20" rx="3" className="fill-surface stroke-border-strong" strokeWidth="1" />
        <text x="316" y="304" className="fill-foreground" fontSize="10" fontWeight="600">2. Children Stealing Cookies</text>
      </svg>
    </VStack>
  )
}

export function SpeechStep({ speechText, setSpeechText, audioFile, setAudioFile }) {
  const reduced = useReducedMotionPref()
  const [isRecording, setIsRecording] = useState(false)
  const [activeTaskId, setActiveTaskId] = useState(1)
  const [completedTaskIds, setCompletedTaskIds] = useState([])
  const [patientModalText, setPatientModalText] = useState(null)
  const [isPlayingBack, setIsPlayingBack] = useState(false)
  const [lastRecordedTask, setLastRecordedTask] = useState(null)
  const [selectedLanguage, setSelectedLanguage] = useState('auto')
  const [availableVoices, setAvailableVoices] = useState([])

  // Recording duration: the backend transcriber caps clips at
  // WHISPER_MAX_AUDIO_SEC (default 120s) — mirror it so the clinician is
  // never surprised by a silently truncated recording.
  const MAX_RECORDING_SEC = 120
  const WARN_RECORDING_SEC = 90
  const [recordingSeconds, setRecordingSeconds] = useState(0)

  /* Fullscreen Patient Mode Accessibility States */
  const [isSpeakingPrompt, setIsSpeakingPrompt] = useState(false)
  const [textSizeMultiplier, setTextSizeMultiplier] = useState(1) // 1 = Normal, 1.25 = Large, 1.5 = Huge
  const [isHighContrast, setIsHighContrast] = useState(false)

  /* MediaRecorder & SpeechRecognition API refs & state */
  const mediaRecorderRef = useRef(null)
  const recognitionRef = useRef(null)
  const recordedLiveTextRef = useRef('')
  const audioChunksRef = useRef([])
  const playbackAudioRef = useRef(null)
  const [taskAudios, setTaskAudios] = useState({}) // { [taskId]: Blob }
  const [playingTaskId, setPlayingTaskId] = useState(null) // null | 'all' | taskId

  const activeTask = GUIDED_TASKS.find(t => t.id === activeTaskId)

  // Dynamically compute localized title & prompt for the main page view
  const currentLocalizedMain = LOCALIZED_PROMPTS[selectedLanguage]?.[activeTaskId]
  const mainTitle = currentLocalizedMain?.title || activeTask?.title
  const mainPrompt = currentLocalizedMain?.prompt || activeTask?.prompt

  // Asynchronously load and update browser TTS voices
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices()
        if (voices.length > 0) {
          setAvailableVoices(voices)
        }
      }
      updateVoices()
      window.speechSynthesis.onvoiceschanged = updateVoices
    }
  }, [])

  // Get active prompt localized if available for modal
  const currentLocalizedModal = LOCALIZED_PROMPTS[selectedLanguage]?.[patientModalText?.id]
  const displayTitle = currentLocalizedModal?.title || patientModalText?.title
  const displayPrompt = currentLocalizedModal?.prompt || patientModalText?.prompt

  // Sync active task with modal if modal is open
  useEffect(() => {
    if (patientModalText) {
      const currentTask = GUIDED_TASKS.find(t => t.id === activeTaskId)
      if (currentTask && currentTask.id !== patientModalText.id) {
        setPatientModalText(currentTask)
      }
    }
    // Runs on task change only: reacting to patientModalText identity would
    // re-trigger on the very state this effect sets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTaskId])

  const stopAllTTS = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setIsSpeakingPrompt(false)
  }

  // Reset ONLY the currently active task
  const handleResetCurrentTask = () => {
    if (isRecording) {
      setIsRecording(false)
    }
    stopAllTTS()
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause()
      playbackAudioRef.current = null
    }
    setPlayingTaskId(null)
    setIsPlayingBack(false)

    // Remove activeTaskId from completedTaskIds and taskAudios
    setCompletedTaskIds(prev => prev.filter(id => id !== activeTaskId))
    setTaskAudios(prev => {
      const next = { ...prev }
      delete next[activeTaskId]
      return next
    })
    if (lastRecordedTask === activeTaskId) {
      setLastRecordedTask(null)
    }

    // Remove transcript section belonging ONLY to activeTaskId
    setSpeechText(prev => {
      if (!prev) return ''
      // Matches `[Task X - ...]: ...` up to double newline or end of text
      const regex = new RegExp(`\\[Task\\s+${activeTaskId}\\s+-[^\\]]*\\]:[^\\n]*(\\n\\n)?`, 'gi')
      const cleaned = prev.replace(regex, '').trim()
      return cleaned
    })
  }

  // Clear / Reset ALL recorded audio tasks and transcripts
  const handleResetAllAssessment = () => {
    if (isRecording) {
      setIsRecording(false)
    }
    stopAllTTS()
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause()
      playbackAudioRef.current = null
    }
    setPlayingTaskId(null)
    setIsPlayingBack(false)
    setCompletedTaskIds([])
    setTaskAudios({})
    setLastRecordedTask(null)
    setActiveTaskId(1)
    setSpeechText('')
    setAudioFile(null)
  }

  // Stop TTS ONLY when modal is closed
  useEffect(() => {
    if (!patientModalText) {
      stopAllTTS()
    }
    // Primitive id dep is deliberate — identity changes must not restart TTS.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientModalText?.id, selectedLanguage])

  const startMediaRecorder = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone recording is not supported in this browser environment.')
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioChunksRef.current = []

      const options = MediaRecorder.isTypeSupported('audio/webm')
        ? { mimeType: 'audio/webm' }
        : MediaRecorder.isTypeSupported('audio/ogg')
        ? { mimeType: 'audio/ogg' }
        : {}

      const recorder = new MediaRecorder(stream, options)

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      recorder.onstop = () => {
        // Stop all audio tracks to release microphone hardware access
        stream.getTracks().forEach(track => track.stop())

        const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (audioBlob.size > 0) {
          setTaskAudios(prev => {
            const updated = { ...prev, [activeTaskId]: audioBlob }
            // Create a consolidated combined audio file of all tasks recorded so far
            const allBlobs = Object.keys(updated)
              .sort((a, b) => Number(a) - Number(b))
              .map(k => updated[k])
            mergeAudioBlobs(allBlobs, `patient_speech_task_${activeTaskId}.webm`).then(combinedFile => {
              if (combinedFile) {
                setAudioFile(combinedFile)
              }
            })
            return updated
          })
        }
      }

      mediaRecorderRef.current = recorder
      recordedLiveTextRef.current = ''
      recorder.start(250) // collect chunks every 250ms

      // Initialize browser SpeechRecognition to transcribe actual spoken voice in real-time
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition()
          recognition.continuous = true
          recognition.interimResults = true
          const langCode = selectedLanguage === 'hi' ? 'hi-IN' : 'en-US'
          recognition.lang = langCode

          recognition.onresult = (event) => {
            let transcript = ''
            for (let i = event.resultIndex; i < event.results.length; i++) {
              transcript += event.results[i][0].transcript
            }
            if (transcript.trim()) {
              recordedLiveTextRef.current = transcript.trim()
            }
          }

          recognition.onerror = (e) => {
            console.warn('SpeechRecognition live error:', e)
          }

          recognition.start()
          recognitionRef.current = recognition
        } catch (recErr) {
          console.warn('SpeechRecognition initialization warning:', recErr)
        }
      }

      setIsRecording(true)
      setIsPlayingBack(false)

    } catch (err) {
      console.error('Microphone Access Error:', err)
      setIsRecording(false)
      toast.error(
        err?.message || 'Microphone is unavailable or permission was denied. Please type a response or upload audio instead.',
        { id: 'mic-error', duration: 5000 }
      )
    }
  }

  const stopMediaRecorder = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }

    setIsRecording(false)

    // Append ONLY the actual live-transcribed patient speech. The sample
    // reading prompt displayed for each task is never submitted as if the
    // patient said it — if recognition captured nothing, the task stays
    // incomplete and the clinician is asked to record again or type the
    // response manually.
    const liveText = recordedLiveTextRef.current.trim()

    if (liveText) {
      setSpeechText(prev => {
        const prefix = prev ? `${prev}\n\n[Task ${activeTaskId} - ${mainTitle}]: ` : `[Task ${activeTaskId} - ${mainTitle}]: `
        return `${prefix}${liveText}`
      })

      if (!completedTaskIds.includes(activeTaskId)) {
        setCompletedTaskIds(prev => [...prev, activeTaskId])
      }
      setLastRecordedTask(activeTaskId)

      if (activeTaskId < GUIDED_TASKS.length) {
        setTimeout(() => {
          setActiveTaskId(prev => Math.min(GUIDED_TASKS.length, prev + 1))
        }, 600)
      }
    } else {
      toast(
        `No speech transcript was captured for Task ${activeTaskId}. The reading prompt is never used as the patient's response — please record again or type the response manually.`,
        { icon: '⚠️', duration: 6000 }
      )
    }
  }

  const handleToggleRecording = () => {
    if (!isRecording) {
      startMediaRecorder()
    } else {
      stopMediaRecorder()
    }
  }

  /* ── Recording timer & hard stop ────────────────────────────────────── */
  // Latest-ref pattern so the interval/effect always call the current
  // render's stop handler with its fresh state closures.
  const stopMediaRecorderRef = useRef(null)
  useEffect(() => { stopMediaRecorderRef.current = stopMediaRecorder })

  useEffect(() => {
    if (!isRecording) return
    setRecordingSeconds(0)
    const id = setInterval(() => setRecordingSeconds(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [isRecording])

  useEffect(() => {
    if (isRecording && recordingSeconds >= MAX_RECORDING_SEC) {
      stopMediaRecorderRef.current?.()
      toast('Recording stopped at the 2-minute limit — the transcription pipeline caps clips at this length.', { icon: '⏱️', duration: 6000 })
    }
  }, [recordingSeconds, isRecording])

  const formatRecordingTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  // Play individual task recording
  const handlePlayTaskAudio = (targetTaskId = activeTaskId) => {
    try {
      if (playbackAudioRef.current) {
        playbackAudioRef.current.pause()
        playbackAudioRef.current = null
      }

      if (playingTaskId === targetTaskId) {
        setPlayingTaskId(null)
        setIsPlayingBack(false)
        return
      }

      const blob = taskAudios[targetTaskId] || (targetTaskId === activeTaskId && audioChunksRef.current?.length > 0 ? new Blob(audioChunksRef.current, { type: 'audio/webm' }) : null)

      let audioUrl = null
      if (blob) {
        audioUrl = URL.createObjectURL(blob)
      } else if (audioFile && audioFile instanceof File) {
        audioUrl = URL.createObjectURL(audioFile)
      }

      if (!audioUrl) {
        return
      }

      const audio = new Audio(audioUrl)
      playbackAudioRef.current = audio
      setPlayingTaskId(targetTaskId)
      setIsPlayingBack(true)

      audio.onended = () => {
        setPlayingTaskId(null)
        setIsPlayingBack(false)
        playbackAudioRef.current = null
        URL.revokeObjectURL(audioUrl)
      }

      audio.onerror = (e) => {
        console.warn('Audio playback error:', e)
        setPlayingTaskId(null)
        setIsPlayingBack(false)
        playbackAudioRef.current = null
        URL.revokeObjectURL(audioUrl)
      }

      audio.play().catch(err => {
        console.error('Audio play exception:', err)
        setPlayingTaskId(null)
        setIsPlayingBack(false)
        playbackAudioRef.current = null
      })

    } catch (err) {
      console.error('Playback error:', err)
      setPlayingTaskId(null)
      setIsPlayingBack(false)
    }
  }

  // Play ALL recorded tasks in sequence
  const handlePlayAllTasks = () => {
    try {
      if (playbackAudioRef.current) {
        playbackAudioRef.current.pause()
        playbackAudioRef.current = null
      }

      if (playingTaskId === 'all') {
        setPlayingTaskId(null)
        setIsPlayingBack(false)
        return
      }

      const recordedTaskIds = Object.keys(taskAudios).sort((a, b) => Number(a) - Number(b))
      if (recordedTaskIds.length === 0) {
        // If only audioFile exists
        if (audioFile && audioFile instanceof File) {
          handlePlayTaskAudio(activeTaskId)
        }
        return
      }

      let currentIndex = 0
      setPlayingTaskId('all')
      setIsPlayingBack(true)

      const playNext = () => {
        if (currentIndex >= recordedTaskIds.length) {
          setPlayingTaskId(null)
          setIsPlayingBack(false)
          playbackAudioRef.current = null
          return
        }

        const tId = recordedTaskIds[currentIndex]
        const blob = taskAudios[tId]
        if (!blob) {
          currentIndex++
          playNext()
          return
        }

        const url = URL.createObjectURL(blob)
        const audio = new Audio(url)
        playbackAudioRef.current = audio

        audio.onended = () => {
          URL.revokeObjectURL(url)
          currentIndex++
          playNext()
        }

        audio.onerror = () => {
          URL.revokeObjectURL(url)
          currentIndex++
          playNext()
        }

        audio.play().catch(err => {
          console.warn('Play error in sequence:', err)
          currentIndex++
          playNext()
        })
      }

      playNext()

    } catch (err) {
      console.error('Play all error:', err)
      setPlayingTaskId(null)
      setIsPlayingBack(false)
    }
  }

  const handleReplayAudio = () => {
    handlePlayTaskAudio(activeTaskId)
  }

  /* Ultra-Reliable Non-Blocking Web Speech API Synthesizer */
  const handleToggleTTS = () => {
    if (isSpeakingPrompt) {
      stopAllTTS()
      return
    }

    if (!patientModalText) return

    if (!('speechSynthesis' in window)) {
      alert('Text to speech is not supported in this browser.')
      return
    }

    // Cancel previous speech instance
    window.speechSynthesis.cancel()

    const langConfig = SUPPORTED_LANGUAGES.find(l => l.code === selectedLanguage) || SUPPORTED_LANGUAGES[0]
    const loc = LOCALIZED_PROMPTS[selectedLanguage]?.[patientModalText.id]

    const titleToSpeak = loc?.title || patientModalText.title
    const promptToSpeak = loc?.prompt || patientModalText.prompt
    const textToSpeak = `${titleToSpeak}. ${promptToSpeak}`

    const targetLang = langConfig.code === 'auto' ? 'en' : langConfig.code

    // Use setTimeout (60ms) so Chrome's async speechSynthesis.cancel() finishes before starting new utterance
    setTimeout(() => {
      try {
        const utterance = new SpeechSynthesisUtterance(textToSpeak)
        utterance.lang = langConfig.ttsLang
        utterance.rate = 0.88

        const voices = availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices()

        // Find best matching voice for selected locale or fallback to target language prefix
        const matchedVoice = voices.find(v =>
          v.lang.toLowerCase().replace('_', '-').startsWith(langConfig.ttsLang.toLowerCase()) ||
          v.lang.toLowerCase().startsWith(targetLang)
        )

        if (matchedVoice) {
          utterance.voice = matchedVoice
        }

        utterance.onstart = () => {
          setIsSpeakingPrompt(true)
        }

        utterance.onend = () => {
          setIsSpeakingPrompt(false)
        }

        utterance.onerror = (e) => {
          console.warn('SpeechSynthesis Utterance error:', e)
          setIsSpeakingPrompt(false)
        }

        setIsSpeakingPrompt(true)
        window.speechSynthesis.speak(utterance)
      } catch (err) {
        console.error('SpeechSynthesis speak exception:', err)
        setIsSpeakingPrompt(false)
      }
    }, 60)
  }

  /* Font Size Toggle inside Modal */
  const handleCycleTextSize = () => {
    setTextSizeMultiplier(prev => {
      if (prev === 1) return 1.25
      if (prev === 1.25) return 1.5
      return 1
    })
  }

  useEffect(() => {
    if (!patientModalText) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setPatientModalText(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [patientModalText])

  return (
    <VStack gap={5}>
      {/* ── ENHANCED FULLSCREEN PATIENT DISPLAY MODAL ──────────────────────── */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {patientModalText && (
            <MotionVStack
              role="dialog"
              aria-modal="true"
              aria-label="Patient Display Mode"
              gap={0}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setPatientModalText(null)
              }}
              className={`fixed inset-0 z-50 justify-between overflow-y-auto p-6 select-none sm:p-10 ${
                isHighContrast ? `border-4 border-background ${HC_INK}` : 'bg-canvas/95 text-foreground backdrop-blur-sm'
              }`}
            >
            {/* Top Toolbar (Controls & Navigation) */}
            <HStack gap={4} justify="between" vAlign="center" wrap="wrap" className={`shrink-0 border-b pb-4 ${isHighContrast ? 'border-background/60' : 'border-border'}`}>
              <HStack gap={3} vAlign="center" wrap="wrap">
                <Text
                  type="label"
                  weight="semibold"
                  className={`rounded-full px-3 py-1 font-mono uppercase tracking-widest ${
                    isHighContrast ? HC_PAPER : 'border border-border bg-surface text-accent'
                  }`}
                >
                  Patient Display Mode · Task {activeTaskId} of {GUIDED_TASKS.length}
                </Text>
                <Text type="supporting" className={isHighContrast ? 'text-background' : 'text-muted'}>
                  [{SUPPORTED_LANGUAGES.find(l => l.code === selectedLanguage)?.label}]
                </Text>
              </HStack>

              {/* Toolbar Actions: Text Size, Contrast, Multilingual TTS Read Aloud & Close */}
              <HStack gap={2.5} wrap="wrap" vAlign="center">
                <AstryxButton
                  type="button"
                  variant={isHighContrast ? 'primary' : 'secondary'}
                  size="sm"
                  label={`Text Size: ${textSizeMultiplier === 1 ? 'Normal' : textSizeMultiplier === 1.25 ? 'Large' : 'Huge'}`}
                  icon={<Type size={14} aria-hidden="true" />}
                  onClick={handleCycleTextSize}
                  className={isHighContrast ? HC_PAPER : undefined}
                />

                <AstryxButton
                  type="button"
                  variant={isHighContrast ? 'primary' : 'secondary'}
                  size="sm"
                  isIconOnly
                  label="Toggle High Contrast Mode"
                  icon={isHighContrast ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                  onClick={() => setIsHighContrast(prev => !prev)}
                  className={isHighContrast ? HC_PAPER : undefined}
                />

                <AstryxButton
                  type="button"
                  variant={isSpeakingPrompt || isHighContrast ? 'primary' : 'secondary'}
                  size="sm"
                  label={isSpeakingPrompt ? 'Stop Voice' : `Read Aloud (${SUPPORTED_LANGUAGES.find(l => l.code === selectedLanguage)?.code.toUpperCase()})`}
                  icon={isSpeakingPrompt ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
                  onClick={handleToggleTTS}
                  className={isHighContrast ? HC_PAPER : isSpeakingPrompt ? 'border-warning bg-warning/15 text-warning' : undefined}
                />

                <AstryxButton
                  type="button"
                  variant={isHighContrast ? 'primary' : 'secondary'}
                  size="sm"
                  aria-label="Close presentation mode"
                  onClick={() => setPatientModalText(null)}
                  icon={<X size={18} aria-hidden="true" />}
                  label="Close"
                  className={isHighContrast ? HC_PAPER : undefined}
                />
              </HStack>
            </HStack>

            {/* Central Main Content Box */}
            <VStack gap={6} vAlign="center" className="mx-auto my-auto w-full max-w-3xl py-6 text-center">
              <Heading
                level={2}
                className={`font-editorial font-semibold tracking-tight leading-tight ${
                  isHighContrast ? 'text-background' : 'text-foreground'
                } ${
                  textSizeMultiplier === 1.5
                    ? 'text-5xl sm:text-7xl'
                    : textSizeMultiplier === 1.25
                    ? 'text-4xl sm:text-6xl'
                    : 'text-3xl sm:text-5xl'
                }`}
              >
                {displayTitle}
              </Heading>

              <AstryxCard
                padding={8}
                elevation="low"
                className={`w-full text-center leading-relaxed ${
                  isHighContrast ? `border-background ${HC_PAPER}` : 'border-border bg-card text-foreground'
                }`}
              >
                <Text
                  type="large"
                  weight="medium"
                  className={
                    textSizeMultiplier === 1.5
                      ? 'text-3xl sm:text-4xl'
                      : textSizeMultiplier === 1.25
                      ? 'text-2xl sm:text-3xl'
                      : 'text-xl sm:text-2xl'
                  }
                >
                  "{displayPrompt}"
                </Text>
              </AstryxCard>

              {/* Interactive Boston Cookie Theft Picture Scene */}
              {patientModalText.isVisual && <CookieTheftIllustration />}

              {/* In-Modal Direct Voice Recorder Control */}
              <HStack
                gap={4}
                justify="between"
                vAlign="center"
                wrap="wrap"
                className={`mx-auto w-full max-w-md border p-4 ${isHighContrast ? `border-background ${HC_PAPER}` : 'border-border bg-card'}`}
              >
                <AstryxButton
                  type="button"
                  variant={isRecording || isHighContrast ? 'primary' : 'primary'}
                  size="md"
                  label={isRecording ? 'Stop Recording' : completedTaskIds.includes(activeTaskId) ? 'Retake Recording' : 'Start Recording This Task'}
                  icon={isRecording ? <Square size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
                  onClick={handleToggleRecording}
                  className={isHighContrast ? HC_INK : isRecording ? 'bg-danger text-foreground' : undefined}
                />

                {isRecording ? (
                  <HStack gap={1.5} vAlign="center" aria-label="Recording active">
                    {[16, 32, 20, 40, 24, 36, 18].map((h, i) => (
                      /* Bar height is dynamic waveform geometry, not styling chrome. */
                      <VStack
                        key={i}
                        gap={0}
                        className={`w-1.5 rounded-full ${isHighContrast ? 'bg-foreground' : 'bg-danger'}`}
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </HStack>
                ) : completedTaskIds.includes(activeTaskId) ? (
                  <HStack gap={2} vAlign="center">
                    <HStack gap={1} vAlign="center" className={isHighContrast ? 'text-foreground' : 'text-success'}>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <Text type="supporting" weight="semibold">Recorded</Text>
                    </HStack>
                    <AstryxButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      label={`Reset Task ${activeTaskId}`}
                      onClick={handleResetCurrentTask}
                    />
                  </HStack>
                ) : (
                  <Text type="supporting" className={isHighContrast ? 'text-foreground' : 'text-muted'}>
                    {typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
                      ? 'Microphone Ready'
                      : 'Microphone Unavailable — Type or Upload'}
                  </Text>
                )}
              </HStack>
            </VStack>

            {/* Bottom Task Navigation Bar */}
            <HStack gap={3} justify="between" vAlign="center" wrap="wrap" className={`shrink-0 border-t pt-4 ${isHighContrast ? 'border-background/60' : 'border-border'}`}>
              <AstryxButton
                type="button"
                variant={isHighContrast ? 'primary' : 'secondary'}
                size="sm"
                isDisabled={activeTaskId <= 1}
                onClick={() => setActiveTaskId(prev => Math.max(1, prev - 1))}
                icon={<ChevronLeft size={16} aria-hidden="true" />}
                label="Previous Task"
                className={isHighContrast ? HC_PAPER : undefined}
              />

              <HStack gap={1.5} wrap="wrap" justify="center">
                {GUIDED_TASKS.map(t => (
                  <AstryxButton
                    key={t.id}
                    type="button"
                    size="sm"
                    variant={activeTaskId === t.id ? 'primary' : completedTaskIds.includes(t.id) ? 'secondary' : 'ghost'}
                    label={String(t.id)}
                    onClick={() => setActiveTaskId(t.id)}
                    aria-label={`Go to task ${t.id}`}
                    className={isHighContrast && activeTaskId === t.id ? HC_PAPER : 'min-h-8 min-w-8'}
                  />
                ))}
              </HStack>

              <AstryxButton
                type="button"
                variant={isHighContrast ? 'primary' : 'secondary'}
                size="sm"
                isDisabled={activeTaskId >= GUIDED_TASKS.length}
                onClick={() => setActiveTaskId(prev => Math.min(GUIDED_TASKS.length, prev + 1))}
                label="Next Task"
                endContent={<ChevronRight size={16} aria-hidden="true" />}
                className={isHighContrast ? HC_PAPER : undefined}
              />
            </HStack>
          </MotionVStack>
        )}
      </AnimatePresence>,
      document.body
      )}

      {/* ── TOP HEADER BANNER ────────────────────────────────────────────── */}
      <AstryxCard padding={5} elevation="low" className="border border-border bg-card">
        <HStack gap={4} justify="between" vAlign="center" className="flex-col sm:flex-row">
          <HStack gap={3.5} vAlign="center">
            <VStack gap={0} className="h-12 w-12 shrink-0 items-center justify-center border border-border bg-surface text-accent">
              <Mic size={26} aria-hidden="true" />
            </VStack>
            <VStack gap={0.5}>
              <Heading level={2} className="font-editorial text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">
                Speech Biomarker Test
              </Heading>
              <Text type="body" color="secondary">
                Guided voice tasks and automated multilingual acoustic speech transcription
              </Text>
            </VStack>
          </HStack>

          {/* Header Right Actions: Language Selector */}
          <HStack gap={2} vAlign="center" className="self-start rounded-xl border border-border bg-surface px-3.5 py-2 sm:self-auto">
            <Globe size={16} className="shrink-0 text-accent" aria-hidden="true" />
            <Text as="label" htmlFor="speech-language-select" type="supporting" weight="semibold" color="secondary">Language:</Text>
            <select
              id="speech-language-select"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-foreground focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code} className="bg-surface text-foreground">
                  {lang.label}
                </option>
              ))}
            </select>
          </HStack>
        </HStack>
      </AstryxCard>

      {/* ── LIVE VOICE ASSESSMENT & GUIDED TASKS ──────────────────────────── */}
      <VStack gap={4}>
        {/* Guided Speech Task Selector & Patient Presentation Header */}
        <AstryxCard padding={4} elevation="low" className="border border-border bg-surface">
          <VStack gap={3}>
            <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
              <HStack gap={1.5} vAlign="center" wrap="wrap">
                <MessageSquare size={15} className="text-accent" aria-hidden="true" />
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest">Guided Speech Prompts</Text>
                <Text type="supporting" color="secondary" className="font-mono">
                  ({completedTaskIds.length}/{GUIDED_TASKS.length} Completed)
                </Text>
              </HStack>

              <HStack gap={2} vAlign="center" wrap="wrap">
                <AstryxButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  label="Present to Patient"
                  icon={<Maximize2 size={13} aria-hidden="true" />}
                  onClick={() => setPatientModalText(activeTask)}
                />

                {/* Task Checklist Badges */}
                <HStack gap={1}>
                  {GUIDED_TASKS.map(t => {
                    const isDone = completedTaskIds.includes(t.id)
                    const isActive = activeTaskId === t.id
                    const taskLoc = LOCALIZED_PROMPTS[selectedLanguage]?.[t.id]
                    const tooltipTitle = taskLoc?.title || t.title
                    return (
                      <AstryxButton
                        key={t.id}
                        type="button"
                        size="sm"
                        variant={isActive ? 'primary' : isDone ? 'secondary' : 'ghost'}
                        label={isDone && !isActive ? '' : String(t.id)}
                        icon={isDone && !isActive ? <CheckCircle2 size={12} aria-hidden="true" /> : undefined}
                        isIconOnly={isDone && !isActive}
                        aria-label={`Task ${t.id}: ${tooltipTitle}${isDone ? ', completed' : ''}`}
                        onClick={() => setActiveTaskId(t.id)}
                        className="min-h-8 min-w-8"
                      />
                    )
                  })}
                </HStack>
              </HStack>
            </HStack>

            {/* Active Prompt Box */}
            <HStack gap={4} justify="between" vAlign="center" wrap="wrap" className="border border-border bg-card p-3.5">
              <VStack gap={1}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text type="label" weight="semibold" className="text-accent">Task {activeTask.id}: {mainTitle}</Text>
                  {completedTaskIds.includes(activeTask.id) && (
                    <HStack gap={1} vAlign="center" className="rounded-md border border-success/25 bg-success/5 px-2 py-0.5 text-success">
                      <CheckCircle2 size={10} aria-hidden="true" />
                      <Text type="supporting" weight="semibold">Completed</Text>
                    </HStack>
                  )}
                </HStack>
                <Text type="body" weight="medium">{mainPrompt}</Text>
              </VStack>

              <HStack gap={1.5} vAlign="center" className="shrink-0">
                <AstryxButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  label="Fullscreen Patient Mode"
                  icon={<Maximize2 size={15} aria-hidden="true" />}
                  onClick={() => setPatientModalText(activeTask)}
                />

                {activeTaskId < GUIDED_TASKS.length && (
                  <AstryxButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    isIconOnly
                    label="Next Prompt"
                    icon={<ChevronRight size={15} aria-hidden="true" />}
                    onClick={() => setActiveTaskId(prev => prev + 1)}
                  />
                )}
              </HStack>
            </HStack>
          </VStack>
        </AstryxCard>

        {/* Audio Recorder & Controls */}
        <AstryxCard padding={4} elevation="low" className="border border-border bg-surface">
          <VStack gap={3}>
            <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
              <HStack gap={1.5} vAlign="center">
                <Mic size={15} className="text-accent" aria-hidden="true" />
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest">One-Tap Voice Recorder &amp; Live Transcription</Text>
              </HStack>

              {/* Granular Task Reset Actions */}
              <HStack gap={2} wrap="wrap">
                {completedTaskIds.includes(activeTaskId) && (
                  <AstryxButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    label={`Reset Task ${activeTaskId}`}
                    icon={<RotateCcw size={12} aria-hidden="true" />}
                    onClick={handleResetCurrentTask}
                  />
                )}

                {(completedTaskIds.length > 0 || speechText || audioFile) && (
                  <AstryxButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    label="Reset All Tasks"
                    icon={<Trash2 size={12} aria-hidden="true" />}
                    onClick={handleResetAllAssessment}
                  />
                )}
              </HStack>
            </HStack>

            {/* Speech battery checklist — where am I, what's left */}
            <HStack gap={2} wrap="wrap" vAlign="center" className="border border-border bg-card p-2.5" role="group" aria-label="Speech task checklist">
              {GUIDED_TASKS.map(t => {
                const done = completedTaskIds.includes(t.id)
                const active = t.id === activeTaskId
                return (
                  <AstryxButton
                    key={t.id}
                    type="button"
                    size="sm"
                    variant={active ? 'primary' : done ? 'secondary' : 'ghost'}
                    aria-pressed={active}
                    label={`Task ${t.id}: ${t.title}`}
                    icon={done ? <CheckCircle2 size={12} aria-hidden="true" /> : <Text as="span" className={`inline-block h-3.5 w-3.5 rounded-full border ${active ? 'border-primary-foreground' : 'border-border-strong'}`} aria-hidden="true" />}
                    onClick={() => setActiveTaskId(t.id)}
                  />
                )
              })}
              <Text type="supporting" color="secondary" className="ml-auto font-mono">
                {completedTaskIds.length} of {GUIDED_TASKS.length} recorded
              </Text>
            </HStack>

            <Grid columns={{ minWidth: 280, max: 2 }} gap={3} align="center">
              {/* Prominent Record & Playback Controls */}
              <HStack gap={2} justify="between" vAlign="center" wrap="wrap" className="min-h-14 border border-border bg-card p-3.5">
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <AstryxButton
                    type="button"
                    variant={isRecording ? 'primary' : 'primary'}
                    size="sm"
                    label={
                      isRecording
                        ? 'Stop Recording'
                        : completedTaskIds.includes(activeTaskId)
                        ? `Retake Task ${activeTaskId} Recording`
                        : `Start Task ${activeTaskId} Voice Test`
                    }
                    icon={isRecording ? <Square size={15} aria-hidden="true" /> : completedTaskIds.includes(activeTaskId) ? <RotateCcw size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
                    onClick={handleToggleRecording}
                    className={isRecording ? 'bg-danger text-foreground' : undefined}
                  />

                  {/* Elapsed / max recording time — amber as the transcription
                      cap approaches, hard stop at the limit */}
                  {isRecording && (
                    <Text
                      type="supporting"
                      weight="semibold"
                      className={`rounded-lg border px-2.5 py-1.5 font-mono ${
                        recordingSeconds >= WARN_RECORDING_SEC
                          ? 'border-warning/30 bg-warning/10 text-warning'
                          : 'border-border bg-surface text-muted'
                      }`}
                      title={`Transcription supports up to ${MAX_RECORDING_SEC} seconds per recording`}
                    >
                      {formatRecordingTime(recordingSeconds)} / {formatRecordingTime(MAX_RECORDING_SEC)}
                    </Text>
                  )}
                </HStack>

                {/* Animated Waveform Visualizer or Replay Player */}
                {isRecording ? (
                  <HStack gap={1} vAlign="center" aria-label="Recording waveform">
                    {[14, 28, 18, 36, 22, 30, 16, 26].map((h, i) => (
                      /* Bar height is dynamic waveform geometry, not styling chrome. */
                      <VStack key={i} gap={0} className="w-1 rounded-full bg-danger" style={{ height: `${h}px` }} />
                    ))}
                  </HStack>
                ) : completedTaskIds.includes(activeTaskId) || lastRecordedTask === activeTaskId ? (
                  <AstryxButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    label={isPlayingBack ? 'Playing...' : 'Listen Back'}
                    icon={isPlayingBack ? <Volume2 size={13} className="text-accent" aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                    onClick={handleReplayAudio}
                  />
                ) : null}
              </HStack>

              {/* Audio File Dropzone */}
              <DropZone
                accept={{ 'audio/*': ['.mp3', '.wav', '.flac', '.ogg', '.webm'] }}
                label="Upload Audio File"
                hint="WAV, MP3, FLAC, OGG, or WEBM"
                file={audioFile}
                onFile={setAudioFile}
                onClear={() => setAudioFile(null)}
                type="audio"
              />
            </Grid>

            {/* Live Streaming Audio Indicator */}
            {isRecording && (
              <HStack gap={2} vAlign="center" className="border border-danger/20 bg-danger/5 p-2.5 text-danger">
                <Activity size={14} aria-hidden="true" />
                <Text type="supporting" weight="semibold">
                  Live Speech Analysis active ({SUPPORTED_LANGUAGES.find(l => l.code === selectedLanguage)?.label})... Speak clearly into the microphone.
                </Text>
              </HStack>
            )}

            {/* ── ALL RECORDINGS PLAYBACK PANEL ──────────────────────────────── */}
            {(Object.keys(taskAudios).length > 0) && (
              <VStack gap={3} className="border border-border bg-card p-4">
                <HStack gap={2} justify="between" vAlign="center" wrap="wrap">
                  <HStack gap={1.5} vAlign="center">
                    <Volume2 size={14} className="text-accent" aria-hidden="true" />
                    <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest">All Recorded Sessions</Text>
                    <Text type="supporting" color="secondary" className="font-mono normal-case">
                      ({Object.keys(taskAudios).length} recording{Object.keys(taskAudios).length !== 1 ? 's' : ''})
                    </Text>
                  </HStack>

                  {/* Play All Button */}
                  {Object.keys(taskAudios).length > 1 && (
                    <AstryxButton
                      type="button"
                      variant={playingTaskId === 'all' ? 'primary' : 'secondary'}
                      size="sm"
                      label={playingTaskId === 'all' ? 'Stop All' : `Play All (${Object.keys(taskAudios).length})`}
                      icon={playingTaskId === 'all' ? <VolumeX size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                      onClick={handlePlayAllTasks}
                    />
                  )}
                </HStack>

                {/* Individual Task Recordings */}
                <Grid columns={{ minWidth: 260, max: 2 }} gap={2}>
                  {GUIDED_TASKS.filter(t => taskAudios[t.id]).map(t => {
                    const taskLoc = LOCALIZED_PROMPTS[selectedLanguage]?.[t.id]
                    const taskTitle = taskLoc?.title || t.title
                    const isThisPlaying = playingTaskId === t.id
                    return (
                      <HStack
                        key={t.id}
                        gap={2}
                        justify="between"
                        vAlign="center"
                        className={`border px-3 py-2.5 transition-colors duration-150 ease-out ${
                          isThisPlaying ? 'border-accent/40 bg-accent/5' : 'border-border bg-surface'
                        }`}
                      >
                        <HStack gap={2} vAlign="center" className="min-w-0">
                          <VStack gap={0} className={`h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${isThisPlaying ? 'border-accent bg-accent/10 text-accent' : 'border-success/25 bg-success/5 text-success'}`}>
                            <Text type="supporting" weight="semibold">{t.id}</Text>
                          </VStack>
                          <VStack gap={0} className="min-w-0">
                            <Text type="supporting" weight="semibold" className="truncate">{taskTitle}</Text>
                            <Text type="supporting" color="secondary">Task {t.id} · Recorded</Text>
                          </VStack>
                        </HStack>
                        <AstryxButton
                          type="button"
                          size="sm"
                          variant={isThisPlaying ? 'primary' : 'secondary'}
                          label={isThisPlaying ? 'Stop' : 'Listen'}
                          icon={isThisPlaying ? <Square size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
                          onClick={() => handlePlayTaskAudio(t.id)}
                        />
                      </HStack>
                    )
                  })}
                </Grid>
              </VStack>
            )}
          </VStack>
        </AstryxCard>
      </VStack>
    </VStack>
  )
}

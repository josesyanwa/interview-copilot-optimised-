import { create } from 'zustand'

export interface TranscriptEntry {
  id: string
  text: string
  timestamp: number
  isFinal: boolean
}

export interface AnswerEntry {
  id: string
  question: string
  answer: string
  timestamp: number
  isStreaming: boolean
}

export interface AppSettings {
  openaiApiKey: string
  openaiModel: string
  alwaysOnTop: boolean
  windowOpacity: number
  pauseThreshold: number
  autoStart: boolean
  resumeDescription: string
  ttsEnabled: boolean
  ttsRate: number
  ttsVoiceURI: string
}

interface InterviewState {
  // Status
  isCapturing: boolean
  isConnected: boolean
  isInterviewerSpeaking: boolean
  isSpeaking: boolean
  ttsEnabled: boolean
  ttsRate: number
  ttsVoiceURI: string
  isGenerating: boolean
  isProcessingScreenshot: boolean

  // Transcripts
  transcripts: TranscriptEntry[]
  currentTranscript: string

  // Answers
  answers: AnswerEntry[]
  currentAnswer: string
  currentQuestion: string

  // Settings
  settings: AppSettings
  showSettings: boolean

  // History view
  showHistory: boolean

  // Session timer
  isSessionActive: boolean
  sessionStartTime: number | null
  sessionElapsedTime: number // in milliseconds

  // Errors
  error: string | null

  // Actions
  setCapturing: (isCapturing: boolean) => void
  setConnected: (isConnected: boolean) => void
  setInterviewerSpeaking: (isSpeaking: boolean) => void
  setIsSpeaking: (isSpeaking: boolean) => void
  setTtsEnabled: (enabled: boolean) => void
  setGenerating: (isGenerating: boolean) => void
  setProcessingScreenshot: (processing: boolean) => void

  addTranscript: (entry: TranscriptEntry) => void
  setCurrentTranscript: (text: string) => void
  clearTranscripts: () => void

  addAnswer: (entry: AnswerEntry) => void
  updateCurrentAnswer: (chunk: string) => void
  setCurrentQuestion: (question: string) => void
  finalizeAnswer: () => void | Promise<void>
  clearAnswers: () => void

  setSettings: (settings: AppSettings) => void
  updateSettings: (updates: Partial<AppSettings>) => void
  setShowSettings: (show: boolean) => void

  setShowHistory: (show: boolean) => void

  // Session timer actions
  startSession: () => void
  endSession: () => void
  updateSessionTime: (elapsedTime: number) => void

  setError: (error: string | null) => void
  clearAll: () => void
}

const DEFAULT_SETTINGS: AppSettings = {
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
  alwaysOnTop: true,
  windowOpacity: 1.0,
  pauseThreshold: 1000,
  autoStart: false,
  resumeDescription: '',
  ttsEnabled: true,
  ttsRate: 1.15,
  ttsVoiceURI: ''
}

export const useInterviewStore = create<InterviewState>((set, get) => ({
  // Initial state
  isCapturing: false,
  isConnected: false,
  isInterviewerSpeaking: false,
  isSpeaking: false,
  ttsEnabled: DEFAULT_SETTINGS.ttsEnabled,
  ttsRate: DEFAULT_SETTINGS.ttsRate,
  ttsVoiceURI: DEFAULT_SETTINGS.ttsVoiceURI,
  isGenerating: false,
  isProcessingScreenshot: false,

  transcripts: [],
  currentTranscript: '',

  answers: [],
  currentAnswer: '',
  currentQuestion: '',

  settings: DEFAULT_SETTINGS,
  showSettings: false,
  showHistory: false,

  isSessionActive: true,
  sessionStartTime: null,
  sessionElapsedTime: 0,

  error: null,

  // Actions
  setCapturing: (isCapturing) => set({ isCapturing }),
  setConnected: (isConnected) => set({ isConnected }),
  setInterviewerSpeaking: (isInterviewerSpeaking) => set({ isInterviewerSpeaking }),
  setIsSpeaking: (isSpeaking) => set({ isSpeaking }),
  setTtsEnabled: (ttsEnabled) =>
    set((state) => ({
      ttsEnabled,
      settings: { ...state.settings, ttsEnabled }
    })),
  setGenerating: (isGenerating) => set({ isGenerating }),
  setProcessingScreenshot: (processing) => set({ isProcessingScreenshot: processing }),

  addTranscript: (entry) =>
    set((state) => ({
      transcripts: [...state.transcripts.slice(-50), entry] // Keep last 50 entries
    })),

  setCurrentTranscript: (text) => set({ currentTranscript: text }),

  clearTranscripts: () => set({ transcripts: [], currentTranscript: '' }),

  addAnswer: (entry) =>
    set((state) => ({
      answers: [...state.answers, entry],
      currentAnswer: '',
      currentQuestion: entry.question
    })),

  updateCurrentAnswer: (chunk) =>
    set((state) => ({
      currentAnswer: state.currentAnswer + chunk,
      isGenerating: true
    })),

  setCurrentQuestion: (question) => set({ currentQuestion: question }),

  finalizeAnswer: async () => {
    const state = get()
    if (state.currentAnswer && state.currentQuestion) {
      const entry: AnswerEntry = {
        id: Date.now().toString(),
        question: state.currentQuestion,
        answer: state.currentAnswer,
        timestamp: Date.now(),
        isStreaming: false
      }
      set((state) => ({
        answers: [...state.answers.slice(-20), entry], // Keep last 20 answers
        currentAnswer: '',
        currentQuestion: '',
        isGenerating: false
      }))
      // Save to history
      try {
        await window.api.saveHistoryEntry(entry)
      } catch (err) {
        console.error('Failed to save history entry:', err)
      }
    } else {
      set({ isGenerating: false })
    }
  },

  clearAnswers: () => set({ answers: [], currentAnswer: '', currentQuestion: '' }),

  setSettings: (settings) =>
    set({
      settings,
      ttsEnabled: settings.ttsEnabled,
      ttsRate: settings.ttsRate,
      ttsVoiceURI: settings.ttsVoiceURI
    }),

  updateSettings: (updates) =>
    set((state) => {
      const settings = { ...state.settings, ...updates }
      return {
        settings,
        ttsEnabled: settings.ttsEnabled,
        ttsRate: settings.ttsRate,
        ttsVoiceURI: settings.ttsVoiceURI
      }
    }),

  setShowSettings: (show) => set({ showSettings: show }),

  setShowHistory: (show) => set({ showHistory: show }),

  startSession: () =>
    set({
      isSessionActive: true,
      sessionStartTime: Date.now(),
      sessionElapsedTime: 0
    }),

  endSession: () =>
    set((state) => ({
      isSessionActive: false,
      // Keep sessionStartTime and sessionElapsedTime frozen
      sessionStartTime: state.sessionStartTime,
      sessionElapsedTime: state.sessionElapsedTime
    })),

  updateSessionTime: (elapsedTime) =>
    set((state) => {
      if (state.isSessionActive) {
        return { sessionElapsedTime: elapsedTime }
      }
      return state
    }),

  setError: (error) => set({ error }),

  clearAll: () =>
    set({
      transcripts: [],
      currentTranscript: '',
      answers: [],
      currentAnswer: '',
      currentQuestion: '',
      error: null
    })
}))

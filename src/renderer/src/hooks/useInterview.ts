import { useCallback } from 'react'
import {
  AnswerEntry,
  AppSettings,
  TranscriptEntry,
  useInterviewStore
} from '../store/interviewStore'
import { AudioSource, SystemAudioSource, useAudioCapture } from './useAudioCapture'

export interface UseInterviewReturn {
  isCapturing: boolean
  isGenerating: boolean
  isInterviewerSpeaking: boolean
  isSpeaking: boolean
  isProcessingScreenshot: boolean
  transcripts: TranscriptEntry[]
  currentTranscript: string
  answers: AnswerEntry[]
  currentAnswer: string
  currentQuestion: string
  settings: AppSettings
  error: string | null
  audioSource: AudioSource
  systemSources: SystemAudioSource[]
  selectedSystemSourceId: string
  isSessionActive: boolean
  startInterview: (source?: AudioSource, sourceId?: string) => Promise<void>
  stopInterview: () => Promise<void>
  clearHistory: () => Promise<void>
  setAudioSource: (source: AudioSource) => void
  setSelectedSystemSourceId: (sourceId: string) => void
  captureAndAnalyzeScreenshot: () => Promise<void>
}

/**
 * Hook for interview state and actions.
 * NOTE: IPC listeners are set up separately in useInterviewEvents (called from App.tsx)
 */
export function useInterview(): UseInterviewReturn {
  const {
    isCapturing: storeCapturing,
    isGenerating,
    isInterviewerSpeaking,
    isSpeaking,
    isProcessingScreenshot,
    transcripts,
    currentTranscript,
    answers,
    currentAnswer,
    currentQuestion,
    settings,
    error,
    isSessionActive,
    setCapturing,
    setError,
    setProcessingScreenshot,
    clearAll
  } = useInterviewStore()

  const {
    isCapturing: audioCapturing,
    error: audioError,
    audioSource,
    systemSources,
    selectedSystemSourceId,
    startCapture: startAudioCapture,
    stopCapture: stopAudioCapture,
    setAudioSource,
    setSelectedSystemSourceId
  } = useAudioCapture()

  // Sync audio capture state with store
  // This is handled in the component that calls startInterview
  const startInterview = useCallback(
    async (source?: AudioSource, sourceId?: string) => {
      setError(null)
      clearAll()
      try {
        await startAudioCapture(source || audioSource, sourceId)
        setCapturing(true)
      } catch (err) {
        setCapturing(false)
        throw err
      }
    },
    [startAudioCapture, setError, clearAll, audioSource, setCapturing]
  )

  const stopInterview = useCallback(async () => {
    await stopAudioCapture()
    setCapturing(false)
  }, [stopAudioCapture, setCapturing])

  const clearHistory = useCallback(async () => {
    try {
      await window.api.clearHistory()
      clearAll()
    } catch (err) {
      console.error('Failed to clear history:', err)
    }
  }, [clearAll])

  const captureAndAnalyzeScreenshot = useCallback(async () => {
    try {
      setError(null)
      setProcessingScreenshot(true)

      // Capture screenshot
      const captureResult = await window.api.captureScreenshot()

      if (!captureResult.success || !captureResult.imageData) {
        throw new Error(captureResult.error || 'Failed to capture screenshot')
      }

      // Analyze screenshot
      const analysisResult = await window.api.analyzeScreenshot(captureResult.imageData)

      if (!analysisResult.success) {
        throw new Error(analysisResult.error || 'Failed to analyze screenshot')
      }

      if (!analysisResult.isQuestion) {
        setError(analysisResult.message || 'No interview question detected in the screenshot')
      }
      // If question is detected, the answer generation will be handled by event listeners
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to process screenshot'
      setError(errorMessage)
      console.error('Screenshot capture/analysis error:', err)
    } finally {
      setProcessingScreenshot(false)
    }
  }, [setError, setProcessingScreenshot])

  return {
    // State
    isCapturing: storeCapturing || audioCapturing,
    isGenerating,
    isInterviewerSpeaking,
    isSpeaking,
    isProcessingScreenshot,
    transcripts,
    currentTranscript,
    answers,
    currentAnswer,
    currentQuestion,
    settings,
    error: error || audioError,
    audioSource,
    systemSources,
    selectedSystemSourceId,
    isSessionActive,

    // Actions
    startInterview,
    stopInterview,
    clearHistory,
    setAudioSource,
    setSelectedSystemSourceId,
    captureAndAnalyzeScreenshot
  }
}

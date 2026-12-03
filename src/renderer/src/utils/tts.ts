const DEFAULT_RATE = 1.15

let bufferedText = ''
let queuedSentences: string[] = []
let currentUtterance: SpeechSynthesisUtterance | null = null
let selectedVoiceURI = ''
let speechRate = DEFAULT_RATE
let speakingListener: ((isSpeaking: boolean) => void) | null = null
let speechStreamStopped = false

function getSpeechSynthesis(): SpeechSynthesis | null {
  return typeof window === 'undefined' ? null : window.speechSynthesis
}

function notifySpeaking(isSpeaking: boolean): void {
  speakingListener?.(isSpeaking)
}

function findSentenceEnd(text: string): number {
  let insideCodeBlock = false

  for (let index = 0; index < text.length; index += 1) {
    if (text.startsWith('```', index)) {
      insideCodeBlock = !insideCodeBlock
      index += 2
      continue
    }

    if (insideCodeBlock || !'.?!'.includes(text[index])) continue

    let boundary = index + 1
    while (boundary < text.length && /["')\]]/.test(text[boundary])) boundary += 1
    if (boundary === text.length || /\s/.test(text[boundary])) return boundary
  }

  return -1
}

function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?(?:```|$)/g, ' See the code snippet on screen. ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/[`*_~]/g, '')
    .replace(/\\([\\`*_{}[\]()#+.!-])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function speakNext(): void {
  const synthesis = getSpeechSynthesis()
  if (!synthesis || currentUtterance || queuedSentences.length === 0) return

  const text = queuedSentences.shift()
  if (!text) return

  const utterance = new SpeechSynthesisUtterance(text)
  const voice = synthesis.getVoices().find((candidate) => candidate.voiceURI === selectedVoiceURI)
  if (voice) utterance.voice = voice
  utterance.rate = Math.max(0.8, Math.min(1.5, speechRate))
  currentUtterance = utterance

  utterance.onstart = () => {
    if (currentUtterance === utterance) notifySpeaking(true)
  }
  utterance.onend = () => {
    if (currentUtterance !== utterance) return
    currentUtterance = null
    if (queuedSentences.length > 0) {
      speakNext()
    } else {
      notifySpeaking(false)
    }
  }
  utterance.onerror = (event) => {
    if (currentUtterance !== utterance) return
    currentUtterance = null
    if (event.error !== 'canceled' && event.error !== 'interrupted') {
      console.error('Speech synthesis failed:', event.error)
    }
    if (queuedSentences.length > 0) {
      speakNext()
    } else {
      notifySpeaking(false)
    }
  }

  notifySpeaking(true)
  synthesis.speak(utterance)
}

function enqueueCompleteSentences(): void {
  let sentenceEnd = findSentenceEnd(bufferedText)

  while (sentenceEnd !== -1) {
    const sentence = stripMarkdown(bufferedText.slice(0, sentenceEnd))
    bufferedText = bufferedText.slice(sentenceEnd).trimStart()
    if (sentence) queuedSentences.push(sentence)
    sentenceEnd = findSentenceEnd(bufferedText)
  }

  speakNext()
}

export function speakChunk(text: string): void {
  if (!getSpeechSynthesis() || !text || speechStreamStopped) return
  bufferedText += text
  enqueueCompleteSentences()
}

export function finishSpeaking(): void {
  if (!getSpeechSynthesis() || speechStreamStopped) return
  enqueueCompleteSentences()
  const remainder = stripMarkdown(bufferedText)
  bufferedText = ''
  if (remainder) queuedSentences.push(remainder)
  speakNext()
}

export function stopSpeaking(): void {
  speechStreamStopped = true
  bufferedText = ''
  queuedSentences = []
  currentUtterance = null
  getSpeechSynthesis()?.cancel()
  notifySpeaking(false)
}

export function beginSpeechStream(): void {
  speechStreamStopped = false
}

export function pauseOrResume(): void {
  const synthesis = getSpeechSynthesis()
  if (!synthesis) return
  if (synthesis.paused) {
    synthesis.resume()
  } else if (synthesis.speaking) {
    synthesis.pause()
  }
}

export function setSpeechOptions(voiceURI: string, rate: number): void {
  selectedVoiceURI = voiceURI
  speechRate = Math.max(0.8, Math.min(1.5, rate))
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  return getSpeechSynthesis()?.getVoices() ?? []
}

export function subscribeToVoicesChanged(
  callback: (voices: SpeechSynthesisVoice[]) => void
): () => void {
  const synthesis = getSpeechSynthesis()
  if (!synthesis) return () => undefined

  const handleVoicesChanged = (): void => callback(synthesis.getVoices())
  synthesis.addEventListener('voiceschanged', handleVoicesChanged)
  return () => synthesis.removeEventListener('voiceschanged', handleVoicesChanged)
}

export function setSpeakingListener(listener: ((isSpeaking: boolean) => void) | null): void {
  speakingListener = listener
}

function tts(word: string) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(word)
  u.lang = 'en-US'
  u.rate = 0.85
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

/** 사전 음원이 있으면 그것을, 없거나 재생이 안 되면 기기 내장 음성으로 읽어 준다 */
export function pronounce(word: string, audioUrl?: string) {
  if (!audioUrl) return tts(word)
  const a = new Audio(audioUrl)
  a.play().catch(() => tts(word))
}

// 발음 재생.
// 1) 사전이 알려 준 음원 파일이 있으면 먼저(짧게만 기다림)  2) 기기 내장 음성(speechSynthesis)
// 아이폰은 기기 음성을 「사용자가 누른 순간」에만 허락하는 경우가 있어서,
//  - 음원이 없으면 누르는 즉시(같은 처리 안에서) 기기 음성을 시작하고
//  - 앱을 처음 터치할 때 소리 없는 음성을 한 번 틀어 이후 호출이 막히지 않게 한다.

export type PlayResult = { how: 'audio' } | { how: 'tts' } | { how: 'none'; reason: string }

const hasSynth = () => typeof window !== 'undefined' && 'speechSynthesis' in window

let voices: SpeechSynthesisVoice[] = []
function loadVoices() {
  if (hasSynth()) voices = window.speechSynthesis.getVoices()
}

export function voiceCount(): number {
  loadVoices()
  return voices.length
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  if (!voices.length) loadVoices()
  return voices.find((v) => v.lang === 'en-US') ?? voices.find((v) => v.lang.toLowerCase().startsWith('en'))
}

/** 앱 시작 때 한 번 부른다 */
export function initSpeech() {
  if (!hasSynth()) return
  loadVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
  const unlock = () => {
    try {
      const u = new SpeechSynthesisUtterance('a')
      u.volume = 0
      window.speechSynthesis.speak(u)
    } catch {
      /* 무시 */
    }
  }
  window.addEventListener('pointerdown', unlock, { capture: true, once: true })
}

let el: HTMLAudioElement | null = null
function player(): HTMLAudioElement {
  // 한 번 사용자 탭으로 풀린 같은 요소를 계속 써야 iOS가 이어서 재생을 허락한다
  el ??= new Audio()
  return el
}

function tryPlay(url: string, waitMs: number): Promise<boolean> {
  const a = player()
  const abs = new URL(url, location.href).href
  return new Promise((resolve) => {
    let done = false
    const finish = (ok: boolean) => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      a.removeEventListener('playing', onPlay)
      a.removeEventListener('error', onErr)
      resolve(ok)
    }
    // 앞 음원이 실패하며 늦게 보낸 신호를 지금 음원의 것으로 착각하지 않도록, 이 주소를 재생 중일 때만 받는다
    const onPlay = () => a.src === abs && finish(true)
    const onErr = () => a.src === abs && finish(false)
    const timer = window.setTimeout(() => finish(false), waitMs)
    a.addEventListener('playing', onPlay)
    a.addEventListener('error', onErr)
    a.src = url
    a.play().catch(() => finish(false))
  })
}

const REASONS: Record<string, string> = {
  'not-allowed': '브라우저가 소리 재생을 허락하지 않았어요',
  'synthesis-failed': '음성을 만들지 못했어요',
  'synthesis-unavailable': '이 기기에 영어 음성이 없어요',
  'audio-busy': '다른 소리가 재생 중이에요',
  'audio-hardware': '오디오 장치 문제예요',
  'language-unavailable': '영어 음성이 설치돼 있지 않아요',
  'voice-unavailable': '영어 음성을 쓸 수 없어요',
  interrupted: '재생이 중간에 끊겼어요',
  canceled: '재생이 취소됐어요',
  timeout: '음성이 시작되지 않았어요',
}

/** 기기 음성으로 읽기. 실제로 시작(start 신호)해야 성공으로 본다. */
export function deviceVoice(text: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  return new Promise((resolve) => {
    if (!hasSynth()) return resolve({ ok: false, reason: '이 브라우저에는 기기 음성 기능이 없어요' })
    const synth = window.speechSynthesis
    let settled = false
    const done = (r: { ok: true } | { ok: false; reason: string }) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      resolve(r)
    }
    const timer = window.setTimeout(() => done({ ok: false, reason: REASONS.timeout }), 2500)
    try {
      if (synth.speaking || synth.pending) synth.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'en-US'
      u.rate = 0.9
      const v = pickVoice()
      if (v) u.voice = v
      u.onstart = () => done({ ok: true })
      u.onerror = (e) => done({ ok: false, reason: REASONS[e.error] ?? `오류(${e.error})` })
      synth.speak(u)
      if (synth.paused) synth.resume()
    } catch (e) {
      done({ ok: false, reason: (e as Error).message || '알 수 없는 오류' })
    }
  })
}

/** 반드시 사용자가 누른 직후(클릭 처리 중)에 불러야 한다 */
export async function pronounce(text: string, audioUrl?: string): Promise<PlayResult> {
  if (audioUrl && (await tryPlay(audioUrl, 2500))) return { how: 'audio' }
  const r = await deviceVoice(text)
  return r.ok ? { how: 'tts' } : { how: 'none', reason: r.reason }
}

/** 설정 화면의 「소리 테스트」 */
export async function soundTest(): Promise<string> {
  const n = voiceCount()
  const r = await deviceVoice('Hello. This is a sound test.')
  if (r.ok) return `음성 ${n}개 발견. 재생을 시작했어요. 지금 소리가 들렸나요? 안 들리면 폰 볼륨과 무음 스위치, 이 앱을 연 브라우저(인앱 브라우저라면 사파리)를 확인해 보세요.`
  return `음성 ${n}개 발견. 하지만 재생이 시작되지 않았어요: ${r.reason}.`
}

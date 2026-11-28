// 발음 재생. 아이폰은 무음 스위치가 켜져 있으면 기기 내장 음성(speechSynthesis)이 소리를 내지 않는다.
// 그래서 음원 파일(<audio>)을 먼저 시도하고, 기기 음성은 마지막 수단으로만 쓴다.
//  1) 사전이 알려 준 음원  2) Google 번역 음성 파일(비공식 주소라 언젠가 막힐 수 있음)  3) 기기 음성

export type Played = 'audio' | 'tts' | 'none'

let el: HTMLAudioElement | null = null
function player(): HTMLAudioElement {
  // 한 번 사용자 탭으로 풀린 같은 요소를 계속 써야 iOS가 이어서 재생을 허락한다
  el ??= new Audio()
  return el
}

function tryPlay(url: string): Promise<boolean> {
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
    const timer = window.setTimeout(() => finish(false), 5000)
    a.addEventListener('playing', onPlay)
    a.addEventListener('error', onErr)
    a.src = url
    a.play().catch(() => finish(false))
  })
}

function googleTts(text: string): string {
  return `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${encodeURIComponent(text)}`
}

function deviceVoice(text: string): boolean {
  if (!('speechSynthesis' in window)) return false
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
  return true
}

/** 반드시 사용자가 누른 직후(클릭 처리 중)에 불러야 한다 */
export async function pronounce(text: string, audioUrl?: string): Promise<Played> {
  const urls: string[] = []
  if (audioUrl) urls.push(audioUrl)
  if (text.length <= 200) urls.push(googleTts(text))
  for (const u of urls) {
    if (await tryPlay(u)) return 'audio'
  }
  return deviceVoice(text) ? 'tts' : 'none'
}

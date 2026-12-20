// (아이폰 앱) 읽기 화면 ↔ 영상 칸의 유튜브 플레이어. 영상은 중계 페이지(public/player.html) 안에 있어서 메시지로 주고받는다.
// 보내는 것: { er: 'yt-cmd', cmd: 'seek' | 'play' | 'pause' | 'rate', t?, r? }
// 받는 것: { er: 'yt', type: 'ready' } · { er: 'yt', type: 'time', t, state }  (state: 1 재생 · 2 멈춤 · 0 끝 · 3 불러오는 중)

export interface VideoTime {
  t: number
  state: number
}
export type VideoCmd = { cmd: 'seek'; t: number } | { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'rate'; r: number }

let frame: HTMLIFrameElement | null = null
let ready = false
let queue: VideoCmd[] = []
const subs = new Set<(v: VideoTime) => void>()

function post(c: VideoCmd) {
  frame?.contentWindow?.postMessage({ er: 'yt-cmd', ...c }, '*')
}

/** 영상 칸의 iframe이 생기거나 없어질 때 부른다 */
export function setVideoFrame(el: HTMLIFrameElement | null) {
  if (el === frame) return
  frame = el
  ready = false
  queue = []
}

/** 플레이어가 준비되기 전이면 모아 두었다가 준비되면 보낸다(접힌 영상을 펼친 직후 등) */
export function sendVideo(c: VideoCmd) {
  if (ready) post(c)
  else {
    // 같은 종류는 마지막 것만 남긴다
    queue = queue.filter((q) => q.cmd !== c.cmd)
    queue.push(c)
  }
}

export function onVideoTime(f: (v: VideoTime) => void): () => void {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', (e) => {
    const d = e.data as { er?: string; type?: string; t?: number; state?: number } | null
    if (!d || d.er !== 'yt' || !frame || e.source !== frame.contentWindow) return
    if (d.type === 'ready') {
      ready = true
      const q = queue
      queue = []
      q.forEach(post)
    } else if (d.type === 'time' && typeof d.t === 'number') {
      const v = { t: d.t, state: d.state ?? -1 }
      subs.forEach((f) => f(v))
    }
  })
}

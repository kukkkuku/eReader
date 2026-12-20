import { useRef } from 'react'
import { Play } from 'lucide-react'
import { mediaKind } from '../lib/media'
import { isNative } from '../lib/nativeBridge'
import { setVideoElement, setVideoFrame } from '../lib/videoBridge'

// 아이폰 앱(app:// 주소)에서는 유튜브 · TED 임베드가 「오류 153」으로 막혀서, https 주소의 중계 페이지(public/player.html) 안에 넣어 연다
const RELAY = 'https://kukkkuku.github.io/eReader/player.html?u='
const viaRelay = (url: string) => (isNative() && /^https:\/\//i.test(url) ? RELAY + encodeURIComponent(url) : url)

const MIN_H = 90

/** 영상 칸의 속: 영상 파일(video) · 임베드 창(iframe) */
function Frame({ url, className }: { url: string; className: string }) {
  if (mediaKind(url) === 'video') {
    return <video ref={setVideoElement} src={url} controls playsInline preload="metadata" className={`${className} bg-black`} data-testid="video-frame" />
  }
  // 아이폰 앱의 유튜브는 중계 페이지가 플레이어를 다룰 수 있게 해 둔다(읽는 문장과 영상 잇기 · 섀도잉)
  const relayed = viaRelay(url) !== url
  return <iframe ref={relayed ? setVideoFrame : undefined} src={viaRelay(url)} title="영상" className={`${className} border-0`} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen data-testid="video-frame" />
}

/** 읽기 화면 위쪽(가로로 넓은 화면은 왼쪽)에 띄우는 영상. 손잡이를 끌어 크기를 조절하고, 접으면 얇은 줄만 남는다. */
export default function VideoPanel({
  url,
  wide,
  maxW,
  folded,
  height,
  onHeight,
  onFold,
  onSettings,
}: {
  url: string
  wide: boolean
  /** 옆으로 나눌 때 영상 폭의 위쪽 한계(보이는 높이 × 16/9). 낮은 가로 화면에서 영상이 위아래로 넘치지 않게 한다 */
  maxW?: number
  folded: boolean
  height: number
  /** 끄는 동안(commit=false)과 놓았을 때(commit=true) */
  onHeight: (h: number, commit: boolean) => void
  onFold: (f: boolean) => void
  onSettings: () => void
}) {
  const drag = useRef<{ y: number; h: number } | null>(null)
  const pill = 'rounded-full bg-black/55 px-2.5 py-1 text-[11.5px] font-bold text-white active:bg-black/75'

  const line = 'rounded-full border border-neutral-300 bg-paper px-2.5 py-1 text-[11.5px] font-bold text-neutral-600 active:bg-neutral-100'

  if (mediaKind(url) === 'audio') {
    // 오디오 파일: 얇은 재생 막대 한 줄(크기 조절 · 접기 없음)
    return (
      <div className="flex flex-none items-center gap-2 bg-[#2b2f36] px-3 py-2" data-testid="video-panel" data-mode="audio">
        <audio ref={setVideoElement} src={url} controls preload="metadata" className="h-9 min-w-0 flex-1" data-testid="audio-frame" />
        <button type="button" onClick={onSettings} data-testid="video-settings" className={pill}>
          설정
        </button>
      </div>
    )
  }

  if (wide) {
    // 가로로 넓은 화면: 왼쪽에 영상(16:9), 오른쪽이 글
    return (
      <div className="relative flex w-[46%] flex-none items-center justify-center overflow-hidden bg-black" style={{ maxWidth: maxW }} data-testid="video-panel" data-mode="side">
        <Frame url={url} className="aspect-video max-h-full w-full" />
        <div className="absolute right-2 top-2 flex gap-1.5">
          <button type="button" onClick={onSettings} data-testid="video-settings" className={pill}>
            설정
          </button>
        </div>
      </div>
    )
  }

  if (folded) {
    return (
      <div className="flex h-11 flex-none items-center gap-2.5 bg-[#2b2f36] px-3 text-white" data-testid="video-panel" data-mode="folded">
        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[#2b2f36]">
          <Play size={13} fill="currentColor" className="ml-px" />
        </span>
        <span className="text-[13px] font-bold">영상 보기</span>
        <button type="button" onClick={() => onFold(false)} data-testid="video-unfold" className="ml-auto rounded-full border border-white/50 px-3 py-1 text-xs font-bold active:bg-white/20">
          펼치기
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="relative flex-none bg-black" style={{ height }} data-testid="video-panel" data-mode="top">
        <Frame url={url} className="h-full w-full" />
      </div>
      {/* 단추는 영상 밖에 둔다: 영상 위에 두면 유튜브의 자막 · 설정 단추와 겹친다 */}
      <div className="rd-grip relative flex-none">
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="영상 크기 조절"
        data-testid="video-grip"
        className="flex h-9 cursor-row-resize items-center justify-center border-b border-neutral-200 bg-[color:var(--rd-bg)]"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, h: height }
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          onHeight(Math.max(MIN_H, Math.min(Math.round(window.innerHeight * 0.6), d.h + e.clientY - d.y)), false)
        }}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          if (d) onHeight(Math.max(MIN_H, Math.min(Math.round(window.innerHeight * 0.6), d.h + e.clientY - d.y)), true)
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <i className="block h-[5px] w-11 rounded-full bg-neutral-300" />
      </div>
        <div className="absolute inset-y-0 right-2 flex items-center gap-1.5">
          <button type="button" onClick={() => onFold(true)} data-testid="video-fold" className={line}>
            접기
          </button>
          <button type="button" onClick={onSettings} data-testid="video-settings" className={line}>
            영상 설정
          </button>
        </div>
      </div>
    </>
  )
}

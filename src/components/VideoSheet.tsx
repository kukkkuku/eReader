import { X } from 'lucide-react'

export const VIDEO_SIZES = [
  { id: 'small', label: '작게', f: 0.42 },
  { id: 'medium', label: '보통', f: 0.5625 },
  { id: 'large', label: '크게', f: 0.75 },
] as const

/** 영상 크기 단계(화면 폭에 대한 비율)의 높이(px) */
export const videoPreset = (f: number) => Math.round(Math.min(window.innerWidth * f, window.innerHeight * 0.55))

/** 영상 설정: 크기 3단계 · 이 책의 영상 보이기/끄기 · 안내 */
export default function VideoSheet({ height, off, audio = false, synced = false, onSize, onOff, onClose }: { height: number; off: boolean; audio?: boolean; synced?: boolean; onSize: (h: number) => void; onOff: (v: boolean) => void; onClose: () => void }) {
  const seg = (on: boolean) => `flex-1 rounded-xl border-[1.5px] py-2 text-center text-[13px] font-bold ${on ? 'border-forest bg-forest-soft text-forest' : 'border-neutral-300 bg-white text-neutral-600'}`
  return (
    <>
      <div className="fixed inset-0 z-[39] bg-black/30" onClick={onClose} />
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl rounded-t-3xl border-t border-neutral-200 bg-paper px-4 pt-4 shadow-2xl"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
        role="dialog"
        aria-label="영상 설정"
        data-testid="video-sheet"
      >
        <div className="flex items-center justify-between">
          <p className="text-[17px] font-bold">{audio ? '오디오 설정' : '영상 설정'}</p>
          <button type="button" onClick={onClose} aria-label="닫기" data-testid="video-sheet-close" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-200">
            <X size={22} />
          </button>
        </div>
        {!audio && <p className="mb-1.5 mt-3 text-xs font-bold text-forest">영상 크기</p>}
        <div className={audio ? 'hidden' : 'flex gap-1.5'}>
          {VIDEO_SIZES.map((s) => {
            const h = videoPreset(s.f)
            return (
              <button key={s.id} type="button" onClick={() => onSize(h)} aria-pressed={Math.abs(height - h) < 8} data-testid="video-size" data-size={s.id} className={seg(Math.abs(height - h) < 8)}>
                {s.label}
              </button>
            )
          })}
        </div>
        <p className="mb-1.5 mt-4 text-xs font-bold text-forest">{audio ? '이 책의 오디오' : '이 책의 영상'}</p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => onOff(false)} aria-pressed={!off} data-testid="video-show" className={seg(!off)}>
            보이기
          </button>
          <button type="button" onClick={() => onOff(true)} aria-pressed={off} data-testid="video-hide" className={seg(off)}>
            끄기
          </button>
        </div>
        <p className="mt-3 rounded-xl bg-[#f6f1e1] px-3 py-2 text-[11.5px] leading-relaxed text-neutral-600">
          {audio ? '오디오' : '영상'}는 원래 사이트의 서버에서 재생돼요(인터넷이 필요해요).
          <br />
          {synced
            ? `아래 🎧를 누르면 ${audio ? '오디오' : '영상'}로 들으며 읽는 문장을 따라가요. 섀도잉도 켤 수 있어요.`
            : `${audio ? '오디오' : '영상'} 시간에 맞춰 글이 따라 움직이지는 않아요. 글은 글대로 읽고, ${audio ? '오디오' : '영상'}는 옆에서 틀어 두는 방식이에요.`}
        </p>
      </div>
    </>
  )
}

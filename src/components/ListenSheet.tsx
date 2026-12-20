import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { englishVoices, type VoiceInfo } from '../lib/listen'

export const RATES = [0.7, 0.85, 1, 1.15, 1.3] as const
/** 영상 · 오디오로 들을 때(유튜브와 같은 속도 단계) */
export const MEDIA_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const
export const SLEEPS = [0, 10, 20, 30] as const

interface Props {
  rate: number
  /** 영상 · 오디오로 듣는 중: 유튜브식 속도, 기기 목소리 고르기는 숨긴다 */
  media?: boolean
  voice: string
  turn: boolean
  sleepMin: number
  onRate: (r: number) => void
  onVoice: (uri: string) => void
  onTurn: (v: boolean) => void
  onSleep: (m: number) => void
  /** 영상 · 오디오로 들을 때: 섀도잉에서 따라 말할 시간(문장 길이의 배수, 0은 누를 때까지) */
  shadowMul?: number
  onShadowMul?: (v: number) => void
  /** (앱) 섀도잉에서 내 목소리 녹음 */
  rec?: boolean
  onRec?: (v: boolean) => void
  onClose: () => void
}

/** 듣기 설정: 속도 · 목소리(이 기기의 영어 음성) · 잠자기 타이머 · 쪽 자동 넘김 */
export default function ListenSheet({ rate, media = false, voice, turn, sleepMin, onRate, onVoice, onTurn, onSleep, shadowMul, onShadowMul, rec, onRec, onClose }: Props) {
  const [voices, setVoices] = useState<VoiceInfo[]>(englishVoices)
  useEffect(() => {
    const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
    if (!synth) return
    const upd = () => setVoices(englishVoices())
    synth.addEventListener?.('voiceschanged', upd)
    upd()
    return () => synth.removeEventListener?.('voiceschanged', upd)
  }, [])
  const seg = (on: boolean) => `flex-1 rounded-xl border-[1.5px] py-2 text-center text-[13px] font-bold ${on ? 'border-forest bg-forest-soft text-forest' : 'border-neutral-300 bg-white text-neutral-600'}`
  return (
    <>
      <div className="fixed inset-0 z-[39] bg-black/30" onClick={onClose} />
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-3xl border-t border-neutral-200 bg-paper px-4 pt-4 shadow-2xl"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
        role="dialog"
        aria-label="듣기 설정"
        data-testid="listen-sheet"
      >
        <div className="flex items-center justify-between">
          <p className="text-[17px] font-bold">듣기 설정</p>
          <button type="button" onClick={onClose} aria-label="닫기" data-testid="listen-sheet-close" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-200">
            <X size={22} />
          </button>
        </div>

        <p className="mb-1.5 mt-3 text-xs font-bold text-forest">{media ? '재생 속도 (영상 · 오디오)' : '속도'}</p>
        <div className="flex gap-1.5" data-testid="listen-rates">
          {(media ? MEDIA_RATES : RATES).map((r) => (
            <button key={r} type="button" onClick={() => onRate(r)} aria-pressed={rate === r} data-testid="listen-rate" data-rate={r} className={seg(rate === r)}>
              {r}x
            </button>
          ))}
        </div>

        {media && <p className="mt-1.5 text-[11.5px] leading-snug text-neutral-400">섀도잉할 때 느리게 하면 따라 말할 시간도 그만큼 길어져요.</p>}
        {shadowMul !== undefined && onShadowMul && (
          <>
            <p className="mb-1.5 mt-4 text-xs font-bold text-forest">섀도잉: 따라 말할 시간</p>
            <div className="flex gap-1.5" data-testid="shadow-waits">
              {(
                [
                  [1, '짧게'],
                  [1.5, '보통'],
                  [2, '길게'],
                  [0, '누를 때까지'],
                ] as [number, string][]
              ).map(([v, t]) => (
                <button key={v} type="button" onClick={() => onShadowMul(v)} aria-pressed={shadowMul === v} data-testid="shadow-wait" data-mul={v} className={seg(shadowMul === v)}>
                  {t}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-neutral-400">한 문장이 끝나면 멈춰요. 짧게는 문장 길이만큼, 보통은 1.5배, 길게는 2배를 기다린 뒤 다음 문장을 틀어요. 「누를 때까지」는 「다음 문장」을 누르면 넘어가요.</p>
          </>
        )}
        {rec !== undefined && onRec && (
          <>
            <p className="mb-1.5 mt-4 text-xs font-bold text-forest">섀도잉: 내 목소리 녹음</p>
            <div className="flex gap-1.5" data-testid="shadow-rec">
              <button type="button" onClick={() => onRec(true)} aria-pressed={rec} className={seg(rec)}>
                켜기
              </button>
              <button type="button" onClick={() => onRec(false)} aria-pressed={!rec} className={seg(!rec)}>
                끄기
              </button>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-neutral-400">따라 말하는 동안 녹음해서 바로 한 번 들려줘요. 다음 문장으로 가면 지우고, 저장하지 않아요.</p>
          </>
        )}
        {!media && (
        <>
        <p className="mb-1.5 mt-4 text-xs font-bold text-forest">목소리 (이 기기의 영어 음성)</p>
        {voices.length === 0 ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
            이 기기에서 영어 음성을 찾지 못했어요. 기기 설정에서 영어 음성을 받으면 여기에 나와요.
            <br />
            <span className="text-xs">설정 → 손쉬운 사용 → 말하기 콘텐츠 → 음성 → 영어</span>
          </p>
        ) : (
          <div className="max-h-52 space-y-1.5 overflow-y-auto" data-testid="listen-voices">
            {voices.map((v) => {
              const on = voice ? voice === v.uri : v === voices[0]
              return (
                <button
                  key={v.uri}
                  type="button"
                  onClick={() => onVoice(v.uri)}
                  aria-pressed={on}
                  data-testid="listen-voice"
                  className={`flex w-full items-center gap-2 rounded-xl border-[1.5px] px-3 py-2.5 text-left text-[14px] font-bold ${on ? 'border-forest bg-forest-soft' : 'border-neutral-300 bg-white'}`}
                >
                  <span className="min-w-0 truncate">{v.name}</span>
                  <span className="ml-auto flex-none text-[11.5px] font-normal text-neutral-500">
                    {v.region}
                    {v.hq && ' · 고품질'}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <p className="mt-1.5 text-[11.5px] leading-snug text-neutral-400">목소리가 어색하면 기기 설정에서 고품질 음성을 받으세요(설정 → 손쉬운 사용 → 말하기 콘텐츠 → 음성 → 영어).</p>
        </>
        )}

        <p className="mb-1.5 mt-4 text-xs font-bold text-forest">잠자기 타이머</p>
        <div className="flex gap-1.5" data-testid="listen-sleeps">
          {SLEEPS.map((m) => (
            <button key={m} type="button" onClick={() => onSleep(m)} aria-pressed={sleepMin === m} data-testid="listen-sleep" data-min={m} className={seg(sleepMin === m)}>
              {m === 0 ? '끔' : `${m}분`}
            </button>
          ))}
        </div>

        <button type="button" role="switch" aria-checked={turn} onClick={() => onTurn(!turn)} data-testid="listen-turn" className="mt-4 flex w-full items-center justify-between text-[14px] font-bold">
          <span>읽는 쪽으로 자동 넘김</span>
          <span className={`relative h-[23px] w-10 rounded-full transition-colors ${turn ? 'bg-forest' : 'bg-neutral-300'}`}>
            <span className={`absolute top-[3px] h-[17px] w-[17px] rounded-full bg-white transition-all ${turn ? 'right-[3px]' : 'left-[3px]'}`} />
          </span>
        </button>
      </div>
    </>
  )
}

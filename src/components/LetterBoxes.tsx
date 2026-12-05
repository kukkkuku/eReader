import { useEffect, useRef, useState } from 'react'

export interface Part {
  ch: string
  /** 글자 칸 번호(0부터). 하이픈 · 아포스트로피 · 공백은 null(입력하지 않고 그대로 보여 줌) */
  slot: number | null
}

/** 정답을 글자 칸과 기호로 나눈다 */
export function splitTarget(target: string): { parts: Part[]; n: number } {
  let n = 0
  const parts = [...target].map((ch) => (/\p{L}/u.test(ch) ? { ch, slot: n++ } : { ch, slot: null }))
  return { parts, n }
}

interface Props {
  target: string
  /** 사용자가 친 글자(공개되지 않은 칸에 차례로 들어감) */
  typed: string
  /** 힌트로 공개된 칸 번호 */
  revealed: number[]
  onTyped: (v: string) => void
  onSubmit: () => void
  /** 채점이 끝난 뒤에는 입력을 막고 맞고 틀린 칸을 색으로 보여 준다 */
  checked: boolean
  /** 바깥(힌트 버튼 등)에서 입력창으로 포커스를 돌려줄 수 있게 */
  inputRef?: React.RefObject<HTMLInputElement>
}

const SEP = 12 // 하이픈 · 아포스트로피 한 개의 폭
const SPACE = 14 // 단어 사이 공백의 폭

/** 밑줄 한 줄이 곧 입력칸: 밑줄을 누르고 한 글자씩 치면 차례로 채워진다. 글자 수에 맞춰 밑줄 폭을 줄여 항상 한 줄.
 *  실제 입력은 위에 겹친 투명한 입력창 하나가 받는다(키보드 · 붙여넣기 · 지우기가 그대로 동작). */
export default function LetterBoxes({ target, typed, revealed, onTyped, onSubmit, checked, inputRef }: Props) {
  const { parts, n } = splitTarget(target)
  const own = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? own
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(300) // 글자를 놓을 수 있는 실제 폭(폰마다 다름)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 300))
    ro.observe(el)
    setWidth(el.clientWidth || 300)
    return () => ro.disconnect()
  }, [])

  const gap = n >= 14 ? 3 : 5 // 글자 사이 간격(글자가 아주 많으면 더 좁게)
  const free: number[] = []
  for (let i = 0; i < n; i++) if (!revealed.includes(i)) free.push(i)
  const slotChars = parts.filter((p) => p.slot !== null).map((p) => p.ch)
  const filled = (slot: number): string | undefined => (revealed.includes(slot) ? slotChars[slot] : typed[free.indexOf(slot)])
  const active = checked ? -1 : free[typed.length] ?? -1

  useEffect(() => {
    if (!checked) ref.current?.focus()
  }, [checked, ref])

  // 글자 수에 맞춰 밑줄 폭을 정한다(글자가 많을수록 좁아짐, 한 줄에 다 들어가게)
  const spaces = parts.filter((p) => p.slot === null && p.ch === ' ').length
  const marks = parts.filter((p) => p.slot === null && p.ch !== ' ').length
  const fixed = spaces * SPACE + marks * SEP + Math.max(0, parts.length - 1) * gap
  const slotW = Math.max(7, Math.min(34, Math.floor((width - fixed) / Math.max(1, n))))
  const font = Math.max(13, Math.min(30, Math.round(slotW * 1.05)))
  const slotH = Math.round(font * 1.7)

  return (
    <div ref={wrap} className="relative" data-testid="letterboxes" onClick={() => ref.current?.focus()}>
      <div className="flex items-end justify-center" style={{ gap }} data-testid="slotrow">
        {parts.map((p, i) => {
          if (p.slot === null && p.ch === ' ') return <span key={i} className="flex-none" style={{ width: SPACE }} aria-hidden />
          if (p.slot === null) {
            return (
              <span key={i} className="flex-none text-center font-bold text-neutral-400" style={{ width: SEP, fontSize: font, lineHeight: `${slotH}px` }}>
                {p.ch}
              </span>
            )
          }
          const letter = filled(p.slot)
          const isRevealed = revealed.includes(p.slot)
          const right = !!letter && letter.toLowerCase() === p.ch.toLowerCase()
          // 밑줄 색 · 글자 색
          let line = 'border-neutral-300'
          let text = 'text-ink'
          if (checked) {
            line = right ? 'border-forest' : 'border-red-400'
            text = right ? 'text-forest' : 'text-red-600'
          } else if (isRevealed) {
            line = 'border-amber-400'
            text = 'text-amber-700'
          } else if (p.slot === active) line = 'border-forest'
          else if (letter) line = 'border-forest/60'
          return (
            <span
              key={i}
              data-testid="slot"
              data-state={checked ? (right ? 'right' : 'wrong') : isRevealed ? 'hint' : letter ? 'filled' : p.slot === active ? 'active' : 'empty'}
              className={`flex flex-none items-end justify-center border-b-[3px] font-bold transition-colors ${line} ${text} ${p.slot === active ? 'slot-active' : ''}`}
              style={{ width: slotW, height: slotH, fontSize: font, lineHeight: 1.2, paddingBottom: 2 }}
            >
              {letter ?? ''}
            </span>
          )
        })}
      </div>
      <input
        ref={ref}
        value={typed}
        disabled={checked}
        maxLength={free.length}
        onChange={(e) => onTyped([...e.target.value].filter((c) => /\p{L}/u.test(c)).join('').slice(0, free.length))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onSubmit()
          }
        }}
        lang="en"
        // 영어 단어를 치는 칸이라 영문 자판을 우선 띄운다(주소(url)용 자판은 영문이다). email 용으로 하면 아이폰이 「자동 완성 연락처」 줄을 띄워서 쓰지 않는다.
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        name="cloze-answer"
        data-form-type="other"
        data-lpignore="true"
        spellCheck={false}
        enterKeyHint="done"
        aria-label="빈칸에 들어갈 영어 단어를 한 글자씩 입력하세요"
        data-testid="cloze-input"
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
        style={{ fontSize: 16 }}
      />
    </div>
  )
}

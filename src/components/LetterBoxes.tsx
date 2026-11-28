import { useEffect, useRef, useState } from 'react'

export interface Part {
  ch: string
  /** 글자 칸 번호(0부터). 하이픈 · 아포스트로피 같은 기호는 null(입력하지 않고 그대로 보여 줌) */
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

/** 글자 칸이 곧 입력칸: 칸을 누르고 한 글자씩 치면 칸이 차례로 채워진다.
 *  실제 입력은 칸 위에 겹친 투명한 입력창 하나가 받는다(키보드 · 붙여넣기 · 지우기가 그대로 동작). */
export default function LetterBoxes({ target, typed, revealed, onTyped, onSubmit, checked, inputRef }: Props) {
  const { parts, n } = splitTarget(target)
  const own = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? own
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(300) // 칸을 놓을 수 있는 실제 폭(폰마다 다름)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 300))
    ro.observe(el)
    setWidth(el.clientWidth || 300)
    return () => ro.disconnect()
  }, [])
  const free: number[] = []
  for (let i = 0; i < n; i++) if (!revealed.includes(i)) free.push(i)
  const slotChars = parts.filter((p) => p.slot !== null).map((p) => p.ch)

  const filled = (slot: number): string | undefined => (revealed.includes(slot) ? slotChars[slot] : typed[free.indexOf(slot)])
  const active = checked ? -1 : free[typed.length] ?? -1

  useEffect(() => {
    if (!checked) ref.current?.focus()
  }, [checked])

  // 실제 폭에 맞춰 칸 크기를 정한다. 한 줄에 넣으면 칸이 30px보다 작아지는 긴 단어는 두 줄로 반반 나눈다(한 글자만 떨어지지 않게).
  const GAP = 4
  const SEP = 14 // 하이픈 · 아포스트로피 한 개가 차지하는 폭
  const seps = parts.filter((p) => p.slot === null).length // (공백도 간격 하나로 센다)
  const fit = (letters: number, sepCount: number) => Math.floor((width - (letters + sepCount - 1) * GAP - sepCount * SEP) / Math.max(1, letters))
  const oneRow = Math.min(44, fit(n, seps))
  const two = n >= 6 && oneRow < 30
  const perRow = two ? Math.ceil(n / 2) : n
  const px = Math.max(22, Math.min(44, fit(perRow, two ? Math.ceil(seps / 2) : seps)))
  const boxStyle = { width: px, height: Math.round(px * 1.35), fontSize: Math.round(px * 0.62) }
  const rows: Part[][] = [[]]
  for (const p of parts) {
    if (two && p.slot === perRow && rows.length === 1) rows.push([])
    rows[rows.length - 1].push(p)
  }

  return (
    <div ref={wrap} className="relative" data-testid="letterboxes" onClick={() => ref.current?.focus()}>
      <div className="space-y-2">
        {rows.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1" data-testid="slotrow">
            {row.map((p, i) => {
              if (p.slot === null && p.ch === ' ') return <span key={i} className="flex-none" style={{ width: 10 }} aria-hidden />
              if (p.slot === null) {
                return (
                  <span key={i} className="self-center text-xl font-bold text-neutral-400">
                    {p.ch}
                  </span>
                )
              }
              const letter = filled(p.slot)
              const isRevealed = revealed.includes(p.slot)
              const right = !!letter && letter.toLowerCase() === p.ch.toLowerCase()
              let tone = 'border-neutral-300 bg-white text-ink'
              if (checked) tone = right ? 'border-forest bg-forest-soft text-forest' : 'border-red-400 bg-red-50 text-red-700'
              else if (isRevealed) tone = 'border-amber-300 bg-amber-50 text-amber-800'
              else if (p.slot === active) tone = 'border-forest bg-white text-ink ring-2 ring-forest/40'
              else if (letter) tone = 'border-forest/50 bg-white text-ink'
              return (
                <span
                  key={i}
                  data-testid="slot"
                  data-state={checked ? (right ? 'right' : 'wrong') : isRevealed ? 'hint' : letter ? 'filled' : p.slot === active ? 'active' : 'empty'}
                  className={`flex flex-none items-center justify-center rounded-xl border-2 font-bold uppercase transition-colors ${tone}`}
                  style={boxStyle}
                >
                  {letter ?? ''}
                </span>
              )
            })}
          </div>
        ))}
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
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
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

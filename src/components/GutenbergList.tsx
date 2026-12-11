import { useEffect, useState } from 'react'
import { Check, Loader2, Plus } from 'lucide-react'
import InfoTip from './InfoTip'
import { createTextBook } from '../lib/bookBuilders'
import { listBooks } from '../lib/db'
import { GUTENBERG_BOOKS, GutenbergError, fetchGutenbergText, gutenbergCover, gutenbergPage, type GutenbergBook } from '../lib/gutenberg'

const FIRST = 8

function Cover({ b }: { b: GutenbergBook }) {
  const [bad, setBad] = useState(false)
  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-neutral-200 bg-forest-soft">
      {!bad && (
        <img
          src={gutenbergCover(b.id)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBad(true)}
          className="h-full w-full object-cover"
        />
      )}
      {bad && <span className="flex h-full items-center justify-center p-2 text-center text-xs font-bold leading-snug text-forest">{b.title}</span>}
    </div>
  )
}

/** 추천 › 무료 책 · PDF 맨 위: 저작권이 끝난 인기 고전의 전체 글을 서재에 담는다 */
export default function GutenbergList({ onGoLibrary }: { onGoLibrary?: () => void }) {
  const [all, setAll] = useState(false)
  // 서재에 이미 담은 책: Gutenberg 번호 → 책 id
  const [owned, setOwned] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState<{ id: number; msg: string } | null>(null)

  useEffect(() => {
    let alive = true
    void listBooks()
      .then((bs) => {
        if (!alive) return
        const m: Record<number, string> = {}
        for (const bk of bs) {
          const hit = GUTENBERG_BOOKS.find((g) => bk.articleUrl === gutenbergPage(g.id))
          if (hit) m[hit.id] = bk.id
        }
        setOwned(m)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  const add = async (b: GutenbergBook) => {
    if (busy !== null) return
    setBusy(b.id)
    setErr(null)
    try {
      const text = await fetchGutenbergText(b.id)
      const id = await createTextBook(`${b.title} — ${b.author}`, text, { url: gutenbergPage(b.id), imageUrl: gutenbergCover(b.id) })
      setOwned((o) => ({ ...o, [b.id]: id }))
    } catch (e) {
      setErr({ id: b.id, msg: e instanceof GutenbergError || e instanceof Error ? e.message : '책을 담지 못했어요.' })
    } finally {
      setBusy(null)
    }
  }

  const shown = all ? GUTENBERG_BOOKS : GUTENBERG_BOOKS.slice(0, FIRST)

  return (
    <section className="mb-4 rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-3" data-testid="gutenberg">
      <div className="flex items-center gap-2">
        <h2 className="text-[16px] font-bold text-forest">인기 무료 도서</h2>
        <span className="text-xs font-semibold text-neutral-400">{GUTENBERG_BOOKS.length}권</span>
        <span className="ml-auto flex-none">
          <InfoTip wide label="인기 무료 도서 설명 보기">
            <span className="block">
              저작권이 끝나 <b>누구나 무료로 읽을 수 있는 고전</b>이에요(Project Gutenberg). 「담기」를 누르면 책 전체를 가져와 서재에 넣어요. 읽다가 모르는 단어를 누르면 뜻이 나와요.
            </span>
            <span className="mt-1.5 block text-white/80">
              책이 길어서 가져오는 데 10~30초쯤 걸릴 수 있어요. 옛날 영어라 어려운 책이 많아요. <b className="text-white">쉬운 편</b> 표시는 저의 판단이에요. 순서도 유명한 정도를 보고 정한 저의 판단이고, 이용 순위가 아니에요.
            </span>
          </InfoTip>
        </span>
      </div>
      <p className="mt-1 text-xs text-neutral-500">앱 안에서 바로 읽을 수 있는 고전 · 책 전체를 서재에 담아요</p>

      <ul className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-4" data-testid="gutenberg-list">
        {shown.map((b) => {
          const has = owned[b.id] !== undefined
          const working = busy === b.id
          return (
            <li key={b.id} className="flex min-w-0 flex-col" data-testid="gutenberg-book" data-id={b.id}>
              <Cover b={b} />
              <p className="mt-1.5 line-clamp-2 text-[13px] font-bold leading-snug">{b.title}</p>
              <p className="line-clamp-1 text-[11px] leading-snug text-neutral-600">{b.ko}</p>
              <p className="line-clamp-1 text-[11px] leading-snug text-neutral-400">{b.author}</p>
              {b.easy && <span className="mt-1 w-fit rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">쉬운 편</span>}
              <span className="flex-1" />
              {has ? (
                <button
                  type="button"
                  onClick={onGoLibrary}
                  data-testid="gutenberg-has"
                  className="mt-2 flex items-center justify-center gap-1 rounded-xl border border-forest/40 bg-paper px-1 py-2.5 text-[12px] font-bold text-forest active:bg-forest-soft"
                >
                  <Check size={13} />
                  서재에 있음
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void add(b)}
                  disabled={busy !== null}
                  data-testid="gutenberg-add"
                  className="mt-2 flex items-center justify-center gap-1 rounded-xl bg-forest-soft px-1 py-2.5 text-[12px] font-bold text-forest active:bg-forest/20 disabled:opacity-50"
                >
                  {working ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                  {working ? '가져오는 중' : '담기'}
                </button>
              )}
              {err?.id === b.id && (
                <p role="alert" data-testid="gutenberg-err" className="mt-1 text-xs leading-snug text-red-600">
                  {err.msg}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      {GUTENBERG_BOOKS.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          data-testid="gutenberg-more"
          className="mt-4 w-full rounded-xl border border-neutral-300 bg-paper py-2.5 text-[14px] font-bold text-neutral-700 active:bg-neutral-100"
        >
          {all ? '접기' : `더 보기 (${GUTENBERG_BOOKS.length - FIRST}권)`}
        </button>
      )}
    </section>
  )
}

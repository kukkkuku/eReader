import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, Plus, Search, X } from 'lucide-react'
import InfoTip from './InfoTip'
import { createTextBook } from '../lib/bookBuilders'
import { listBooks } from '../lib/db'
import { GUTENBERG_BOOKS, GutenbergError, fetchGutenbergPage, fetchGutenbergText, gutenbergCover, gutenbergPage, type GutenbergBook } from '../lib/gutenberg'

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

/** 추천 › 무료 책 · PDF 맨 위: 저작권이 끝난 책의 인기 순위(검색 가능)에서 골라 전체 글을 서재에 담는다 */
export default function GutenbergList({ onGoLibrary }: { onGoLibrary?: () => void }) {
  // 목록을 가져오기 전 · 가져오지 못했을 때 보여 주는 고정 목록
  const [items, setItems] = useState<GutenbergBook[]>(GUTENBERG_BOOKS)
  const [live, setLive] = useState(false) // true면 Gutenberg 실제 인기 순위
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [listErr, setListErr] = useState('')
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const next = useRef(1)
  const req = useRef(0)
  // 서재에 이미 담은 책: Gutenberg 번호 → 책 id
  const [owned, setOwned] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState<{ id: number; msg: string } | null>(null)

  const load = async (q: string, reset: boolean) => {
    const me = ++req.current
    setLoading(true)
    setListErr('')
    if (reset && q) setItems([])
    try {
      const start = reset ? 1 : next.current
      const page = await fetchGutenbergPage(q, start)
      if (me !== req.current) return
      next.current = start + 25
      setLive(true)
      setMore(page.more)
      setItems((old) => {
        const base = reset ? [] : old
        const seen = new Set(base.map((b) => b.id))
        return [...base, ...page.items.filter((b) => !seen.has(b.id))]
      })
    } catch (e) {
      if (me !== req.current) return
      setListErr(e instanceof Error ? e.message : '목록을 가져오지 못했어요.')
      if (reset) {
        // 처음 목록 · 검색이 실패하면 고정 목록(검색이면 빈 목록 대신 안내)으로 돌아간다
        setLive(false)
        setMore(false)
        setItems(q ? [] : GUTENBERG_BOOKS)
      }
    } finally {
      if (me === req.current) setLoading(false)
    }
  }

  useEffect(() => {
    void load('', true)
    return () => {
      req.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let alive = true
    void listBooks()
      .then((bs) => {
        if (!alive) return
        const m: Record<number, string> = {}
        for (const bk of bs) {
          const id = /^https:\/\/www\.gutenberg\.org\/ebooks\/(\d+)$/.exec(bk.articleUrl ?? '')?.[1]
          if (id) m[Number(id)] = bk.id
        }
        setOwned(m)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  const search = (q: string) => {
    const t = q.trim()
    setQuery(t)
    setInput(t)
    next.current = 1
    void load(t, true)
  }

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

  return (
    <section className="mb-4 rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-3" data-testid="gutenberg">
      <div className="flex items-center gap-2">
        <h2 className="text-[16px] font-bold text-forest">인기 무료 도서</h2>
        <span className="ml-auto flex-none">
          <InfoTip wide label="인기 무료 도서 설명 보기">
            <span className="block">
              저작권이 끝나 <b>누구나 무료로 읽을 수 있는 영어 책</b>이에요(Project Gutenberg). 많이 내려받은 순서대로 보여 주고, 제목이나 저자를 <b>영어로</b> 검색할 수도 있어요. 「담기」를 누르면 책 전체를 가져와 서재에 넣어요. 읽다가 모르는 단어를 누르면 뜻이 나와요.
            </span>
            <span className="mt-1.5 block text-white/80">
              책이 길어서 가져오는 데 10~30초쯤 걸릴 수 있어요. 옛날 영어라 어려운 책이 많고, 희곡 · 전집처럼 아주 긴 책도 섞여 있어요. <b className="text-white">쉬운 편</b> 표시는 제가 고른 몇 권에만 있는 저의 판단이에요.
            </span>
          </InfoTip>
        </span>
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          search(input)
        }}
      >
        <div className="relative min-w-0 flex-1">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="제목이나 저자 (영어) 예: austen"
            enterKeyHint="search"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            data-testid="gutenberg-q"
            className="w-full rounded-xl border border-neutral-300 bg-paper py-2.5 pl-3 pr-9 text-[15px]"
          />
          {input && (
            <button type="button" aria-label="검색어 지우기" onClick={() => search('')} data-testid="gutenberg-clear" className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-neutral-400">
              <X size={16} />
            </button>
          )}
        </div>
        <button type="submit" data-testid="gutenberg-search" className="flex flex-none items-center gap-1 rounded-xl bg-forest px-3.5 text-[15px] font-bold text-white active:opacity-80">
          <Search size={15} />
          검색
        </button>
      </form>
      <p className="mt-1.5 text-xs text-neutral-500" data-testid="gutenberg-status">
        {query
          ? `「${query}」 검색 결과 · 많이 내려받은 순`
          : live
            ? '영어 책 인기 순위 · 많이 내려받은 순'
            : loading
              ? '인기 순위를 가져오는 중… 먼저 기본 목록을 보여 드려요'
              : '기본 목록이에요(인기 순위를 가져오지 못했어요)'}
      </p>
      {listErr && (
        <p role="alert" data-testid="gutenberg-listerr" className="mt-1 flex flex-wrap items-center gap-2 text-xs leading-snug text-red-600">
          {listErr}
          <button type="button" onClick={() => (items.length === 0 || !live ? search(query) : void load(query, false))} className="rounded-lg border border-red-300 px-2 py-1 font-bold">
            다시 해 보기
          </button>
        </p>
      )}
      {!loading && query && items.length === 0 && !listErr && (
        <p className="mt-3 text-sm text-neutral-500" data-testid="gutenberg-empty">
          「{query}」에 맞는 영어 책을 찾지 못했어요. 영어 철자를 확인하거나 저자 이름으로 찾아 보세요.
        </p>
      )}

      <ul className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-4" data-testid="gutenberg-list">
        {items.map((b) => {
          const has = owned[b.id] !== undefined
          const working = busy === b.id
          return (
            <li key={b.id} className="flex min-w-0 flex-col" data-testid="gutenberg-book" data-id={b.id}>
              <Cover b={b} />
              <p className="mt-1.5 line-clamp-2 text-[13px] font-bold leading-snug">{b.title}</p>
              {b.ko && <p className="line-clamp-1 text-[11px] leading-snug text-neutral-600">{b.ko}</p>}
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

      {loading && items.length === 0 && <p className="mt-3 text-center text-sm text-neutral-400" data-testid="gutenberg-loading">검색하는 중…</p>}
      {live && more && (
        <button
          type="button"
          onClick={() => void load(query, false)}
          disabled={loading}
          data-testid="gutenberg-more"
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-paper py-2.5 text-[14px] font-bold text-neutral-700 active:bg-neutral-100 disabled:opacity-60"
        >
          {loading && <Loader2 size={14} className="animate-spin" />}
          더 보기 (25권)
        </button>
      )}
    </section>
  )
}

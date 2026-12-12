import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Globe, ImageOff } from 'lucide-react'
import SitePreview from './SitePreview'
import { fetchArticleList, tedHasTranscript, type ArticleLink } from '../lib/article'
import Dialog from './Dialog'
import SiteLink from './SiteLink'

type Level = { name: string; url: string }

// TED 강연은 대본이 없는 것도 있어 목록의 강연마다 대본이 있는지 확인해 있는 것만 보여 준다.
// 확인 결과는 기기에 기억한다(있음 30일 · 없음 3일 — 없던 강연도 나중에 대본이 올라온다).
const TED_KEY = 'er-ted-tr2' // 예전 기록(er-ted-tr)은 대본이 있는 강연도 「없음」으로 적혀 있어 쓰지 않는다
type TedMemo = Record<string, [0 | 1, number]>
const slugOf = (u: string) => /\/talks\/([A-Za-z0-9_-]+)/.exec(u)?.[1] ?? ''
const isTedList = (u: string) => /^https?:\/\/(www\.)?ted\.com\/talks(\/?$|\?)/i.test(u)
function readMemo(): TedMemo {
  try {
    const m = JSON.parse(localStorage.getItem(TED_KEY) || '{}') as TedMemo
    const now = Date.now()
    const out: TedMemo = {}
    for (const [k, v] of Object.entries(m)) if (Array.isArray(v) && now - v[1] < (v[0] ? 30 : 3) * 864e5) out[k] = v
    return out
  } catch {
    return {}
  }
}
function writeMemo(m: TedMemo) {
  try {
    localStorage.setItem(TED_KEY, JSON.stringify(m))
  } catch {
    /* 기억 못 해도 이번엔 그대로 */
  }
}

/** 앱 안에서 글 고르기: 사이트 화면에서 기사 링크를 뽑아 목록으로 보여 준다. 고르면 그 기사를 바로 가져온다(앱을 벗어나지 않는다).
 *  사이트가 분류(단계 · 프로그램) 화면을 가지고 있으면 위에 「분류」로 보여 주고, 누르면 같은 창 안에서 그 분류의 기사 목록으로 들어간다. */
export default function ArticlePicker({ name, url, onPick, onClose }: { name: string; url: string; onPick: (url: string) => void; onClose: () => void }) {
  const [stack, setStack] = useState<Level[]>([{ name, url }])
  const cur = stack[stack.length - 1]
  const [st, setSt] = useState<{ kind: 'loading' } | { kind: 'ok'; links: ArticleLink[]; title: string } | { kind: 'error'; msg: string }>({ kind: 'loading' })
  const [rev, setRev] = useState(0)
  const [site, setSite] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    setSt({ kind: 'loading' })
    fetchArticleList(cur.url, ac.signal)
      .then((r) => !ac.signal.aborted && setSt({ kind: 'ok', links: r.links, title: r.title }))
      .catch((e: Error) => !ac.signal.aborted && e.name !== 'AbortError' && setSt({ kind: 'error', msg: e.message || '목록을 가져오지 못했어요.' }))
    return () => ac.abort()
  }, [cur.url, rev])

  const sections = st.kind === 'ok' ? st.links.filter((l) => l.kind === 'section') : []
  const all = st.kind === 'ok' ? st.links.filter((l) => l.kind !== 'section') : []
  // TED: 대본이 있다고 확인된 강연만(slug → 0 없음 · 1 있음). 확인 전인 강연은 숨기고 진행 상태만 보여 준다.
  const tedMode = isTedList(cur.url)
  const [memo, setMemo] = useState<TedMemo>(readMemo)
  const [tedBusy, setTedBusy] = useState<{ done: number; total: number; wait?: boolean } | null>(null)
  const articles = tedMode ? all.filter((l) => memo[slugOf(l.url)]?.[0] === 1) : all
  useEffect(() => {
    if (!tedMode || all.length === 0) return
    const ac = new AbortController()
    const todo = all.filter((l) => !(slugOf(l.url) in readMemo()))
    const total = all.length
    let done = total - todo.length
    setTedBusy(todo.length ? { done, total } : null)
    let next = 0
    const worker = async () => {
      while (!ac.signal.aborted) {
        const l = todo[next++]
        if (!l) return
        for (let tries = 0; tries < 3 && !ac.signal.aborted; tries++) {
          try {
            const ok = await tedHasTranscript(l.url, ac.signal)
            const m = { ...readMemo(), [slugOf(l.url)]: [ok ? 1 : 0, Date.now()] as [0 | 1, number] }
            writeMemo(m)
            if (!ac.signal.aborted) setMemo(m)
            break
          } catch (e) {
            if ((e as Error).name === 'AbortError') return
            // 무료 요청 한도 · 일시 오류: 잠시 쉬었다 같은 강연을 다시 확인한다
            if (!ac.signal.aborted) setTedBusy({ done, total, wait: true })
            await new Promise((r) => setTimeout(r, 12000))
          }
        }
        done++
        if (!ac.signal.aborted) setTedBusy({ done, total })
      }
    }
    void Promise.all([worker(), worker()]).then(() => !ac.signal.aborted && setTedBusy(null))
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tedMode, st])
  // 그림이 붙은 글이 3개 이상(또는 절반 이상)이면 카드형, 아니면 글자만 있는 목록
  const withImg = articles.filter((l) => l.image).length
  const cards = withImg >= 3 || (articles.length > 0 && withImg * 2 >= articles.length)
  const [bad, setBad] = useState<Set<string>>(() => new Set())

  return (
    <Dialog
      title={name}
      subtitle={stack.length > 1 ? `${stack.slice(1).map((l) => l.name).join(' › ')} · 누르면 본문을 바로 가져와요` : '사이트 첫 화면의 기사 링크예요(주소에 날짜가 있으면 최신순). 누르면 본문을 바로 가져와요'}
      onClose={onClose}
      z={70}
      testId="article-picker"
    >
      {site ? (
        <SitePreview url={cur.url} onPick={onPick} onExit={() => setSite(false)} />
      ) : (
        <>
      {stack.length > 1 && (
        <button type="button" onClick={() => setStack((s) => s.slice(0, -1))} data-testid="picker-back" className="mb-2 flex w-fit items-center gap-1 rounded-lg py-1 pr-2 text-sm font-semibold text-forest active:bg-forest-soft">
          <ChevronLeft size={18} />
          {stack[stack.length - 2].name}
        </button>
      )}
      <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-forest-soft px-3 py-1.5" data-testid="picker-top">
        <span className="min-w-0 truncate text-xs text-neutral-600">
          {st.kind === 'ok' && st.title && <b className="mr-1.5 font-bold text-forest">{st.title}</b>}
          {cur.url.replace(/^https?:\/\/(www\.)?/, '')}
        </span>
        <SiteLink url={cur.url} className="flex-none !text-forest" />
      </div>
      <button
        type="button"
        onClick={() => setSite(true)}
        data-testid="picker-site"
        className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-forest/50 py-1.5 text-[13px] font-semibold text-forest active:bg-forest-soft"
      >
        <Globe size={15} />
        사이트 화면 그대로 보기
        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">실험</span>
      </button>
      {sections.length > 0 && (
        // 분류는 한 줄로 두고 옆으로 밀어 보게 한다(여러 줄로 펼치면 기사 목록이 아래로 밀려 보기 힘들다)
        <div className="-mx-5 mb-2 overflow-x-auto px-5 pb-1" data-testid="picker-sections">
          <div className="flex w-max items-center gap-1.5">
            <span className="flex-none text-xs font-bold text-forest">분류</span>
            {sections.map((s) => (
              <button
                key={s.url}
                type="button"
                onClick={() => setStack((cur2) => [...cur2, { name: s.title, url: s.url }])}
                data-testid="picker-section"
                className="flex flex-none items-center gap-0.5 whitespace-nowrap rounded-full border border-forest/40 bg-paper py-1.5 pl-3 pr-2 text-[13px] font-bold text-forest active:bg-forest-soft"
              >
                {s.title}
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </div>
      )}
      {st.kind === 'loading' && <p className="py-8 text-center text-sm text-neutral-500">글 목록을 불러오는 중…</p>}
      {st.kind === 'error' && (
        <div className="py-4" role="alert">
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700">{st.msg}</p>
          <button type="button" onClick={() => setRev((n) => n + 1)} className="mt-3 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold">
            다시 불러오기
          </button>
        </div>
      )}
      {st.kind === 'ok' && tedMode && tedBusy && (
        <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-900" data-testid="ted-check">
          대본이 있는 강연만 골라 보여 주는 중이에요 ({tedBusy.done}/{tedBusy.total} 확인){tedBusy.wait ? ' · 요청이 몰려 잠시 쉬었다 다시 해요' : ''}. 확인된 강연부터 아래에 나타나요.
        </p>
      )}
      {st.kind === 'ok' && tedMode && !tedBusy && all.length > 0 && (
        <p className="mb-2 text-xs text-neutral-500" data-testid="ted-done">
          대본이 있는 강연 {articles.length}편이에요{all.length > articles.length ? `(대본이 없거나 확인하지 못한 ${all.length - articles.length}편은 뺐어요)` : ''}.
        </p>
      )}
      {st.kind === 'ok' && articles.length === 0 && !(tedMode && tedBusy) && (
        <p className="py-6 text-sm leading-relaxed text-neutral-600" data-testid="picker-empty">
          {tedMode && all.length > 0 ? '확인한 강연에는 아직 대본이 없어요. 잠시 뒤에 다시 열어 보세요.' : sections.length > 0 ? '이 화면에는 기사가 바로 보이지 않아요. 위의 분류를 눌러 들어가 보세요.' : '이 사이트에서는 글 목록을 찾지 못했어요. 「사이트 열기」로 가서 읽을 기사의 주소를 복사한 뒤 「붙여넣기」에 넣어 주세요.'}
        </p>
      )}
      {st.kind === 'ok' && articles.length > 0 && (
        <ul className={cards ? 'space-y-2.5' : 'divide-y divide-neutral-100'} data-testid="picker-list" data-cards={cards ? '1' : '0'}>
          {articles.map((l) => (
            <li key={l.url}>
              {cards ? (
                // 카드형: 왼쪽 썸네일 + 오른쪽 제목 · 길이 · 날짜(TED 화면처럼)
                <button type="button" onClick={() => onPick(l.url)} data-testid="picker-item" className="flex w-full items-stretch gap-3 rounded-2xl border border-neutral-200 bg-paper p-2 text-left shadow-sm active:bg-forest-soft">
                  <span className="relative block aspect-video w-32 flex-none overflow-hidden rounded-xl bg-neutral-100">
                    {l.image && !bad.has(l.image) ? (
                      <img
                        src={l.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setBad((s) => new Set(s).add(l.image as string))}
                        className="h-full w-full object-cover"
                        data-testid="picker-thumb"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-neutral-300">
                        <ImageOff size={22} />
                      </span>
                    )}
                    {l.meta && <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white" data-testid="picker-meta">{l.meta}</span>}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col justify-center">
                    <span className="line-clamp-3 text-[14px] font-semibold leading-snug">{l.title}</span>
                    <span className="mt-1 block truncate text-xs text-neutral-400">
                      {l.date && <b className="mr-1.5 font-semibold text-forest">{l.date}</b>}
                      {l.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                    </span>
                  </span>
                </button>
              ) : (
                <button type="button" onClick={() => onPick(l.url)} data-testid="picker-item" className="block w-full py-3 text-left active:bg-forest-soft">
                  <span className="block text-[15px] font-semibold leading-snug">{l.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-neutral-400">
                    {l.date && <b className="mr-1.5 font-semibold text-forest">{l.date}</b>}
                    {l.url.replace(/^https?:\/\/(www\.)?/, '')}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">
        목록은 무료 글 추출 서비스(r.jina.ai)를 거쳐 가져와요(사이트 주소가 서비스로 전달돼요). 카드의 그림은 사이트에서 바로 받아 와요. 사이트마다 달라 일부 글이 빠지거나 목록이 안 나올 수 있어요.
      </p>
        </>
      )}
    </Dialog>
  )
}

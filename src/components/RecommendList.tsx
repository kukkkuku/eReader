import { useState } from 'react'
import { ClipboardPaste, Plus, Trash2 } from 'lucide-react'
import InfoTip from './InfoTip'
import ArticlePicker from './ArticlePicker'
import FreeBooks from './FreeBooks'
import PasteArticleDialog from './PasteArticleDialog'
import SiteLink from './SiteLink'
import { isUrl } from '../lib/article'
import { canBrowse, openNativeBrowser } from '../lib/nativeBridge'
import { FREE_SITES_LIST, FREE_TOPIC, TOPICS, TOPIC_SOURCES, type Topic, type TopicSource } from '../lib/sources'

const KEY = 'er-topic'
/** 내가 직접 주소를 넣어 모아 두는 목록(사이트 · 분류 화면) */
const MY_TOPIC = '내 목록'
const MY_KEY = 'er-my-lists'
type MyList = { name: string; url: string }
function readMy(): MyList[] {
  try {
    const v = JSON.parse(localStorage.getItem(MY_KEY) || '[]')
    return Array.isArray(v) ? v.filter((x) => x && typeof x.url === 'string' && typeof x.name === 'string') : []
  } catch {
    return []
  }
}
type Pick = Topic | '전체' | typeof MY_TOPIC
/** 표시로 거르기: 영상이 있는 곳 · PDF가 있는 곳 · 앱 안에서 가져오지 않고 링크로 여는 곳 */
type Kind = '' | 'video' | 'pdf' | 'link'
const KINDS: { k: Kind; label: string }[] = [
  { k: '', label: '모두' },
  { k: 'video', label: '🎬 영상' },
  { k: 'pdf', label: '📄 PDF' },
]
const matchKind = (d: TopicSource, k: Kind) => (k === '' ? true : k === 'link' ? !!d.external : !!d.tags?.includes(k))

/** 옛 주소(#/free · #/news · #/design · #/topics)로 들어오면 그 분야를 먼저 보여 준다 */
function fromHash(): Pick | null {
  const h = location.hash
  return h === '#/free' ? FREE_TOPIC : h === '#/news' ? '뉴스·경제' : h === '#/design' ? '디자인' : null
}

function Row({ d, onBrowse }: { d: TopicSource; onBrowse: (d: TopicSource) => void }) {
  return (
    <li className="flex items-center gap-3 py-3.5" data-testid="topic-row">
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold leading-snug">{d.name}</p>
        <p className="mt-1 flex flex-wrap gap-1">
          {d.sub && <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{d.sub}</span>}
          <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">{d.level}</span>
          {d.tags?.includes('video') && (
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-600" data-testid="tag-video">
              🎬 영상
            </span>
          )}
          {d.tags?.includes('pdf') && (
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-600" data-testid="tag-pdf">
              📄 PDF
            </span>
          )}
          {d.external && (
            <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-bold text-neutral-700" data-testid="tag-link">
              🔗 링크로 열기
            </span>
          )}
        </p>
        <p className="mt-1 text-sm leading-snug text-neutral-500">{d.desc}</p>
      </div>
      {d.external ? (
        <a href={d.url} target="_blank" rel="noreferrer" className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20">
          열기
        </a>
      ) : (
        <div className="flex flex-none flex-col items-stretch gap-0.5">
          <button type="button" onClick={() => onBrowse(d)} data-testid="topic-open" className="rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20">
            글 보기
          </button>
          <SiteLink url={d.url} />
        </div>
      )}
    </li>
  )
}

/** 추천: 영어로 읽을 사이트를 분야별로 모았다. 분야 칩으로 거르고, 「글 보기」는 앱 안에서 글 목록을 열어 서재에 담는다. */
export default function RecommendList({ onAdded }: { onAdded: (id: string) => void }) {
  const [topic, setTopic] = useState<Pick>(() => {
    const h = fromHash()
    if (h) return h
    try {
      const v = localStorage.getItem(KEY)
      return (TOPICS as readonly string[]).includes(v ?? '') || v === MY_TOPIC ? (v as Pick) : '전체'
    } catch {
      return '전체'
    }
  })
  const [kind, setKind] = useState<Kind>('')
  const [pasting, setPasting] = useState(false)
  const [browse, setBrowse] = useState<{ name: string; url: string } | null>(null)
  const [pickedUrl, setPickedUrl] = useState<string | undefined>()
  const [mine, setMine] = useState<MyList[]>(readMy)
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [mineErr, setMineErr] = useState('')
  const saveMine = (list: MyList[]) => {
    setMine(list)
    try {
      localStorage.setItem(MY_KEY, JSON.stringify(list))
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  const addMine = () => {
    const u = newUrl.trim()
    if (!isUrl(u)) {
      setMineErr('http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.')
      return
    }
    if (mine.some((m) => m.url === u)) {
      setMineErr('이미 있는 주소예요.')
      return
    }
    let nm = newName.trim()
    if (!nm) {
      try {
        const x = new URL(u)
        nm = x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, '') : '')
      } catch {
        nm = u
      }
    }
    saveMine([...mine, { name: nm, url: u }])
    setNewName('')
    setNewUrl('')
    setMineErr('')
  }
  const pick = (t: Pick) => {
    setTopic(t)
    try {
      localStorage.setItem(KEY, t)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  const rowsOf = (t: Topic) => TOPIC_SOURCES.filter((s) => s.topic === t && matchKind(s, kind))
  // (아이폰 앱) 앱 안 브라우저로 사이트를 열고, 사용자가 기사까지 들어가 「이 글 가져오기」를 누르면 그 페이지로 본문을 만든다
  const [page, setPage] = useState<{ url: string; html: string } | undefined>()
  const openSite = (name: string, url: string) => {
    if (!canBrowse()) return setBrowse({ name, url })
    openNativeBrowser(name, url, (r) => {
      if (!r) return
      setPage({ url: r.url, html: r.html })
      setPasting(true)
    })
  }
  const onBrowse = (d: TopicSource) => openSite(d.name, d.url)
  const card = 'rounded-3xl bg-paper px-4 pb-2 pt-1 shadow-[0_0_0_1px_rgba(0,0,0,0.05)]'

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="mr-auto">
          <p className="text-[13px] font-semibold text-neutral-400">영어로 읽을 곳</p>
          <h1 className="page-title whitespace-nowrap">추천</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setPickedUrl(undefined)
            setPasting(true)
          }}
          aria-label="기사 붙여넣기"
          data-testid="paste-article-open"
          className="ml-auto flex flex-none items-center gap-1.5 rounded-xl border border-forest/40 bg-paper px-3 py-2 text-sm font-bold text-forest active:bg-forest-soft"
        >
          <ClipboardPaste size={16} />
          붙여넣기
        </button>
        <span className="flex-none">
          <InfoTip wide label="추천 사용법 보기">
            <span className="block">
              영어로 읽을 사이트를 분야별로 모았어요. 위의 분야 칩으로 골라 보세요. {canBrowse() ? (
                <>「글 보기」를 누르면 <b>앱 안 브라우저</b>로 사이트가 열려요. 읽을 기사까지 들어간 뒤 아래 「이 글 가져오기」를 누르면 본문을 가져와 서재에 담아요(로그인 · 쿠키 동의도 그 화면에서 하면 돼요).</>
              ) : (
                <>「글 보기」를 누르면 <b>앱 안에서 글 목록</b>이 뜨고, 글을 고르면 본문을 가져와 서재에 담아요.</>
              )} 단어를 누르면 뜻이 나와요. 「사이트 열기」는 그 사이트로 바로 가요.
            </span>
            <span className="mt-1.5 block text-white/80">
              🎬 영상 · 📄 PDF 표시가 있는 곳은 위의 「영상」 「PDF」로 모아 볼 수 있어요. 사이트가 접근을 막거나 구독이 필요한 글은 가져오기가 안 될 수 있어요. 그럴 땐 본문을 직접 복사해 「붙여넣기」에 넣으세요. 「열기」는 사이트로 이동해요.
            </span>
            <span className="mt-1.5 block text-white/80">
              난이도는 어휘와 문장 길이를 보고 정한 <b className="text-white">저의 판단</b>이에요(측정값 아님). 처음에는 「쉬운 영어」부터 권해요. 「무료 책 · PDF」는 등급별로 고르는 무료 책 사이트 모음이에요.
            </span>
          </InfoTip>
        </span>
      </div>

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="분야" data-testid="topic-chips">
        {(['전체', ...TOPICS, MY_TOPIC] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={topic === t}
            onClick={() => pick(t)}
            data-testid="topic-chip"
            data-topic={t}
            className={`flex-none whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold ${topic === t ? 'border-transparent bg-forest-soft font-extrabold text-forest' : 'border-transparent text-neutral-500 active:bg-neutral-100'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {topic !== MY_TOPIC && topic !== FREE_TOPIC && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="표시로 거르기" data-testid="kind-filter">
          {KINDS.map((x) => (
            <button
              key={x.k || 'all'}
              type="button"
              onClick={() => setKind(x.k)}
              aria-pressed={kind === x.k}
              data-testid="kind-chip"
              data-kind={x.k || 'all'}
              className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${kind === x.k ? 'border-transparent bg-forest-soft font-extrabold text-forest' : 'border-transparent text-neutral-500 active:bg-neutral-100'}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}

      {topic === MY_TOPIC ? (
        <div data-testid="mylist">
          <div className={`${card} pb-3`}>
            <p className="mt-2 text-sm leading-snug text-neutral-500">
              기사가 많이 모여 있는 <b>사이트나 목록 화면 주소</b>를 넣어 두면, 여기서 「글 보기」로 앱 안에서 글을 골라 담을 수 있어요(예: 사이트의 분류 · 프로그램 화면 주소).
            </p>
            <div className="mt-2 flex flex-col gap-2">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="이름 (비우면 주소로 표시)" data-testid="my-name" className="w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[15px]" />
              <div className="flex gap-2">
                <input
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addMine()}
                  placeholder="https://…"
                  inputMode="url"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-testid="my-url"
                  className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
                />
                <button type="button" onClick={addMine} data-testid="my-add" className="flex flex-none items-center gap-1 rounded-xl bg-forest px-4 py-2.5 text-[15px] font-semibold text-white">
                  <Plus size={16} />
                  추가
                </button>
              </div>
              {mineErr && (
                <p className="text-sm text-red-700" role="alert" data-testid="my-err">
                  {mineErr}
                </p>
              )}
            </div>
          </div>
          {mine.length > 0 && (
            <ul className={`${card} mt-3 divide-y divide-neutral-100`} data-testid="mylist-rows">
              {mine.map((m) => (
                <li key={m.url} className="flex items-center gap-3 py-3.5" data-testid="my-row">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[16px] font-bold leading-snug">{m.name}</p>
                    <p className="mt-0.5 truncate text-xs text-neutral-400">{m.url.replace(/^https?:\/\/(www\.)?/, '')}</p>
                    <button type="button" onClick={() => saveMine(mine.filter((x) => x.url !== m.url))} aria-label={`${m.name} 목록에서 빼기`} data-testid="my-del" className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-700">
                      <Trash2 size={12} />
                      목록에서 빼기
                    </button>
                  </div>
                  <div className="flex flex-none flex-col items-stretch gap-0.5">
                    <button type="button" onClick={() => openSite(m.name, m.url)} data-testid="my-open" className="rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20">
                      글 보기
                    </button>
                    <SiteLink url={m.url} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : topic === FREE_TOPIC ? (
        <FreeBooks embedded onGoLibrary={() => onAdded('')} />
      ) : topic === '전체' ? (
        <div className="space-y-4" data-testid="topiclist">
          {TOPICS.filter((t) => (t === FREE_TOPIC ? kind === '' || kind === 'pdf' : rowsOf(t).length > 0)).map((t) =>
            t === FREE_TOPIC ? (
              <section key={t} data-testid="topic-section" data-topic={t}>
                <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-[15px] font-bold text-forest">
                  {t}
                  <span className="text-xs font-semibold text-neutral-400">{FREE_SITES_LIST.length}곳</span>
                </h2>
                <div className={`${card} flex items-center gap-3 py-3.5`}>
                  <p className="min-w-0 flex-1 text-sm leading-snug text-neutral-500">인기 고전을 바로 서재에 담고, PDF로 받거나 사이트에서 읽을 수 있는 무료 책 사이트도 등급별로 모았어요.</p>
                  <button type="button" onClick={() => pick(FREE_TOPIC)} data-testid="topic-free-open" className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20">
                    보기
                  </button>
                </div>
              </section>
            ) : (
              <section key={t} data-testid="topic-section" data-topic={t}>
                <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-[15px] font-bold text-forest">
                  {t}
                  <span className="text-xs font-semibold text-neutral-400">{rowsOf(t).length}곳</span>
                </h2>
                <ul className={`${card} divide-y divide-neutral-100`}>
                  {rowsOf(t).map((d) => (
                    <Row key={d.url} d={d} onBrowse={onBrowse} />
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>
      ) : (
        <ul className={`${card} divide-y divide-neutral-100`} data-testid="topiclist">
          {rowsOf(topic).map((d) => (
            <Row key={d.url} d={d} onBrowse={onBrowse} />
          ))}
          {rowsOf(topic).length === 0 && (
            <li className="py-4 text-sm text-neutral-500" data-testid="topic-empty">
              이 분야에는 해당하는 곳이 없어요. 위에서 「모두」를 눌러 보세요.
            </li>
          )}
        </ul>
      )}
      <p className="mt-3 text-xs leading-relaxed text-neutral-400">링크는 각 사이트로 연결할 뿐이에요. 글의 저작권과 이용 조건은 각 사이트에서 확인하세요.</p>

      {browse && (
        <ArticlePicker
          name={browse.name}
          url={browse.url}
          onClose={() => setBrowse(null)}
          onPick={(u) => {
            setBrowse(null)
            setPickedUrl(u)
            setPasting(true)
          }}
        />
      )}
      {pasting && (
        <PasteArticleDialog
          initialUrl={pickedUrl}
          initialPage={page}
          onClose={() => {
            setPasting(false)
            setPickedUrl(undefined)
            setPage(undefined)
          }}
          onAdded={(id) => {
            setPasting(false)
            onAdded(id)
          }}
        />
      )}
    </div>
  )
}

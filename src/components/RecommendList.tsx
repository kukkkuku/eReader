import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import InfoTip from './InfoTip'
import ArticlePicker from './ArticlePicker'
import FreeBooks from './FreeBooks'
import PasteArticleDialog from './PasteArticleDialog'
import SiteLink from './SiteLink'
import { FREE_SITES_LIST, FREE_TOPIC, TOPICS, TOPIC_SOURCES, type Topic, type TopicSource } from '../lib/sources'

const KEY = 'er-topic'
type Pick = Topic | '전체'

/** 옛 주소(#/free · #/news · #/design · #/topics)로 들어오면 그 분야를 먼저 보여 준다 */
function fromHash(): Pick | null {
  const h = location.hash
  return h === '#/free' ? FREE_TOPIC : h === '#/news' ? '뉴스·시사' : h === '#/design' ? '디자인' : null
}

function Row({ d, onBrowse }: { d: TopicSource; onBrowse: (d: TopicSource) => void }) {
  return (
    <li className="flex items-center gap-3 py-3.5" data-testid="topic-row">
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold leading-snug">{d.name}</p>
        <p className="mt-1 flex flex-wrap gap-1">
          {d.sub && <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{d.sub}</span>}
          <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">{d.level}</span>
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
      return (TOPICS as readonly string[]).includes(v ?? '') ? (v as Topic) : '전체'
    } catch {
      return '전체'
    }
  })
  const [pasting, setPasting] = useState(false)
  const [browse, setBrowse] = useState<{ name: string; url: string } | null>(null)
  const [pickedUrl, setPickedUrl] = useState<string | undefined>()
  const pick = (t: Pick) => {
    setTopic(t)
    try {
      localStorage.setItem(KEY, t)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  const rowsOf = (t: Topic) => TOPIC_SOURCES.filter((s) => s.topic === t)
  const onBrowse = (d: TopicSource) => setBrowse({ name: d.name, url: d.url })
  const card = 'rounded-3xl border border-neutral-200 bg-paper px-4 pb-2 pt-1'

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="page-title whitespace-nowrap">추천</h1>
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
              영어로 읽을 사이트를 분야별로 모았어요. 위의 분야 칩으로 골라 보세요. 「글 보기」를 누르면 <b>앱 안에서 글 목록</b>이 뜨고, 글을 고르면 본문을 가져와 서재에 담아요. 단어를 누르면 뜻이 나와요. 「사이트 열기」는 그 사이트로 바로 가요.
            </span>
            <span className="mt-1.5 block text-white/80">
              사이트가 접근을 막으면 가져오기가 안 될 수 있어요. 그럴 땐 본문을 직접 복사해 「붙여넣기」에 넣으세요. 「열기」는 사이트로 이동해요.
            </span>
            <span className="mt-1.5 block text-white/80">
              난이도는 어휘와 문장 길이를 보고 정한 <b className="text-white">저의 판단</b>이에요(측정값 아님). 처음에는 「쉬운 영어」부터 권해요. 「무료 책 · PDF」는 등급별로 고르는 무료 책 사이트 모음이에요.
            </span>
          </InfoTip>
        </span>
      </div>

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="분야" data-testid="topic-chips">
        {(['전체', ...TOPICS] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={topic === t}
            onClick={() => pick(t)}
            data-testid="topic-chip"
            data-topic={t}
            className={`flex-none whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold ${topic === t ? 'border-forest bg-forest text-white' : 'border-neutral-300 bg-paper text-neutral-700 active:bg-neutral-100'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {topic === FREE_TOPIC ? (
        <FreeBooks embedded />
      ) : topic === '전체' ? (
        <div className="space-y-4" data-testid="topiclist">
          {TOPICS.map((t) =>
            t === FREE_TOPIC ? (
              <section key={t} data-testid="topic-section" data-topic={t}>
                <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-[15px] font-bold text-forest">
                  {t}
                  <span className="text-xs font-semibold text-neutral-400">{FREE_SITES_LIST.length}곳</span>
                </h2>
                <div className={`${card} flex items-center gap-3 py-3.5`}>
                  <p className="min-w-0 flex-1 text-sm leading-snug text-neutral-500">입문부터 고전까지, PDF로 받거나 사이트에서 읽을 수 있는 무료 책 사이트를 등급별로 모았어요.</p>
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
          onClose={() => {
            setPasting(false)
            setPickedUrl(undefined)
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

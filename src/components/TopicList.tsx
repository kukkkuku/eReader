import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import InfoTip from './InfoTip'
import SiteLink from './SiteLink'
import ArticlePicker from './ArticlePicker'
import PasteArticleDialog from './PasteArticleDialog'
import { TOPICS, TOPIC_SOURCES, type Topic } from '../lib/sources'

const KEY = 'er-topic'

/** 분야별 읽을거리: 분야를 고르면 그 분야의 사이트가 나온다. 「글 보기」는 앱 안에서 글 목록을 열어 서재에 담는다(디자인 목록과 같은 방식). */
export default function TopicList({ onAdded }: { onAdded: (id: string) => void }) {
  const [topic, setTopic] = useState<Topic | '전체'>(() => {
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
  const list = TOPIC_SOURCES.filter((s) => topic === '전체' || s.topic === topic)
  const pick = (t: Topic | '전체') => {
    setTopic(t)
    try {
      localStorage.setItem(KEY, t)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="page-title whitespace-nowrap">분야별 읽을거리</h1>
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
          <InfoTip wide label="분야별 읽을거리 사용법 보기">
            <span className="block">
              관심 분야를 고르면 그 분야의 영어 사이트가 나와요. 「글 보기」를 누르면 <b>앱 안에서 글 목록</b>이 뜨고, 글을 고르면 본문을 가져와 서재에 담아요. 단어를 누르면 뜻이 나와요.
            </span>
            <span className="mt-1.5 block text-white/80">
              사이트가 접근을 막으면 가져오기가 안 될 수 있어요. 그럴 땐 본문을 직접 복사해 「기사 붙여넣기」에 넣으세요. 「열기」는 사이트로 이동해요.
            </span>
            <span className="mt-1.5 block text-white/80">
              난이도는 어휘와 문장 길이를 보고 정한 <b className="text-white">저의 판단</b>이에요(측정값 아님). 처음에는 「쉬운 영어」 분야부터 권해요.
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

      <div className="rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-1">
        <ul className="divide-y divide-neutral-100" data-testid="topiclist">
          {list.map((d) => (
            <li key={d.url} className="flex items-center gap-3 py-3.5" data-testid="topic-row">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-snug">{d.name}</p>
                <p className="mt-1 flex flex-wrap gap-1">
                  <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{d.topic}</span>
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
                  <button
                    type="button"
                    onClick={() => setBrowse({ name: d.name, url: d.url })}
                    data-testid="topic-open"
                    className="rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20"
                  >
                    글 보기
                  </button>
                  <SiteLink url={d.url} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-neutral-400">링크는 각 사이트로 연결할 뿐이에요. 글의 저작권과 이용 조건은 각 사이트에서 확인하세요.</p>
      </div>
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

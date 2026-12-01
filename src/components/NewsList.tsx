import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import { NEWS_SOURCES } from '../lib/sources'
import ArticlePicker from './ArticlePicker'
import PasteArticleDialog from './PasteArticleDialog'
import SiteLink from './SiteLink'

export default function NewsList({ onAdded }: { onAdded: (id: string) => void }) {
  const [pasting, setPasting] = useState(false)
  const [browse, setBrowse] = useState<{ name: string; url: string } | null>(null)
  const [pickedUrl, setPickedUrl] = useState<string | undefined>()
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="page-title whitespace-nowrap">영어 뉴스</h1>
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
      </div>
      <div className="rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-1">
        <ul className="divide-y divide-neutral-100" data-testid="newslist">
          {NEWS_SOURCES.map((n) => (
            <li key={n.url} className="flex items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-snug">{n.name}</p>
                <p className="mt-0.5 text-sm leading-snug text-neutral-500">
                  {n.level} · {n.desc}
                </p>
              </div>
              <div className="flex flex-none flex-col items-stretch gap-0.5">
                <button
                  type="button"
                  onClick={() => setBrowse({ name: n.name, url: n.url })}
                  data-testid="news-open"
                  className="rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20"
                >
                  글 보기
                </button>
                <SiteLink url={n.url} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs leading-relaxed text-neutral-400">
          기사를 읽다가 공부할 글이 생기면 본문을 복사해서 아래 「기사 붙여넣기」로 서재에 추가하세요. 단어를 누르면 뜻이 나와요.
        </p>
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

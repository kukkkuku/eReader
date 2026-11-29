import { useState } from 'react'
import { NEWS_SOURCES } from '../lib/sources'
import LinkSheet, { type LinkItem } from './LinkSheet'
import PasteArticleDialog from './PasteArticleDialog'

export default function NewsList({ onAdded }: { onAdded: (id: string) => void }) {
  const [pasting, setPasting] = useState(false)
  const [sheet, setSheet] = useState<LinkItem | null>(null)
  return (
    <div>
      <h1 className="page-title mb-3">영어 뉴스</h1>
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
              <button
                type="button"
                onClick={() => setSheet({ name: n.name, chips: [n.level], desc: n.desc, url: n.url })}
                data-testid="news-open"
                className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20"
              >
                보기
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs leading-relaxed text-neutral-400">
          기사를 읽다가 공부할 글이 생기면 본문을 복사해서 아래 「기사 붙여넣기」로 서재에 추가하세요. 단어를 누르면 뜻이 나와요.
        </p>
        <button
          type="button"
          onClick={() => setPasting(true)}
          data-testid="paste-article-open"
          className="mt-3 rounded-2xl border border-neutral-300 bg-paper px-5 py-3 text-[15px] font-semibold active:bg-neutral-100"
        >
          기사 붙여넣기
        </button>
      </div>
      {sheet && <LinkSheet item={sheet} onClose={() => setSheet(null)} hint="읽다가 공부할 기사의 주소를 복사해 아래 「기사 붙여넣기」에 넣으면 본문을 가져와 서재에 담을 수 있어요." />}
      {pasting && (
        <PasteArticleDialog
          onClose={() => setPasting(false)}
          onAdded={(id) => {
            setPasting(false)
            onAdded(id)
          }}
        />
      )}
    </div>
  )
}

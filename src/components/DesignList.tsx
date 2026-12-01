import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import InfoTip from './InfoTip'
import SiteLink from './SiteLink'
import ArticlePicker from './ArticlePicker'
import PasteArticleDialog from './PasteArticleDialog'
import { DESIGN_SOURCES } from '../lib/sources'

/** 디자인 매체 · 아티클: 읽을 사이트 목록 + 기사 주소를 붙여넣어 서재에 담기 */
export default function DesignList({ onAdded }: { onAdded: (id: string) => void }) {
  const [pasting, setPasting] = useState(false)
  const [browse, setBrowse] = useState<{ name: string; url: string } | null>(null)
  const [pickedUrl, setPickedUrl] = useState<string | undefined>()
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="page-title whitespace-nowrap">디자인</h1>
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
          <InfoTip wide label="디자인 매체 사용법 보기">
            <span className="block">
              디자인 매체와 아티클을 모았어요. 「글 보기」를 누르면 <b>앱 안에서 그 매체의 글 목록</b>이 뜨고, 글을 고르면 본문을 바로 가져와 서재에 담을 수 있어요(사이트로 나가지 않아요). 단어를 누르면 뜻이 나와요. 읽던 기사의 주소를 복사했다면 「기사 붙여넣기」에 넣어도 돼요.
            </span>
            <span className="mt-1.5 block text-white/80">
              사이트가 접근을 막으면 가져오기가 안 될 수 있어요. 그럴 땐 글 본문을 직접 복사해 붙여넣으세요.
            </span>
            <span className="mt-1.5 block text-white/80">
              난이도는 전문 용어와 문장 길이를 보고 정한 <b className="text-white">저의 판단</b>이에요(측정값 아님). 디자인 글은 용어와 비유가 많아서 중급 이상을 권해요.
            </span>
          </InfoTip>
        </span>
      </div>
      <div className="rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-1">
        <ul className="divide-y divide-neutral-100" data-testid="designlist">
          {DESIGN_SOURCES.map((d) => (
            <li key={d.url} className="flex items-center gap-3 py-3.5" data-testid="design-row">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-snug">{d.name}</p>
                <p className="mt-1 flex flex-wrap gap-1">
                  <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{d.field}</span>
                  <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">{d.level}</span>
                </p>
                <p className="mt-1 text-sm leading-snug text-neutral-500">{d.desc}</p>
              </div>
              {d.field.includes('정리 글') ? (
                <a href={d.url} target="_blank" rel="noreferrer" className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-[15px] font-bold text-forest active:bg-forest/20">
                  열기
                </a>
              ) : (
                <div className="flex flex-none flex-col items-stretch gap-0.5">
                  <button
                    type="button"
                    onClick={() => setBrowse({ name: d.name, url: d.url })}
                    data-testid="design-open"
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

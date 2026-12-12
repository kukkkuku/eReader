import { useState } from 'react'
import type { BookMeta } from '../lib/types'
import ArticleCover, { BookPlaceholder } from './ArticleCover'

// 표지가 없는 책의 기본 표지(심플 테마): 제목으로 색이 정해지는 차분한 파스텔. 같은 책은 늘 같은 색
const PASTELS = ['#e3c4be', '#bccedd', '#c4d4bb', '#d0c8df', '#e8d4b4', '#eadfae', '#b9d5d1', '#d9cfc4']
export const pastelOf = (title: string): string => {
  let h = 0
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0
  return PASTELS[h % PASTELS.length]
}
/** 「Pride and Prejudice — Jane Austen」 → 「Pride and Prejudice」(표지에는 책 이름만) */
const shortTitle = (t: string) => t.split(/\s[—–-]\s/)[0].trim()

function PastelCover({ title, className = '', big }: { title: string; className?: string; big?: boolean }) {
  const t = shortTitle(title)
  return (
    <div className={`relative flex items-center justify-center overflow-hidden px-0.5 py-1 text-center ${className}`} style={{ background: pastelOf(t) }} data-testid="pastel-cover">
      <span className="absolute inset-y-0 left-[5px] w-px bg-black/10" aria-hidden />
      <span className={`line-clamp-4 font-serif font-bold leading-tight text-[#4b423b] [overflow-wrap:break-word] ${big ? 'text-[13px]' : 'text-[8px]'}`}>{t}</span>
    </div>
  )
}

/** 서재 카드의 표지. 책은 첫 쪽 · 초록 타일, 기사는 대표 이미지 · 신문 일러스트 */
export default function BookCover({ book, small }: { book: BookMeta; small?: boolean }) {
  const [hotFailed, setHotFailed] = useState(false)
  const isArticle = book.kind === 'text'
  const box = `${small ? 'h-[74px] w-[52px]' : 'h-[120px] w-[86px]'} flex-none overflow-hidden rounded-lg border border-neutral-200`

  if (book.cover) {
    return (
      <div className={`relative ${box}`}>
        <img src={book.cover} alt="" className="h-full w-full object-cover" />
        {isArticle && <ArticleTag small={small} />}
      </div>
    )
  }
  if (isArticle) {
    // 작은 표지를 아직 못 만들었으면(사이트가 막은 경우 등) 이미지 주소를 그대로 한 번 시도하고, 안 되면 일러스트
    if (book.thumbUrl && !hotFailed) {
      return (
        <div className={`relative ${box}`}>
          <img
            src={book.thumbUrl}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setHotFailed(true)}
            className="h-full w-full object-cover"
          />
          <ArticleTag small={small} />
        </div>
      )
    }
    return (
      <div className={`relative ${box}`}>
        <ArticleCover className="only-cute h-full w-full" />
        <PastelCover title={book.title} big={!small} className="only-simple h-full w-full" />
      </div>
    )
  }
  return (
    <div className={box}>
      <BookPlaceholder className="only-cute h-full w-full" />
      <PastelCover title={book.title} big={!small} className="only-simple h-full w-full" />
    </div>
  )
}

function ArticleTag({ small }: { small?: boolean }) {
  return <span className={`absolute bottom-0.5 left-0.5 rounded bg-black/65 font-bold leading-none text-white ${small ? 'px-1 py-0.5 text-[9px]' : 'bottom-1 left-1 px-1.5 py-0.5 text-[10px]'}`}>기사</span>
}

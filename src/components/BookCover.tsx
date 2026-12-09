import { useState } from 'react'
import type { BookMeta } from '../lib/types'
import ArticleCover, { BookPlaceholder } from './ArticleCover'

/** 서재 카드의 표지. 책은 첫 쪽 · 초록 타일, 기사는 대표 이미지 · 신문 일러스트 */
export default function BookCover({ book, small, fill }: { book: BookMeta; small?: boolean; fill?: boolean }) {
  const [hotFailed, setHotFailed] = useState(false)
  const isArticle = book.kind === 'text'
  const box = `${fill ? 'aspect-[2/3] w-full' : small ? 'h-[74px] w-[52px]' : 'h-[120px] w-[86px]'} flex-none overflow-hidden rounded-lg border border-neutral-200`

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
        <ArticleCover className="h-full w-full" />
      </div>
    )
  }
  return (
    <div className={box}>
      <BookPlaceholder className="h-full w-full" />
    </div>
  )
}

function ArticleTag({ small }: { small?: boolean }) {
  return <span className={`absolute bottom-0.5 left-0.5 rounded bg-black/65 font-bold leading-none text-white ${small ? 'px-1 py-0.5 text-[9px]' : 'bottom-1 left-1 px-1.5 py-0.5 text-[10px]'}`}>기사</span>
}

import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import type { BookMeta } from '../lib/types'
import ArticleCover from './ArticleCover'

/** 서재 카드의 표지. 책은 첫 쪽 · 초록 타일, 기사는 대표 이미지 · 신문 일러스트 */
export default function BookCover({ book }: { book: BookMeta }) {
  const [hotFailed, setHotFailed] = useState(false)
  const isArticle = book.kind === 'text'
  const box = 'h-[120px] w-[86px] flex-none overflow-hidden rounded-lg border border-neutral-100'

  if (book.cover) {
    return (
      <div className={`relative ${box}`}>
        <img src={book.cover} alt="" className="h-full w-full object-cover" />
        {isArticle && <ArticleTag />}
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
          <ArticleTag />
        </div>
      )
    }
    return (
      <div className={`relative ${box}`}>
        <ArticleCover source={book.sourceName} className="h-full w-full" />
        <ArticleTag />
      </div>
    )
  }
  return (
    <div className="flex h-[120px] w-[86px] flex-none items-center justify-center rounded-lg bg-forest text-white">
      <BookOpen size={32} />
    </div>
  )
}

function ArticleTag() {
  return <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">기사</span>
}

import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Trash2 } from 'lucide-react'
import { deleteBook, listBooks } from '../lib/db'
import type { BookMeta } from '../lib/types'
import AddBookDialog from './AddBookDialog'

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [adding, setAdding] = useState(false)

  const reload = useCallback(() => {
    void listBooks().then(setBooks)
  }, [])
  useEffect(reload, [reload])

  const remove = async (b: BookMeta) => {
    if (!confirm(`「${b.title}」을(를) 서재에서 지울까요?\n읽던 자리도 함께 지워져요.`)) return
    await deleteBook(b.id)
    reload()
  }

  return (
    <div>
      <header className="mb-5 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-forest">서재</h1>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark"
        >
          책 추가
        </button>
      </header>

      {books === null ? null : books.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">아직 책이 없어요</p>
          <p className="mt-1 text-sm text-neutral-500">오른쪽 위 「책 추가」로 영어 PDF · 사진 · 붙여넣은 글을 추가해 보세요.
            읽을거리가 없으면 위쪽 「서재」 메뉴의 「무료 PDF」 · 「영어 뉴스」를 둘러보세요.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {books.map((b) => (
            <li key={b.id} className="flex gap-4 rounded-3xl border border-neutral-200 bg-white p-4">
              {b.cover ? (
                <img src={b.cover} alt="" className="h-[120px] w-[86px] flex-none rounded-lg border border-neutral-100 object-cover" />
              ) : (
                <div className="flex h-[120px] w-[86px] flex-none items-center justify-center rounded-lg bg-forest text-white">
                  <BookOpen size={32} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="line-clamp-2 break-words text-lg font-bold leading-snug">{b.title}</h2>
                  <button
                    type="button"
                    onClick={() => void remove(b)}
                    aria-label={`${b.title} 삭제`}
                    className="flex-none rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onOpen(b.id)}
                  className="mt-3 block w-full rounded-2xl bg-forest px-4 pb-2.5 pt-2.5 text-left text-white active:bg-forest-dark"
                >
                  <span className="flex items-center justify-between font-semibold">
                    <span>{(b.mode === 'orig' && b.pdfPages ? (b.pdfPage ?? 0) > 0 : b.lastPage > 0) ? '이어서 읽기' : '읽기 시작'}</span>
                    <span className="text-sm">
                      {b.mode === 'orig' && b.pdfPages
                        ? `${Math.min((b.pdfPage ?? 0) + 1, b.pdfPages)} / ${b.pdfPages}쪽`
                        : `${Math.min(b.lastPage + 1, b.pageCount)} / ${b.pageCountExact ? '' : '약 '}${b.pageCount}쪽`}
                    </span>
                  </span>
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/25">
                    <span
                      className="block h-full bg-white/80"
                      style={{
                        width: `${Math.min(100, (b.mode === 'orig' && b.pdfPages ? ((b.pdfPage ?? 0) + 1) / b.pdfPages : (b.lastPage + 1) / Math.max(1, b.pageCount)) * 100)}%`,
                      }}
                    />
                  </span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <AddBookDialog
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false)
            reload()
            onOpen(id)
          }}
        />
      )}
    </div>
  )
}

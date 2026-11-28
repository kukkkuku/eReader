import { FREE_BOOKS, FREE_SITES } from '../lib/sources'

export default function FreeBooks() {
  return (
    <div>
      <h1 className="mb-3 text-3xl font-bold text-forest">무료 PDF</h1>
      <div className="rounded-3xl border border-neutral-200 bg-white px-4 pb-4 pt-3">
        <p className="pb-3 text-[15px] leading-relaxed text-neutral-600">
          iPhone·iPad에서는 PDF를 열고 <b>공유 → 파일에 저장</b>을 선택하세요. 앱으로 돌아와 <b>책 추가</b>에서 저장한 파일을 열면 돼요.
          <br />
          <span className="text-sm text-neutral-500">
            「열기」 버튼의 책은 그 사이트의 책 페이지로 가요. PDF가 없는 책은 글을 복사해 <b>책 추가 → 클립보드에서 붙여넣기</b>로 추가할 수도 있어요.
          </span>
        </p>
        <ul className="divide-y divide-neutral-100 border-t border-neutral-100" data-testid="freelist">
          {FREE_BOOKS.map((b) => (
            <li key={b.title} className="flex items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold leading-snug">{b.title}</p>
                <p className="mt-0.5 text-sm leading-snug text-neutral-500">
                  {b.level} · {b.desc} · {b.source}
                </p>
              </div>
              <a
                href={b.url}
                target="_blank"
                rel="noreferrer"
                className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-center text-[15px] font-bold leading-tight text-forest active:bg-forest/20"
              >
                {b.pdf ? (
                  <>
                    PDF
                    <br />
                    열기
                  </>
                ) : (
                  '열기'
                )}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-neutral-100 pt-3 text-[15px] leading-relaxed text-neutral-600">
          사이트에서 읽기 ·{' '}
          {FREE_SITES.map((s, i) => (
            <span key={s.url}>
              {i > 0 && ' · '}
              <a href={s.url} target="_blank" rel="noreferrer" className="font-bold text-forest underline">
                {s.name}
              </a>
            </span>
          ))}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-neutral-400">
          링크는 각 사이트로 연결할 뿐이에요. 저작권이 남아 있는 책은 그 사이트의 이용 조건을 확인하세요.
        </p>
      </div>
    </div>
  )
}

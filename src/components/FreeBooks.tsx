import { useState } from 'react'
import InfoTip from './InfoTip'
import { FREE_BOOKS, FREE_SITES, GRADES, type Grade } from '../lib/sources'

const FILTER_KEY = 'free-grade-filter'
function readFilter(): Grade | 'all' {
  try {
    const v = localStorage.getItem(FILTER_KEY)
    if (v && GRADES.some((g) => g.grade === v)) return v as Grade
  } catch {
    /* 기본값 */
  }
  return 'all'
}

export default function FreeBooks() {
  const [filter, setFilter] = useState<Grade | 'all'>(readFilter)
  const pick = (f: Grade | 'all') => {
    setFilter(f)
    try {
      localStorage.setItem(FILTER_KEY, f)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h1 className="page-title">무료 PDF</h1>
        <select
          value={filter}
          onChange={(e) => pick(e.target.value as Grade | 'all')}
          aria-label="등급 고르기"
          data-testid="grade-select"
          className="min-w-0 rounded-xl border border-neutral-300 bg-paper py-2 pl-3 pr-2 text-[15px] font-semibold text-forest"
        >
          <option value="all">전체 ({FREE_BOOKS.length})</option>
          {GRADES.map((g) => {
            const n = FREE_BOOKS.filter((b) => b.grade === g.grade).length
            return n ? (
              <option key={g.grade} value={g.grade}>
                {g.grade} {g.cefr} ({n})
              </option>
            ) : null
          })}
        </select>
        <span className="ml-auto flex-none">
        <InfoTip wide label="무료 PDF 사용법과 등급 설명 보기">
          <span className="block">
            iPhone·iPad에서는 PDF를 열고 <b>공유 → 파일에 저장</b>을 선택하세요. 앱으로 돌아와 <b>책 추가</b>에서 저장한 파일을 열면 돼요.
          </span>
          <span className="mt-1.5 block text-white/80">
            「열기」 버튼의 책은 그 사이트의 책 페이지로 가요. PDF가 없는 책은 글을 복사해 <b>책 추가 → 클립보드에서 붙여넣기</b>로 추가할 수도 있어요.
          </span>
          <span className="mt-1.5 block text-white/80">Project Gutenberg 사이트가 점검 중이면 책 아래의 <b>「안 열리면 →」</b> 링크(Standard Ebooks · Wikisource)로 같은 책을 볼 수 있어요.</span>
          <span className="mt-2 block border-t border-white/20 pt-2">
            위에서 아래로 갈수록 어려워져요. <b>초급 · 초중급</b>이 처음 읽기 시작하기 좋은 구간이에요. 등급은 분량 · 문장 길이를 보고 나눈 <b>대략의 기준</b>이라 사이트마다 달라요.
          </span>
          <span className="mt-1.5 block text-white/80">
            {GRADES.map((g) => (
              <span key={g.grade} className="block">
                <b className="text-white">{g.grade}</b> {g.cefr} · {g.desc}
              </span>
            ))}
          </span>
        </InfoTip>
        </span>
      </div>
      <div className="rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-3">
        <div data-testid="freelist">
          {GRADES.map((g) => {
            if (filter !== 'all' && filter !== g.grade) return null
            const items = FREE_BOOKS.filter((b) => b.grade === g.grade)
            if (!items.length) return null
            return (
              <section key={g.grade} className="mt-4" data-testid={`grade-${g.grade}`}>
                <h2 className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${g.sweet ? 'bg-forest text-white' : 'bg-forest-soft text-forest'}`}>{g.grade}</span>
                  <span className="text-xs font-semibold text-neutral-500">{g.cefr}</span>
                  {g.sweet && <span className="text-xs font-bold text-forest">★ 추천 구간</span>}
                </h2>
                <p className="mt-1 text-xs text-neutral-500">{g.desc}</p>
                <ul className="mt-1 divide-y divide-neutral-100 border-t border-neutral-100">
                  {items.map((b) => (
                    <li key={b.title} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-bold leading-snug">{b.title}</p>
                        <p className="mt-0.5 text-sm leading-snug text-neutral-500">
                          {b.desc} · {b.source}
                        </p>
                        {b.alt && (
                          <a href={b.alt.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-[13px] font-semibold text-forest underline" data-testid="alt-link">
                            안 열리면 → {b.alt.name}
                          </a>
                        )}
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
              </section>
            )
          })}
        </div>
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

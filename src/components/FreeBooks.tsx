import { useState } from 'react'
import InfoTip from './InfoTip'
import { FREE_SITES_LIST, GRADES, coversGrade, gradeRange, type FreeSite, type Grade } from '../lib/sources'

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

function SiteRow({ s }: { s: FreeSite }) {
  return (
    <li className="flex items-center gap-3 py-3" data-testid="site-row">
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-snug">{s.name}</p>
        <p className="mt-1 flex flex-wrap gap-1">
          <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{gradeRange(s)}</span>
          {s.kind.map((k) => (
            <span key={k} className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
              {k}
            </span>
          ))}
        </p>
        <p className="mt-1 text-sm leading-snug text-neutral-500">{s.desc}</p>
      </div>
      <a
        href={s.url}
        target="_blank"
        rel="noreferrer"
        className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-center text-[15px] font-bold leading-tight text-forest active:bg-forest/20"
      >
        열기
      </a>
    </li>
  )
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
  const countFor = (g: Grade) => FREE_SITES_LIST.filter((s) => coversGrade(s, g)).length
  const filtered = filter === 'all' ? [] : FREE_SITES_LIST.filter((s) => coversGrade(s, filter))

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
          <option value="all">전체 ({FREE_SITES_LIST.length})</option>
          {GRADES.map((g) => (
            <option key={g.grade} value={g.grade}>
              {g.grade} {g.cefr} ({countFor(g.grade)})
            </option>
          ))}
        </select>
        <span className="ml-auto flex-none">
          <InfoTip wide label="무료 읽을거리 사이트 사용법과 등급 설명 보기">
            <span className="block">
              책 한 권이 아니라 <b>읽을거리가 모여 있는 사이트</b>를 등급별로 모았어요. 「열기」를 누르면 그 사이트로 가요.
            </span>
            <span className="mt-1.5 block text-white/80">
              iPhone·iPad에서 PDF는 열고 <b>공유 → 파일에 저장</b>을 선택한 뒤, 앱의 <b>책 추가</b>에서 저장한 파일을 열면 돼요. 사이트에서 바로 읽는 곳은 글을 복사해 <b>책 추가 → 클립보드에서 붙여넣기</b>로 가져올 수도 있어요.
            </span>
            <span className="mt-1.5 block text-white/80">
              표시: <b className="text-white">PDF</b> 파일로 받기 · <b className="text-white">읽기</b> 사이트에서 읽기 · <b className="text-white">듣기</b> 음성 · <b className="text-white">빌려 읽기</b> 계정 · 회원증으로 빌리기
            </span>
            <span className="mt-2 block border-t border-white/20 pt-2">
              드롭리스트에서 등급을 고르면 <b>그 등급을 다루는 사이트</b>가 보여요(한 사이트가 여러 등급에 걸쳐 있어요). <b>초급 · 초중급</b>이 처음 읽기 시작하기 좋은 구간이에요. 등급은 사이트가 밝힌 수준과 분량을 보고 나눈 <b>대략의 기준</b>이에요.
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

      <div className="rounded-3xl border border-neutral-200 bg-paper px-4 pb-4 pt-1">
        <div data-testid="freelist">
          {filter === 'all' ? (
            GRADES.map((g) => {
              const items = FREE_SITES_LIST.filter((s) => s.from === g.grade)
              if (!items.length) return null
              return (
                <section key={g.grade} className="mt-3" data-testid={`grade-${g.grade}`}>
                  <h2 className="flex flex-wrap items-baseline gap-x-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${g.sweet ? 'bg-forest text-white' : 'bg-forest-soft text-forest'}`}>{g.grade}부터</span>
                    <span className="text-xs font-semibold text-neutral-500">{g.cefr}</span>
                    {g.sweet && <span className="text-xs font-bold text-forest">★ 추천 구간</span>}
                  </h2>
                  <ul className="mt-1 divide-y divide-neutral-100 border-t border-neutral-100">
                    {items.map((s) => (
                      <SiteRow key={s.name} s={s} />
                    ))}
                  </ul>
                </section>
              )
            })
          ) : (
            <section className="mt-3" data-testid={`grade-${filter}`}>
              <p className="text-xs text-neutral-500">
                <b className="text-forest">{filter}</b> 등급을 다루는 사이트 {filtered.length}곳
              </p>
              <ul className="mt-1 divide-y divide-neutral-100 border-t border-neutral-100">
                {filtered.map((s) => (
                  <SiteRow key={s.name} s={s} />
                ))}
              </ul>
            </section>
          )}
        </div>
        <p className="mt-3 border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-400">
          링크는 각 사이트로 연결할 뿐이에요. 저작권이 남아 있는 책은 그 사이트의 이용 조건을 확인하세요.
        </p>
      </div>
    </div>
  )
}

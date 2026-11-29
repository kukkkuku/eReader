import { useState } from 'react'
import InfoTip from './InfoTip'
import LinkSheet, { type LinkItem } from './LinkSheet'
import { FREE_SITES_LIST, GRADES, coversGrade, gradeRange, type FreeSite, type Grade } from '../lib/sources'

const FILTER_KEY = 'free-grade-filter'
function readFilter(): Grade | 'all' {
  try {
    const v = localStorage.getItem(FILTER_KEY)
    if (v && GRADES.some((g) => g.grade === v) && FREE_SITES_LIST.some((s) => s.from === v)) return v as Grade
  } catch {
    /* 기본값 */
  }
  return 'all'
}

/** 추천 별 개수: 1~4위 ★5 · 5~8위 ★4 · 그 아래 ★3 */
const starsOf = (rank: number) => (rank <= 4 ? 5 : rank <= 8 ? 4 : 3)

function SiteRow({ s, rank, onOpen }: { s: FreeSite; rank: number; onOpen: (i: LinkItem) => void }) {
  const n = starsOf(rank)
  return (
    <li className="flex items-center gap-3 py-3" data-testid="site-row">
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-snug">{s.name}</p>
        <p className="text-[15px] leading-none tracking-wider text-amber-500" role="img" aria-label={`추천 별 ${n}개`} data-testid="stars" data-n={n}>
          {'★'.repeat(n)}
          <span className="text-neutral-300">{'★'.repeat(5 - n)}</span>
        </p>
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
      <button
        type="button"
        onClick={() => onOpen({ name: s.name, chips: [gradeRange(s), ...s.kind], desc: s.desc, url: s.url })}
        data-testid="site-open"
        className="flex-none rounded-xl bg-forest-soft px-4 py-3 text-center text-[15px] font-bold leading-tight text-forest active:bg-forest/20"
      >
        보기
      </button>
    </li>
  )
}

export default function FreeBooks() {
  const [filter, setFilter] = useState<Grade | 'all'>(readFilter)
  const [sheet, setSheet] = useState<LinkItem | null>(null)
  const pick = (f: Grade | 'all') => {
    setFilter(f)
    try {
      localStorage.setItem(FILTER_KEY, f)
    } catch {
      /* 저장 못 해도 이번엔 적용 */
    }
  }
  const countFor = (g: Grade) => FREE_SITES_LIST.filter((s) => coversGrade(s, g)).length
  // 순서는 늘 「유명하고 추천하는 순」. 등급을 고르면 그 등급을 다루는 사이트만 남기고 순위 번호는 그대로 둔다
  const ranked = FREE_SITES_LIST.map((s, i) => ({ s, rank: i + 1 }))
  const shown = filter === 'all' ? ranked : ranked.filter(({ s }) => coversGrade(s, filter))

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
          {GRADES.filter((g) => countFor(g.grade) > 0).map((g) => (
            <option key={g.grade} value={g.grade}>
              {g.grade} {g.cefr} ({countFor(g.grade)})
            </option>
          ))}
        </select>
        <span className="ml-auto flex-none">
          <InfoTip wide label="무료 읽을거리 사이트 사용법과 등급 설명 보기">
            <span className="block">
              책 한 권이 아니라 <b>읽을거리가 모여 있는 사이트</b>를 <b>유명하고 많이 추천하는 순</b>으로 모았어요. 「보기」를 누르면 앱 안에서 설명이 뜨고, 거기서 링크를 복사하거나 사이트를 열 수 있어요.
            </span>
            <span className="mt-1.5 block text-white/80">
              순서는 널리 알려진 정도 · 학습 가이드에서 자주 추천되는 정도 · 바로 무료로 쓸 수 있는지를 보고 정한 <b>저의 판단</b>이고, 이용자 수 같은 측정값은 아니에요.
            </span>
            <span className="mt-1.5 block text-white/80">
              iPhone·iPad에서 PDF는 열고 <b>공유 → 파일에 저장</b>을 선택한 뒤, 앱의 <b>책 추가</b>에서 저장한 파일을 열면 돼요. 사이트에서 바로 읽는 곳은 글을 복사해 <b>책 추가 → 클립보드에서 붙여넣기</b>로 가져올 수도 있어요.
            </span>
            <span className="mt-1.5 block text-white/80">
              표시: <b className="text-white">PDF</b> 파일로 받기 · <b className="text-white">읽기</b> 사이트에서 읽기 · <b className="text-white">듣기</b> 음성 · <b className="text-white">빌려 읽기</b> 계정 · 회원증으로 빌리기
            </span>
            <span className="mt-2 block border-t border-white/20 pt-2">
              드롭리스트에서 등급을 고르면 <b>그 등급에 가장 잘 맞는 사이트</b>만 남아요(한 사이트는 한 등급에만 나와요. 넓게 걸친 사이트는 설명에 범위를 적었어요). 등급은 사이트가 밝힌 수준과 분량을 보고 나눈 <b>대략의 기준</b>이에요.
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
          <p className="mt-3 text-xs text-neutral-500">
            {filter === 'all' ? (
              <>
                쓸 만하고 많이 추천하는 순 · <b className="text-amber-600">★★★★★</b>가 가장 무난한 시작점이에요
              </>
            ) : (
              <>
                <b className="text-forest">{filter}</b> 등급 사이트 {shown.length}곳 · 쓸 만하고 많이 추천하는 순
              </>
            )}
          </p>
          <ul className="mt-1 divide-y divide-neutral-100 border-t border-neutral-100">
            {shown.map(({ s, rank }) => (
              <SiteRow key={s.name} s={s} rank={rank} onOpen={setSheet} />
            ))}
          </ul>
        </div>
        <p className="mt-3 border-t border-neutral-100 pt-3 text-xs leading-relaxed text-neutral-400">
          「보기」로 설명과 링크를 열고, 링크 복사나 사이트 열기를 고를 수 있어요. 링크는 각 사이트로 연결할 뿐이에요. 저작권이 남아 있는 책은 그 사이트의 이용 조건을 확인하세요.
        </p>
      </div>
      {sheet && <LinkSheet item={sheet} onClose={() => setSheet(null)} hint="iPhone·iPad에서 PDF는 열고 공유 → 파일에 저장 후 앱의 책 추가에서 열어요. 사이트에서 읽는 곳은 글을 복사해 책 추가 → 클립보드에서 붙여넣기로 가져올 수 있어요." />}
    </div>
  )
}

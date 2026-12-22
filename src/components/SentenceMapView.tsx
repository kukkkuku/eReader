import { ROUTE, SLOT_INFO, verbCountOk, type MapChunk, type MapSlot, type SentenceMap } from '../lib/sentenceMap'

// 칸 색(「영어 평서문 구조 지도」와 같게): 뼈대 = 파랑, 동사 = 빨강, 수식어 거품(①③⑥) = 주황, 형용사 거품(②-1 ⑤-1) = 초록,
// 동명사 · to부정사 꼬리(②-2 ⑤-2) = 남색. 밝은 · 어두운 화면 둘 다 읽히는 500 계열
const TONE = {
  bone: { label: 'text-blue-500', line: 'border-blue-500' },
  verb: { label: 'text-red-500', line: 'border-red-500' },
  adv: { label: 'text-orange-500', line: 'border-orange-400' },
  adj: { label: 'text-emerald-500', line: 'border-emerald-500' },
  tail: { label: 'text-indigo-400', line: 'border-indigo-400' },
  link: { label: 'text-neutral-500', line: 'border-neutral-400' },
  extra: { label: 'text-orange-500', line: 'border-orange-400' },
} as const

function Chunk({ c }: { c: MapChunk }) {
  const info = SLOT_INFO[c.slot]
  const tone = TONE[info.group]
  const label = `${info.num ? `${info.num} ` : ''}${[c.role, c.kind || info.name].filter(Boolean).join(' · ')}`
  // 동사 아래에는 시제 · 태도 적는다(수동태일 때만 태를 적어 줄인다)
  const verbNote = info.group === 'verb' ? [c.tense, c.voice === '수동태' ? c.voice : ''].filter(Boolean).join(' · ') : ''
  if (c.inner && c.inner.length > 1) {
    return (
      <span className="inline-flex max-w-full flex-col items-start" data-slot={c.slot}>
        <span className={`inline-flex flex-wrap items-start gap-x-1.5 gap-y-2 rounded-lg border-[1.5px] border-dashed ${tone.line} px-1.5 py-1`}>
          {c.inner.map((x, i) => (
            <Chunk key={i} c={x} />
          ))}
        </span>
        <span className={`mt-0.5 break-keep text-[11px] font-bold leading-tight ${tone.label}`}>
          {label} · {c.slot === 'extra' ? '속 나눠 보기' : '안에서 한 바퀴 더'}{c.ko ? ` · ${c.ko}` : ''}
        </span>
      </span>
    )
  }
  const bubble = info.group === 'adv' || info.group === 'adj' || info.group === 'extra'
  return (
    <span className="inline-flex flex-col items-center" data-slot={c.slot}>
      <span
        className={
          bubble
            ? `rounded border-[1.5px] ${tone.line} px-1 font-serif text-[15px] leading-snug text-ink`
            : info.group === 'tail'
              ? `rounded border-[1.5px] ${tone.line} bg-indigo-500/10 px-1 font-serif text-[15px] leading-snug text-ink`
              : info.group === 'link'
              ? 'font-serif text-[15px] italic leading-snug text-neutral-500'
              : `border-b-2 ${tone.line} font-serif text-[15px] leading-snug text-ink`
        }
      >
        {c.text}
      </span>
      <span className={`mt-0.5 whitespace-nowrap text-[11px] font-bold ${tone.label}`}>{label}</span>
      {verbNote && <span className={`whitespace-nowrap text-[10.5px] font-semibold ${tone.label} opacity-80`}>{verbNote}</span>}
      {c.ko && <span className="max-w-[12rem] text-center text-[11px] leading-tight text-neutral-500">{c.ko}</span>}
    </span>
  )
}

function Legend() {
  const dot = (cls: string, txt: string) => (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm border-2 ${cls}`} />
      {txt}
    </span>
  )
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-500">
      {dot('border-blue-500', '뼈대')}
      {dot('border-red-500', '동사')}
      {dot('border-orange-400', '수식어 거품(①③⑥)')}
      {dot('border-emerald-500', '형용사 거품(②-1 ⑤-1)')}
      {dot('border-indigo-400', '동명사·to부정사 꼬리(②-2 ⑤-2)')}
    </p>
  )
}

const ROUTE_TONE: Record<string, string> = {
  bone: 'border-blue-500 bg-blue-500 text-white',
  verb: 'border-red-500 bg-red-500 text-white',
  adv: 'border-orange-400 bg-orange-400 text-white',
  adj: 'border-emerald-500 bg-emerald-500 text-white',
  tail: 'border-indigo-400 bg-indigo-400 text-white',
}
/** 지도 위의 길: ① ~ ⑥ 칸 가운데 이 문장이 지나간 칸만 색으로 켠다 */
function Route({ chunks }: { chunks: MapChunk[] }) {
  const used = new Set<MapSlot>(chunks.map((c) => c.slot))
  return (
    <div data-testid="map-route">
      <p className="text-[11px] font-bold text-neutral-500">지도 위에서 이 문장이 지나간 길</p>
      <p className="mt-1 flex flex-wrap items-center gap-1">
        {ROUTE.map((slot) => {
          const info = SLOT_INFO[slot]
          const on = used.has(slot)
          return (
            <span
              key={slot}
              title={info.name}
              className={`rounded-md border-[1.5px] px-1.5 py-0.5 text-[11px] font-bold leading-none ${on ? ROUTE_TONE[info.group] : 'border-neutral-300 text-neutral-400 opacity-60'}`}
              data-on={on ? '1' : '0'}
            >
              {info.num}
            </span>
          )
        })}
      </p>
    </div>
  )
}

/** 문장 지도 그림: 칸 번호가 붙은 덩어리 → 뼈대 → 동사 세기 → 덩어리 해석 → 헷갈리기 쉬운 곳. 앱 안 분석과 AI 앱에서 받아 온 답이 같이 쓴다 */
export default function SentenceMapView({ data, by }: { data: SentenceMap; /** 분석한 AI 이름(없으면 「AI」) */ by?: string }) {
  const st = { data }
  return (
    <div className="space-y-3" data-testid="map-view">
          <Route chunks={st.data.chunks} />
          <Legend />
          <div className="flex flex-wrap items-start gap-x-2 gap-y-3" data-testid="map-chunks">
            {st.data.chunks.map((c, i) => (
              <Chunk key={i} c={c} />
            ))}
          </div>

          {st.data.skeleton && (
            <div className="border-t border-neutral-100 pt-2.5">
              <p className="text-[11px] font-bold text-blue-500">거품을 걷어 낸 뼈대{st.data.form ? ` · ${st.data.form}` : ''}</p>
              <p className="font-serif text-[15px] text-ink" data-testid="map-skeleton">
                {st.data.skeleton}
              </p>
              {st.data.skeletonKo && <p className="text-[13px] text-neutral-600">{st.data.skeletonKo}</p>}
            </div>
          )}

          {st.data.verbs.length > 0 && (
            <div className="text-[13px] leading-relaxed text-neutral-700" data-testid="map-count">
              <p>
                <b className="text-red-500">진짜 동사 {st.data.verbs.length}개</b> {st.data.verbs.join(' · ')}
              </p>
              <p>
                <b className="text-neutral-600">이어 주는 말 {st.data.links.length}개</b> {st.data.links.length ? st.data.links.join(' · ') : '없음'}
              </p>
              <p className={verbCountOk(st.data) ? 'text-emerald-600' : 'text-orange-600'}>
                {verbCountOk(st.data)
                  ? `${st.data.links.length} + 1 = ${st.data.verbs.length} 맞아요`
                  : `${st.data.links.length} + 1 ≠ ${st.data.verbs.length} — 생략된 that이나 관계사가 있는지 찾아보세요`}
              </p>
              {st.data.countNote && <p className="text-neutral-500">{st.data.countNote}</p>}
            </div>
          )}

          {st.data.reading.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-forest">앞에서부터 덩어리로 읽기</p>
              <p className="text-[14px] leading-relaxed text-ink">{st.data.reading.join(' / ')}</p>
            </div>
          )}

          {st.data.traps.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-orange-500">헷갈리기 쉬운 곳</p>
              <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-neutral-700">
                {st.data.traps.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-neutral-400">{by ? `AI(${by})` : 'AI'} 분석이라 틀릴 수 있어요. 칸 번호는 「영어 평서문 구조 지도」 기준이에요.</p>
    </div>
  )
}

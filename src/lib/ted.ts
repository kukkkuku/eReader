// TED 영상 주소 → 영상 임베드 주소 · 스크립트 주소, 그리고 스크립트에 섞인 시간 표시(00:13) 지우기.

export interface TedTalk {
  slug: string
  /** 앱 안에 띄울 영상(임베드) 주소 */
  embed: string
  /** 스크립트(transcript) 페이지 주소 */
  transcript: string
  /** 영상 페이지 주소 */
  page: string
}

/** ted.com 영상(talks) 주소인지 보고 임베드 · 스크립트 주소를 만든다(아니면 null) */
export function parseTedUrl(url: string): TedTalk | null {
  try {
    const u = new URL(url.trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!/(^|\.)ted\.com$/i.test(u.hostname) || u.hostname.toLowerCase().startsWith('embed.')) return null
    const m = /^\/talks\/(?:lang\/[a-z-]+\/)?([A-Za-z0-9_-]+)(?:\/transcript)?\/?$/.exec(u.pathname)
    if (!m || m[1] === 'lang') return null
    const slug = m[1]
    return {
      slug,
      embed: `https://embed.ted.com/talks/lang/en/${slug}`,
      transcript: `https://www.ted.com/talks/${slug}/transcript`,
      page: `https://www.ted.com/talks/${slug}`,
    }
  } catch {
    return null
  }
}

const STAMP_LINE = /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s*$/

/** 시간 표시만 있는 줄이 여러 개 있으면 스크립트를 복사해 온 글로 본다 */
export function looksLikeTranscript(text: string): boolean {
  return text.split(/\n/).filter((l) => STAMP_LINE.test(l)).length >= 3
}

/** 스크립트의 시간 표시(줄 전체 · 줄 앞)를 지우고, 시간 표시로 나뉘어 있던 글을 문단으로 정리한다 */
export function cleanTranscript(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}\s+(?=\S)/, '')) // 「00:13 One of…」 → 「One of…」
  const out: string[] = []
  let cur = ''
  const flush = () => {
    if (cur.trim()) out.push(cur.trim())
    cur = ''
  }
  for (const l of lines) {
    if (STAMP_LINE.test(l) || /^\s*(?:play|재생)\s*$/i.test(l) || /^\s*(use the up and down arrow keys|press enter to play from that line)/i.test(l)) {
      flush() // 시간 표시가 있던 자리 = 문단 경계
      continue
    }
    if (!l.trim()) {
      flush()
      continue
    }
    cur += (cur ? ' ' : '') + l.trim()
  }
  flush()
  return out.join('\n\n')
}

// ---- 글 추출 서비스(r.jina.ai)가 돌려준 TED 스크립트 페이지(마크다운)에서 스크립트만 뽑기 ----
// 스크립트는 「시간 표시 → 그 대목의 줄들」이 이어진 모양이다. 줄이 문장 중간에서 끊겨 있어서(자막 줄), 일반 기사처럼 「문장처럼 보이는 줄만 남기는」
// 방식으로 거르면 짧은 줄이 빠지고 토막만 남는다. 그래서 시간 표시를 문단 경계로 쓰고, 그 사이의 줄을 이어 붙인다.
const UI_LINE = /^(use the up and down arrow keys|press enter to play from that line|read transcript|show transcript|hide transcript|transcript$|sign in|log in|share this|download|opens in a new window|opens an external website|skip to|accept all|manage (my )?(cookie|consent|preferences)|this website (utilizes|uses)|to learn more, view the following link|we use cookies)/i
const FOOT_LINE = /^(related talks|related|more from|watch next|up next|next up|about ted|privacy|terms of use|cookie policy|copyright|©|follow ted|subscribe|download the ted)/i

/** 문장 단위로 나눠 몇 문장씩 문단으로 묶는다(시간 표시가 없어 문단 경계를 모를 때) */
export function groupSentences(text: string, per = 5): string {
  const sents = text.split(/(?<=[.!?…]["”’')\]]?)\s+/).map((x) => x.trim()).filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < sents.length; i += per) out.push(sents.slice(i, i + per).join(' '))
  return out.join('\n\n')
}

/** 스크립트 페이지 마크다운 → { 제목, 본문(문단은 빈 줄로 구분) } */
export function tedTranscriptFromMarkdown(raw: string): { title: string; body: string } {
  let text = raw.replace(/\r\n?/g, '\n')
  const title = (/^Title:[ \t]*(.+)$/m.exec(text)?.[1] ?? '').split(/\s+[|–—]\s+/)[0].replace(/\s*\(transcript\)\s*$/i, '').trim()
  const mc = text.indexOf('Markdown Content:')
  if (mc >= 0) text = text.slice(mc + 'Markdown Content:'.length)
  text = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 시간 표시가 링크([00:13](…))여도 글자만 남긴다
    .replace(/<[^>]+>/g, '')
    .replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^[ \t]*[*+-][ \t]+/gm, '') // 글머리표
  const lines = text.split('\n').map((l) => l.trim())
  // 스크립트가 시작되는 자리: 「Press Enter to play from that line.」 안내 줄 다음, 없으면 첫 시간 표시, 그것도 없으면 처음부터
  const hint = lines.findIndex((l) => /press enter to play from that line/i.test(l))
  const firstStamp = lines.findIndex((l) => STAMP_LINE.test(l) || /^(?:\d{1,2}:)?\d{1,2}:\d{2}\s+\S/.test(l))
  const from = hint >= 0 ? hint + 1 : firstStamp >= 0 ? firstStamp : 0
  const hasStamps = lines.slice(from).some((l) => STAMP_LINE.test(l) || /^(?:\d{1,2}:)?\d{1,2}:\d{2}\s+\S/.test(l))

  if (hasStamps) {
    // 시간 표시 → 그 대목의 줄들. 시간 표시를 문단 경계로 쓰고 사이의 줄(자막 줄)을 이어 붙인다
    const paras: string[] = []
    let cur: string[] = []
    const flush = () => {
      if (cur.length) paras.push(cur.join(' '))
      cur = []
    }
    for (const l0 of lines.slice(from)) {
      let l = l0
      if (STAMP_LINE.test(l)) {
        flush()
        continue
      }
      const m = /^(?:\d{1,2}:)?\d{1,2}:\d{2}\s+(\S.*)$/.exec(l)
      if (m) {
        flush()
        l = m[1]
      }
      if (!l) continue
      if (FOOT_LINE.test(l)) break
      if (UI_LINE.test(l)) continue
      cur.push(l)
    }
    flush()
    return { title, body: paras.map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n') }
  }

  // 시간 표시가 없을 때: 줄마다 따로 떨어져 있어도 전부 이어 붙인 뒤 몇 문장씩 문단으로 나눈다
  const kept: string[] = []
  for (const l of lines.slice(from)) {
    if (!l) continue
    if (FOOT_LINE.test(l)) break
    if (UI_LINE.test(l)) continue
    kept.push(l)
  }
  return { title, body: groupSentences(kept.join(' ').replace(/\s+/g, ' ')) }
}

// ---- TED 페이지에 들어 있는 데이터에서 대본 읽기 ----
// 대본은 화면 글이 아니라 페이지 속 데이터(__NEXT_DATA__)에 문단 · 자막 줄로 들어 있다. 화면에는 「Read transcript」를 눌러야 나타나서,
// 그려진 화면의 글만 읽으면 대본이 있는 강연도 「없음」으로 보인다.
export interface TedPage {
  title: string
  body: string
  image?: string
  /** 대본의 언어(en 등). 대본이 없으면 빈 글자 */
  lang: string
  /** 대본 줄마다 [시작 초, 글](페이지 데이터에 시각이 있을 때) */
  cues?: Cue[]
  /** 강연 영상 파일(mp4). 대본 시각이 이 파일과 맞는다(유튜브판은 앞에 인트로가 붙어 시각이 어긋난다) */
  mp4?: string
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

/** 강연 페이지 HTML → 제목 · 대본. 페이지 속 데이터를 못 찾으면(사이트가 바뀌었거나 강연 페이지가 아니면) null, 대본만 없으면 body가 빈 글자 */
export function tedFromHtml(html: string): TedPage | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const image = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? undefined
  interface Data {
    props?: { pageProps?: { videoData?: { title?: string; videoPlayerData?: unknown }; transcriptData?: { translation?: { language?: { internalLanguageCode?: string }; paragraphs?: { cues?: { text?: string; time?: number }[] }[] } | null } | null } }
  }
  let title = ''
  try {
    const p = (JSON.parse(doc.getElementById('__NEXT_DATA__')?.textContent || '{}') as Data).props?.pageProps
    title = oneLine(p?.videoData?.title ?? '')
    const tr = p?.transcriptData?.translation
    const body = (tr?.paragraphs ?? []).map((q) => oneLine((q.cues ?? []).map((c) => c.text ?? '').join(' '))).filter(Boolean).join('\n\n')
    // 대본 줄의 시각(밀리초)이 있으면 같이 담는다(영상과 문장 잇기)
    const cues: Cue[] = []
    for (const q of tr?.paragraphs ?? []) for (const c of q.cues ?? []) if (typeof c.time === 'number' && c.text) cues.push([c.time / 1000, oneLine(c.text)])
    const ordered = cues.length >= 3 && cues.every((c, i) => i === 0 || c[0] >= cues[i - 1][0])
    // 영상 파일: videoPlayerData.resources.h264(가장 높은 화질). 문자열로 올 때도 있다
    let vp = p?.videoData?.videoPlayerData as unknown
    if (typeof vp === 'string') {
      try {
        vp = JSON.parse(vp)
      } catch {
        vp = null
      }
    }
    const h264 = ((vp as { resources?: { h264?: { bitrate?: number; file?: string }[] } } | null)?.resources?.h264 ?? []).filter((x) => /^https:\/\/.+\.mp4(\?|$)/i.test(x.file ?? ''))
    const mp4 = h264.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]?.file
    if (title && body) return { title, body, image, lang: tr?.language?.internalLanguageCode ?? 'en', cues: ordered ? cues : undefined, mp4 }
  } catch {
    /* 아래 검색용 데이터로 */
  }
  // 검색 엔진용 데이터(JSON-LD)의 transcript: 문단 구분이 없어 몇 문장씩 묶는다
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const v = JSON.parse(s.textContent || '{}') as { name?: string; transcript?: string; inLanguage?: string }
      if (v.transcript) return { title: title || oneLine(v.name ?? ''), body: groupSentences(oneLine(v.transcript)), image, lang: v.inLanguage ?? 'en' }
    } catch {
      /* 다음 데이터 */
    }
  }
  return title ? { title, body: '', image, lang: '' } : null
}

/** 유튜브 영상 주소 → 영상 번호(아니면 null) */
export function parseYoutubeId(url: string): string | null {
  try {
    const u = new URL(url.trim())
    const h = u.hostname.toLowerCase().replace(/^(www|m)\./, '')
    const id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? (u.searchParams.get('v') ?? /^\/(?:embed|shorts|live|v)\/([\w-]+)/.exec(u.pathname)?.[1]) : ''
    return id && /^[\w-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

/** TED 강연 주소에 쓰는 모양: 「Brené Brown」 → brene_brown */
const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

/** 유튜브 영상 제목으로 ted.com의 같은 강연 주소 후보를 만든다(「제목 | 연사 | TED」 · 「연사: 제목」 · TED-Ed는 「제목 - 연사」) */
export function tedSlugsFromVideoTitle(title: string): string[] {
  const out: string[] = []
  const pair = (talk = '', who = '') => {
    if (slugify(talk) && slugify(who)) out.push(`${slugify(who)}_${slugify(talk)}`)
  }
  const bars = title.split(/\s*\|\s*/).filter((p) => p && !/^TED(x.*|-Ed|\s.*)?$/i.test(p))
  const dash = /^(.*\S)\s+[–—-]\s+(\S.*)$/.exec(bars[0] ?? '')
  const colon = /^([^:]+):\s+(.+)$/.exec(bars[0] ?? '')
  if (bars.length > 1) {
    pair(bars[0], bars[1])
    pair(bars[1], bars[0])
  } else {
    if (dash) pair(dash[1], dash[2])
    if (colon) pair(colon[2], colon[1])
  }
  if (bars[0]) out.push(`ted_ed_${slugify(bars[0])}`)
  return [...new Set(out)]
}

/** TED-Ed 수업 주소(제목-연사)와 제목으로 ted.com의 같은 영상 주소 후보를 만든다(수업 주소가 아니면 빈 목록) */
export function tedSlugsFromLesson(url: string, title: string): string[] {
  let lesson = ''
  try {
    const u = new URL(url)
    if (/(^|\.)ed\.ted\.com$/i.test(u.hostname)) lesson = slugify(/^\/lessons\/([^/]+)/.exec(u.pathname)?.[1] ?? '')
  } catch {
    /* 아래에서 빈 목록 */
  }
  if (!lesson) return []
  // 페이지 제목이 「제목 - 연사」로 오기도 해서 뒤의 연사는 떼고 본다(연사는 수업 주소에서 얻는다)
  const t = slugify(title.split(/\s+\|\s+/)[0].replace(/\s+[–—-]\s+[^–—]*$/, ''))
  const who = t && lesson.startsWith(t + '_') ? lesson.slice(t.length + 1) : ''
  return [...new Set([who && `${who}_${t}`, t && `ted_ed_${t}`, `ted_ed_${lesson}`].filter(Boolean))]
}

/** 대본 한 줄의 시작 시각(초)과 글. 영상과 문장을 잇는 데 쓴다 */
export type Cue = [number, string]

/** 「1:05」 · 「1:02:03」 → 초 */
function clockToSec(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim())
  if (!m) return null
  return m[3] !== undefined ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2])
}

/** 유튜브 화면에서 펼쳐진 대본(HTML) → 줄마다 시작 시각과 글. 시각을 못 읽은 줄이 많으면 빈 목록 */
export function youtubeCues(html: string): Cue[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: Cue[] = []
  for (const s of doc.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer, ytm-transcript-segment-renderer')) {
    const text = oneLine(oneLine((s.querySelector('[role=text], .segment-text, yt-formatted-string') ?? s).textContent ?? '').replace(/\[[^\]]{1,30}\]/g, ' ').replace(/(^|\s)>>+\s*/g, ' '))
    let t: number | null = null
    for (const el of s.querySelectorAll('*')) {
      if (el.children.length) continue
      t = clockToSec(el.textContent ?? '')
      if (t !== null) break
    }
    if (t !== null && text) out.push([t, text])
  }
  // 시각이 뒤죽박죽이면(화면 구조가 바뀐 경우) 쓰지 않는다
  for (let i = 1; i < out.length; i++) if (out[i][0] < out[i - 1][0]) return []
  return out.length >= 3 ? out : []
}

/** 유튜브 화면에서 「스크립트 표시」로 펼쳐진 글(HTML) → 시간 표시를 뺀 본문. 펼쳐져 있지 않으면 빈 글자 */
export function youtubeTranscript(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lines = [...doc.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer, ytm-transcript-segment-renderer')]
    .map((s) => oneLine((s.querySelector('[role=text], .segment-text, yt-formatted-string') ?? s).textContent ?? ''))
    .map((t) => oneLine(t.replace(/\[[^\]]{1,30}\]/g, ' ').replace(/(^|\s)>>+\s*/g, ' '))) // [Music] · 말하는 사람 바뀜 표시
    .filter(Boolean)
  const text = lines.join(' ')
  const words = text.split(/\s+/).filter(Boolean)
  const sentences = (text.match(/[.!?]["”’')]*(?:\s|$)/g) ?? []).length
  if (words.length < 40 || sentences / words.length >= 1 / 60) return groupSentences(text)
  // 자동 자막은 문장 부호가 없는 것이 많아서, 60단어쯤마다 문단을 나눈다
  const out: string[] = []
  for (let i = 0; i < words.length; i += 60) out.push(words.slice(i, i + 60).join(' '))
  return out.join('\n\n')
}

/** 글의 대부분이 영어(로마자)인지 */
export function mostlyLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? []
  return letters.length > 0 && letters.filter((c) => /[A-Za-z\u00C0-\u024F]/.test(c)).length / letters.length > 0.8
}

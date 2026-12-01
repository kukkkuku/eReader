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
    if (STAMP_LINE.test(l) || /^\s*(?:play|재생)\s*$/i.test(l)) {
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

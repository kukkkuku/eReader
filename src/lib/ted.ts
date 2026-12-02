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

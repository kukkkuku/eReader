// 같이 보는 영상 · 오디오 주소의 종류(임베드 창 / 영상 파일 / 오디오 파일)와, 기사 페이지에서 영상 · 오디오 파일 주소 찾기.

export type MediaKind = 'video' | 'audio' | 'embed'

export function mediaKind(url: string | undefined): MediaKind {
  if (!url) return 'embed'
  const path = url.split(/[?#]/)[0]
  if (/\.(mp4|m4v|webm|mov)$/i.test(path)) return 'video'
  if (/\.(mp3|m4a|aac|ogg|oga|wav)$/i.test(path)) return 'audio'
  return 'embed'
}

// 영상 파일 주소가 페이지에 있다고 믿을 만한 사이트(아무 사이트의 광고 영상을 붙이지 않도록 한정한다)
const MEDIA_HOSTS = [/(^|\.)voanews\.com$/i]

const FILE = (ext: string) => new RegExp(`https?:\\/\\/[^\\s)\\]"'<>]+\\.(?:${ext})(?:\\?[^\\s)\\]"'<>]*)?`, 'gi')

/** 글 추출 결과(마크다운)에서 영상(mp4 등) 파일 주소를, 없으면 오디오(mp3 등) 파일 주소를 찾는다. 화질은 휴대폰에 가벼운 360p를 먼저 고른다. */
export function pickMedia(raw: string, pageUrl: string): string | undefined {
  let host = ''
  try {
    host = new URL(pageUrl).hostname
  } catch {
    return undefined
  }
  // 페이지 HTML을 직접 읽은 경우(아이폰 앱): 본문에 붙어 있던 영상 · 오디오가 머리 줄에 적혀 있다
  const head = /^Media: (https:\/\/\S+)$/m.exec(raw.split('Markdown Content:')[0])?.[1]
  if (head) return head
  if (!MEDIA_HOSTS.some((re) => re.test(host))) return undefined
  const videos = [...new Set(raw.match(FILE('mp4|m4v|webm')) ?? [])]
  if (videos.length) {
    for (const q of ['360p', '480p', '240p', '720p', '1080p']) {
      const hit = videos.find((v) => v.includes(q))
      if (hit) return hit
    }
    return videos[0]
  }
  return [...new Set(raw.match(FILE('mp3|m4a')) ?? [])][0]
}

/** 임베드 창 주소를 앱에서 쓰는 모양으로(유튜브 · 비메오만. 광고 · 추적 창은 undefined) */
export function embedUrl(src: string | null | undefined, base: string): string | undefined {
  if (!src) return undefined
  let u: URL
  try {
    u = new URL(src.trim(), base)
  } catch {
    return undefined
  }
  const h = u.hostname.replace(/^www\./, '')
  if (h === 'youtube.com' || h === 'youtube-nocookie.com') {
    const id = /^\/embed\/([\w-]{11})$/.exec(u.pathname)?.[1]
    if (!id || id === 'videoseries') return undefined
    const start = /^\d+$/.exec(u.searchParams.get('start') ?? '')?.[0]
    return `https://www.youtube.com/embed/${id}${start ? `?start=${start}` : ''}`
  }
  if (h === 'player.vimeo.com') {
    const id = /^\/video\/(\d+)/.exec(u.pathname)?.[1]
    const key = u.searchParams.get('h')
    return id ? `https://player.vimeo.com/video/${id}${key ? `?h=${encodeURIComponent(key)}` : ''}` : undefined
  }
  return undefined
}

// 글을 읽어 주는 공식 오디오 파일이 페이지에 있는 곳: [사이트, 글 주소 모양, 오디오를 찾을 자리]
const AUDIO_SITES: [RegExp, RegExp, string][] = [
  [/(^|\.)bbc\.(co\.uk|com)$/i, /^\/learningenglish\//i, 'body'],
  [/(^|\.)npr\.org$/i, /^\/(sections\/[^/]+\/)?\d{4}\/\d{2}\/\d{2}\//i, '#primaryaudio, article'],
  [/(^|\.)greatergood\.berkeley\.edu$/i, /^\/podcasts\/item\//i, 'body'],
]

const ASIDE = /(^|[\s_-])(related|recommend\w*|sidebar|promo|newsletter|most-read|read-next)([\s_-]|$)/i

/** 본문 안쪽의 옆 칸 · 관련 글 자리인지. 본문을 통째로 감싼 틀(class="has-sidebar" 등)은 치지 않는다 */
function inAside(el: Element, root: Element): boolean {
  const all = (root.textContent ?? '').length
  for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
    if (!/^(NAV|ASIDE|FOOTER)$/.test(p.tagName) && !ASIDE.test(`${p.getAttribute('class') ?? ''} ${p.id}`)) continue
    if ((p.textContent ?? '').length < all * 0.4) return true
  }
  return false
}

/** 사이트가 검색 엔진용 데이터(JSON-LD의 VideoObject)에 공개로 적어 둔 영상 파일 주소. CNN이 이렇게 적는다 */
function declaredVideo(doc: Document): string | undefined {
  const find = (v: unknown, depth = 0): string | undefined => {
    if (!v || typeof v !== 'object' || depth > 6) return undefined
    if (!Array.isArray(v)) {
      const o = v as Record<string, unknown>
      const type = ([] as unknown[]).concat(o['@type'] ?? [])
      if (type.includes('VideoObject') && typeof o.contentUrl === 'string' && /^https:\/\//.test(o.contentUrl) && mediaKind(o.contentUrl) === 'video') return o.contentUrl
    }
    for (const x of Object.values(v)) {
      const hit = find(x, depth + 1)
      if (hit) return hit
    }
    return undefined
  }
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const hit = find(JSON.parse(s.textContent || 'null'))
      if (hit) return hit
    } catch {
      /* 다음 데이터 */
    }
  }
  return undefined
}

/** 페이지(HTML)의 본문에 붙어 있는 영상을, 없으면 그 글의 공식 오디오 파일을 찾는다. 본문 밖(옆 칸 · 관련 글 · 광고)의 영상은 쓰지 않는다. */
export function mediaFromDoc(doc: Document, root: Element, pageUrl: string): string | undefined {
  for (const el of root.querySelectorAll('iframe, lite-youtube')) {
    if (inAside(el, root)) continue
    const id = el.getAttribute('videoid')
    const hit = id
      ? embedUrl(`https://www.youtube.com/embed/${id}`, pageUrl)
      : (embedUrl(el.getAttribute('src'), pageUrl) ?? embedUrl(el.getAttribute('data-src') ?? el.getAttribute('data-lazy-src'), pageUrl))
    if (hit) return hit
  }
  let u: URL
  try {
    u = new URL(pageUrl)
  } catch {
    return undefined
  }
  const site = AUDIO_SITES.find(([h, p]) => h.test(u.hostname) && p.test(u.pathname))
  if (!site) return declaredVideo(doc)
  const spots = site[2].split(', ').flatMap((s) => [`${s} a[href*=".mp3"]`, `${s} audio[src*=".mp3"]`, `${s} source[src*=".mp3"]`])
  for (const a of doc.querySelectorAll(spots.join(', '))) {
    try {
      const f = new URL(a.getAttribute('href') ?? a.getAttribute('src') ?? '', pageUrl)
      if (/\.mp3$/i.test(f.pathname)) return f.href.replace(/^http:/, 'https:')
    } catch {
      /* 다음 링크 */
    }
  }
  return undefined
}

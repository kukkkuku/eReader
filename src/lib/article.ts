// 기사 주소 → 본문 가져오기.
// 브라우저는 다른 사이트의 글을 직접 가져올 수 없어서(CORS), 무료 글 추출 서비스 r.jina.ai를 거친다.
// → 이 서비스는 가져오려는 「주소」를 알게 된다(화면에 안내). 구독 기사 · 접근을 막는 사이트는 안 될 수 있고, 무료 요청 횟수 제한이 있다.

import { pickMedia } from './media'
import { htmlToMarkdown, isNative, nativeFetch } from './nativeBridge'
import { cleanTranscript, groupSentences, parseTedUrl, mostlyLatin, parseYoutubeId, tedFromHtml, tedSlugsFromLesson, tedSlugsFromVideoTitle, tedTranscriptFromMarkdown, youtubeCues, youtubeTranscript, type Cue } from './ted'

const READER = 'https://r.jina.ai/'
const TIMEOUT_MS = 30_000

/** 가져온 글의 문단 하나. off가 있으면 자동으로 뺀 문단(이유) */
export interface ArticlePart {
  t: string
  off?: string
}

export interface Article {
  title: string
  body: string
  /** 본문에서 찾은 대표 이미지 주소(없으면 undefined) */
  image?: string
  /** 페이지에서 찾은 영상 · 오디오 주소(유튜브 등은 임베드 주소) */
  video?: string
  /** 유튜브 영상은 찾았지만 대본이 없을 때의 영상 번호: 화면에서 대본을 가져오도록 안내한다(body는 빈 글자) */
  needScript?: string
  /** (유튜브 대본) 줄마다 시작 시각과 글: 읽는 문장과 영상을 잇는다 */
  cues?: Cue[]
  /** 모든 문단(자동으로 뺀 것 포함): 「문단별로 정리」에서 되살리거나 더 뺄 수 있다 */
  parts?: ArticlePart[]
  /** 글 추출 서비스가 실제로 돌려준 글의 앞부분(진단용) */
  raw?: string
}

export class ArticleError extends Error {
  /** 글 추출 서비스가 실제로 돌려준 글의 앞부분(무엇이 읽혔는지 확인하는 진단용) */
  raw?: string
}

/** 한 줄이 http(s) 주소 하나뿐인지 */
export function isUrl(s: string): boolean {
  const t = s.trim()
  if (!/^https?:\/\/\S+$/i.test(t)) return false
  try {
    const u = new URL(t)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

// 기사 본문이 아닌 흔한 군더더기(구독 안내 · 공유 버튼 등)
const NOISE = /^(sign up|subscribe|advertisement|skip to|share|cookie|follow us|read more|related|more from|support the|we.re|contact us|accept all|manage (my )?cookies)\b/i

// 쿠키 · 개인정보 안내 같은 사이트 공통 문구(기사 본문이 아니다)
const BOILER = /^(opens in a new window|opens an external website)|this image contains sensitive content|click to reveal|this website (utilizes|uses) (technologies|cookies)|to learn more, view the following link|(accept|reject) all cookies|manage (my )?(cookie|consent) (preferences|settings)|we use cookies|\d+-page (mini )?lesson|\bgraded readings?\b|^close previous next\b|\[x\]\s*(images|multimedia|embedded content|comments)|link has been copied|^copy link\b|^facebook\b.{0,40}\b(twitter|instagram|youtube|telegram|whatsapp)\b|^about learning english$|^a lesson build your own|^donate\b.{0,60}\bshop\b|^want a daily email|^this video can.t load|^your network might block youtube|^your browser is not supported|^this website may not work as expected/i

// 사이트 메뉴 · 하단 링크 모음에 흔히 나오는 말(한 문단에 둘 이상 섞여 있으면 기사 본문이 아니라 메뉴로 본다)
const NAV_WORDS = /\b(about us|contact us|terms of use|privacy (notice|policy)|accessibility|sign up for our newsletter|subscribe to|podcast\/rss|find us on|follow us|our policy|about comments|site map|careers|advertise with us|all rights reserved)\b/gi
const navCount = (p: string) => (p.match(NAV_WORDS) ?? []).length

/** 짧은 메뉴 줄(「About Learning English Beginning Level Intermediate Level … Video」)인지: 문장 부호 없이 대문자로 시작하는 낱말이 대부분인 8단어 이상 */
function looksLikeNavList(p0: string): boolean {
  const p = p0.replace(/\b(?:[A-Za-z]\.){2,}/g, 'X') // U.S. 같은 줄임말의 점은 문장 부호로 보지 않는다
  const w = p.split(/\s+/).filter(Boolean)
  if (w.length < 8 || /[.!?:;,]/.test(p)) return false
  return w.filter((x) => /^[A-Z0-9@("“]/.test(x)).length / w.length >= 0.6
}

/** 짧은 제목체 줄(「America's National Parks」 「Health & Lifestyle」): 7단어 이하, 문장 부호 없이 낱말마다 대문자로 시작(of · and 같은 작은 말은 예외) */
const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'with', '&', 'or', 'by', 'from'])
function looksLikeTitleLine(p: string): boolean {
  const q = p.replace(/\b(?:[A-Za-z]\.){2,}/g, 'X') // U.S. 같은 줄임말의 점은 문장 부호로 보지 않는다
  const w = q.split(/\s+/).filter(Boolean)
  if (w.length < 1 || w.length > 7 || /[.!?:;,]/.test(q)) return false
  return w.every((x) => SMALL_WORDS.has(x.toLowerCase()) || /^[A-Z0-9("“]/.test(x))
}

/** 문장 부호가 거의 없이 단어만 늘어선 글(메뉴 · 목록 페이지)인지 */
export function looksLikeMenuText(body: string): boolean {
  const words = body.split(/\s+/).filter(Boolean).length
  if (words < 20) return false
  const sentences = (body.match(/[.!?]["”’')]*(?:\s|$)/g) ?? []).length
  return sentences / words < 1 / 40 // 보통 기사는 18단어쯤에 한 문장
}

// 영상 플레이어 · 자막 설정 · 다운로드 화면의 글자(기사 본문이 아니다). 한 문단에 둘 이상 섞여 있거나 확실한 문구면 뺀다
const PLAYER_WORDS = /(text color|text background color|caption area|background color|\bopacity\b|edge style|drop shadow|font family|font size|embed code|share (this )?(video|embed))/gi
const PLAYER_SURE = new RegExp(
  [
    'close modal dialog', 'end of dialog window', 'beginning of dialog window', 'escape will cancel', 'code has been copied', '\\b(240|360|480|720|1080)p\\s*\\|',
    // 영상 플레이어(video.js 등)의 기본 문구
    'video player is loading', 'this is a modal window', 'modal (window )?can be closed by pressing', 'activating the close button', 'media could not be loaded', 'you aborted the media playback',
    'network error caused the media download', 'no compatible source was found', 'media is encrypted', 'captions settings dialog', 'restore all settings to the default',
    'proportional (sans-)?serif', 'monospace (sans-)?serif', 'semi-transparent', 'text edge style', 'opens (captions|subtitles) settings dialog', 'progress bar timing',
    'stream type live', 'seek to live', 'non-fullscreen', 'playback rate', 'descriptions off', 'captions off', 'subtitles off',
  ].join('|'),
  'i',
)
const isPlayerJunk = (p: string) => PLAYER_SURE.test(p) || (p.match(PLAYER_WORDS) ?? []).length >= 2

// 대표 이미지로 쓰기에 알맞지 않은 것(로고 · 아이콘 · 광고 · 추적 · 작은 그림)
const BAD_IMAGE = /(logo|icon|sprite|avatar|badge|banner|pixel|tracking|1x1|favicon|emoji|button|advert|\/ads?\/|\.svg|\.gif|byline|profile|headshot|author)/i

/** 마크다운 속 그림들 가운데 기사 대표 이미지로 쓸 만한 첫 번째 주소 */
export function pickImage(raw: string): string | undefined {
  const re = /!\[[^\]]*\]\((https?:\/\/[^)\s]+)(?:\s+"[^"]*")?\)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    const url = m[1]
    if (BAD_IMAGE.test(url)) continue
    // 주소에 가로 크기가 들어 있으면 너무 작은 것은 거른다(width=60, /w_80/, 140x140 등)
    const w = /[?&](?:w|width)=(\d+)/i.exec(url)?.[1] ?? /\/(?:w_|width_)(\d+)/i.exec(url)?.[1] ?? /\/(\d{2,4})x\d{2,4}\//.exec(url)?.[1]
    if (w && Number(w) < 200) continue
    return url
  }
  return undefined
}

/** 주소 → 보여 줄 출처 이름(BBC · The Guardian…). 모르는 사이트는 도메인 */
export function sourceNameOf(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const host = new URL(url).hostname.replace(/^(www|m|edition)\./, '')
    const known: [RegExp, string][] = [
      [/(^|\.)bbc\.(co\.uk|com)$/, 'BBC'],
      [/(^|\.)theguardian\.com$/, 'The Guardian'],
      [/(^|\.)cnn\.com$/, 'CNN'],
      [/(^|\.)time\.com$/, 'TIME'],
      [/(^|\.)breakingnewsenglish\.com$/, 'Breaking News English'],
      [/(^|\.)nytimes\.com$/, 'NYT'],
      [/(^|\.)reuters\.com$/, 'Reuters'],
      [/(^|\.)apnews\.com$/, 'AP'],
      [/(^|\.)washingtonpost\.com$/, 'Washington Post'],
      [/(^|\.)voanews\.com$/, 'VOA'],
      [/(^|\.)ted\.com$/, 'TED'],
      [/(^|\.)youtu(be\.com|\.be)$/, '유튜브'],
    ]
    for (const [re, name] of known) if (re.test(host)) return name
    return host
  } catch {
    return undefined
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** 글 추출 서비스가 돌려준 마크다운에서 기사 글만 남긴다(메뉴 · 그림 · 링크 목록 같은 짧은 조각은 버림) */
export function cleanArticle(raw: string): Article {
  let text = raw.replace(/\r\n?/g, '\n')
  // 「기사 제목 | 분류 | 사이트 이름」 → 기사 제목만
  const title = (/^Title:[ \t]*(.+)$/m.exec(text)?.[1] ?? '').split(/\s+[|–—]\s+/)[0].trim()
  const mc = text.indexOf('Markdown Content:')
  if (mc >= 0) text = text.slice(mc + 'Markdown Content:'.length)

  text = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 그림
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 링크 → 글자만
    .replace(/<[^>]+>/g, '') // html 조각
    .replace(/\*\*(.+?)\*\*/g, '$1') // 굵게
    .replace(/(^|\s)\*(?=\S)(.+?)(?<=\S)\*(?=\s|[.,;:!?]|$)/g, '$1$2') // 기울임
    .replace(/^[ \t]*([-*_][ \t]*){3,}$/gm, '') // 가로줄
    .replace(/^[ \t]*>[ \t]?/gm, '') // 인용 표시
    .replace(/^[ \t]*[*+-][ \t]+/gm, '') // 글머리표

  const seen = new Set<string>()
  const paras: string[] = []
  const parts: ArticlePart[] = [] // 가져온 모든 문단(자동으로 뺀 것은 이유와 함께) — 「문단별로 정리」에서 되살릴 수 있다

  // 1) 덩어리마다 뺄 이유가 있는지 · 문장처럼 보이는지 따져 둔다
  const items: { p: string; why: string; sentence: boolean; words: number }[] = []
  for (const block of text.split(/\n\s*\n/)) {
    // 제목 표시(###)가 한 덩어리에 둘 이상이면 「다음 글 · 관련 글」 목록이라 본문이 아니다
    const heads = (block.match(/(^|\s)#{1,6}[ \t]+\S/g) ?? []).length
    const p = block.replace(/(^|\s)#{1,6}[ \t]+/g, '$1').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim()
    if (!p) continue
    // 「제목 + 날짜 + 제목」만 있는 줄(VOA 같은 사이트가 본문 맨 위에 한 번 더 붙이는 제목줄)
    const titleEcho = title.length >= 8 && p.toLowerCase().startsWith(title.toLowerCase()) && p.length < title.length * 2 + 40
    const why =
      titleEcho
        ? '제목 반복'
        : heads >= 2
        ? '관련 글 목록'
        : NOISE.test(p)
          ? '안내 문구'
          : BOILER.test(p)
            ? '사이트 공통 문구'
            : navCount(p) >= 2
              ? '메뉴 링크 모음'
              : isPlayerJunk(p)
                ? '영상 플레이어 문구'
                : looksLikeMenuText(p) || looksLikeNavList(p)
                  ? '메뉴 · 목록 글' // 문장 부호 없이 단어만 늘어선 문단
                  : ''
    // 문장처럼 보이는 것만: 길거나, 짧아도 문장부호로 끝나는 것
    const sentence = p.length >= 60 || (p.length >= 20 && /[.!?”"’')]$/.test(p))
    items.push({ p, why, sentence, words: p.split(/\s+/).length })
  }
  // 1-2) 제목체 짧은 줄이 3줄 이상 이어지면 사이트 메뉴(분류 목록)이지 본문이 아니다
  for (let i = 0; i < items.length; ) {
    if (items[i].why || !looksLikeTitleLine(items[i].p)) { i++; continue }
    let j = i
    while (j < items.length && !items[j].why && looksLikeTitleLine(items[j].p)) j++
    if (j - i >= 3) for (let k = i; k < j; k++) items[k].why = '메뉴 · 목록 글'
    i = j
  }
  // 2) 짧은 줄이 많은 페이지(자막 · 대본처럼 한 줄씩 끊긴 글)인가: 3단어 이상인 짧은 줄이 8개 이상이고 본문 후보의 40% 이상이면 대본으로 본다
  const shortText = items.filter((x) => !x.why && !x.sentence && x.words >= 3 && /[a-z]/.test(x.p)).length
  const candidates = items.filter((x) => !x.why).length
  const script = shortText >= 8 && shortText / Math.max(1, candidates) >= 0.4

  // 3) 차례로 문단을 만든다. 대본이면 이어지는 글 줄을 한 덩어리로 모아 몇 문장씩 문단으로 나눈다
  let run: string[] = []
  const flushRun = () => {
    if (!run.length) return
    for (const t of groupSentences(run.join(' ')).split('\n\n')) {
      const key = norm(t)
      if (key && !seen.has(key)) {
        seen.add(key)
        parts.push({ t })
        paras.push(t)
      }
    }
    run = []
  }
  for (const it of items) {
    if (it.why) {
      flushRun()
      parts.push({ t: it.p, off: it.why })
      continue
    }
    if (script && (it.sentence || (it.words >= 3 && /[a-z]/.test(it.p)))) {
      run.push(it.p)
      continue
    }
    flushRun()
    if (!it.sentence) {
      parts.push({ t: it.p, off: '너무 짧은 줄' })
      continue
    }
    const key = norm(it.p)
    if (!key || seen.has(key) || key === norm(title)) continue
    seen.add(key)
    parts.push({ t: it.p })
    paras.push(it.p)
  }
  flushRun()
  return { title, body: paras.join('\n\n'), parts }
}

/** 글 추출 서비스(r.jina.ai)로 주소의 본문(마크다운)을 받는다. 오류는 쉬운 말의 ArticleError로 */
async function readerText(url: string, signal?: AbortSignal, selector?: string, html?: boolean): Promise<string> {
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, TIMEOUT_MS)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  // 아이폰 앱: 글 추출 서비스를 거치지 않고 앱의 숨은 브라우저로 직접 열어 받는다
  if (isNative()) {
    try {
      const r = await nativeFetch(url.trim(), 'render', ac.signal, TIMEOUT_MS / 1000)
      if (r.status === -1) throw new ArticleError('30초 안에 열리지 않았어요. 잠시 뒤에 다시 해 보세요.')
      if (r.status === 0) throw new ArticleError('사이트에 연결하지 못했어요. 인터넷 연결을 확인하거나, 본문을 복사해서 붙여넣어 주세요.')
      if (r.status >= 400) throw new ArticleError(`기사를 가져오지 못했어요(${r.status}). 구독 기사이거나 이 사이트가 접근을 막았을 수 있어요. 본문을 복사해서 붙여넣어 주세요.`)
      return html ? r.body : htmlToMarkdown(r.body, url.trim(), selector)
    } catch (e) {
      if (timedOut) throw new ArticleError('30초 안에 응답이 없었어요. 잠시 뒤에 다시 해 보세요.')
      throw e
    } finally {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }
  let res: Response
  try {
    const headers: Record<string, string> = {}
    if (selector) headers['X-Target-Selector'] = selector
    if (html) headers['X-Return-Format'] = 'html'
    res = await fetch(READER + url.trim(), { signal: ac.signal, headers: Object.keys(headers).length ? headers : undefined })
  } catch (e) {
    if (timedOut) throw new ArticleError('30초 안에 응답이 없었어요. 잠시 뒤에 다시 해 보세요.')
    if ((e as Error).name === 'AbortError') throw e
    throw new ArticleError('글 추출 서비스에 연결하지 못했어요. 인터넷 연결을 확인하거나, 본문을 복사해서 붙여넣어 주세요.')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  if (res.status === 429) throw new ArticleError('무료 요청 한도를 넘었어요. 잠시 뒤에 다시 해 보거나 본문을 복사해서 붙여넣어 주세요.')
  const raw = await res.text()
  // 서비스가 대상 사이트의 거절(403 등)을 본문 안에 경고로 알려 주는 경우
  const warn = /Target URL returned error (\d{3})/i.exec(raw)
  if (warn || !res.ok) {
    const code = warn?.[1] ?? String(res.status)
    throw new ArticleError(`기사를 가져오지 못했어요(${code}). 구독 기사이거나 이 사이트가 접근을 막았을 수 있어요. 본문을 복사해서 붙여넣어 주세요.`)
  }
  return raw
}

/** (실험) 사이트 화면 그대로 보기용: 글 추출 서비스에 HTML 원문을 달라고 한다 */
export async function fetchSiteHtml(url: string, signal?: AbortSignal): Promise<string> {
  return readerText(url, signal, undefined, true)
}

/** 글 추출 서비스에 「이 자리만」 달라고 할 때 쓰는 CSS 선택자: 구조를 아는 사이트는 그 자리, 나머지는 article · main */
function selectorFor(url: string): string {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {
    /* 아래 기본값 */
  }
  if (/(^|\.)voanews\.com$/i.test(host)) return '.wsw, #article-content, .content-floated-wrap'
  return 'article, main, [role=main]'
}

const withRaw = (e: ArticleError, raw?: string) => {
  e.raw = raw
  return e
}

const PASTE_HINT = ' 대본을 따로 구했다면 아래 본문 칸에 붙여넣으세요(시간 표시는 자동으로 지워요).'
const TED_NONE = '이 강연은 TED 페이지에 영어 대본이 없어요.' + PASTE_HINT
const TED_FAIL = 'TED 페이지는 열렸는데 대본을 읽지 못했어요. 잠시 뒤에 다시 해 보세요.' + PASTE_HINT
const tedCache = new Map<string, Article>() // 이번에 연 앱에서 이미 가져온 강연(확인하며 받은 글을 눌렀을 때 다시 받지 않게)

/** 페이지 속 데이터까지 들어 있는 HTML 원문. 앱에서는 그리지 않고 바로 받아 빠르다. */
async function pageSource(url: string, signal?: AbortSignal): Promise<string> {
  if (!isNative()) return readerText(url, signal, undefined, true)
  const r = await nativeFetch(url, 'raw', signal, TIMEOUT_MS / 1000)
  if (r.status === -1) throw new ArticleError('30초 안에 응답이 없었어요. 잠시 뒤에 다시 해 보세요.')
  if (r.status === 0) throw new ArticleError('사이트에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.')
  if (r.status === 429) throw new ArticleError('요청 한도를 넘었어요. 잠시 뒤에 다시 해 보세요.')
  if (r.status >= 400) throw new ArticleError(`페이지를 가져오지 못했어요(${r.status}).`)
  return r.body
}

/** 강연 주소(slug)의 대본. 'none' = 강연은 있는데 영어 대본이 없음, null = 그런 강연 페이지가 아니거나 데이터를 못 읽음 */
async function tedTalk(slug: string, signal?: AbortSignal): Promise<Article | 'none' | null> {
  const hit = tedCache.get(slug)
  if (hit) return hit
  const base = `https://www.ted.com/talks/${slug}/transcript`
  let page = tedFromHtml(await pageSource(base, signal))
  if (page?.body && !page.lang.startsWith('en')) page = tedFromHtml(await pageSource(base + '?language=en', signal)) ?? page
  if (!page) return null
  if (!page.body || !page.lang.startsWith('en')) return 'none'
  // 영상 파일이 있으면 그것을 같이 본다(대본 시각과 맞아서 문장 잇기 · 섀도잉이 된다). 시각은 그 파일에서만 쓴다
  const art: Article = { title: page.title, body: page.body, image: page.image, video: page.mp4, cues: page.mp4 ? page.cues : undefined }
  tedCache.set(slug, art)
  return art
}

/** 후보 주소를 차례로 열어 대본이 있는 첫 강연을 돌려준다. 없는 주소(404)는 넘어간다 */
async function firstTedTalk(slugs: string[], signal?: AbortSignal): Promise<Article | null> {
  for (const s of slugs) {
    try {
      const t = await tedTalk(s, signal)
      if (t && t !== 'none') return t
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
    }
  }
  return null
}

/** TED 영상 주소면 페이지 속 데이터에서 대본을 가져온다. 못 읽으면 예전 방식(화면의 글 · 시간 표시)으로 한 번 더 */
async function fetchTedArticle(ted: NonNullable<ReturnType<typeof parseTedUrl>>, signal: AbortSignal | undefined): Promise<Article> {
  let last: unknown
  try {
    const t = await tedTalk(ted.slug, signal)
    if (t === 'none') throw new ArticleError(TED_NONE)
    if (t) return t
  } catch (e) {
    if ((e as Error).name === 'AbortError' || (e as Error).message === TED_NONE) throw e
    last = e
  }
  for (const u of [ted.transcript, ted.page]) {
    try {
      const raw = await readerText(u, signal)
      // 1) 시간 표시를 문단 경계로 쓰는 스크립트 전용 정리(줄이 토막 나 있어도 이어 붙인다)
      const tr = tedTranscriptFromMarkdown(raw)
      if (tr.body.length >= 200 && tr.body.split('\n\n').length >= 2) {
        const a: Article = { title: tr.title || cleanArticle(raw).title, body: tr.body, image: pickImage(raw) }
        tedCache.set(ted.slug, a)
        return a
      }
      // 2) 시간 표시를 못 찾았을 때: 일반 기사 정리
      const art = cleanArticle(raw)
      art.body = cleanTranscript(art.body)
      art.image = pickImage(raw)
      // 메뉴 · 「다음 강연」 목록만 읽혀 온 것은 대본으로 치지 않는다
      if (art.body.length >= 1500 && !looksLikeMenuText(art.body)) {
        tedCache.set(ted.slug, art)
        return art
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      last = e
    }
  }
  throw last instanceof ArticleError ? last : new ArticleError(TED_FAIL)
}

/** 목록의 TED 강연에 대본이 있는지 확인. 없다고 확실할 때만 false(읽지 못한 것은 목록에 남겨 눌러 볼 수 있게 한다). 연결 오류 · 한도는 그대로 던진다. */
export async function tedHasTranscript(url: string, signal?: AbortSignal): Promise<boolean> {
  const ted = parseTedUrl(url)
  if (!ted) return true
  return (await tedTalk(ted.slug, signal)) !== 'none'
}

const youtubeEmbed = (id: string) => `https://www.youtube.com/embed/${id}`

/** 유튜브 영상의 제목 · 올린 곳 · 대표 그림(유튜브가 공개로 알려 주는 정보) */
async function youtubeInfo(id: string, signal?: AbortSignal): Promise<{ title: string; author: string; image: string }> {
  const api = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`
  let info: { title?: string; author_name?: string; thumbnail_url?: string } = {}
  try {
    if (isNative()) info = JSON.parse(await pageSource(api, signal))
    else {
      const r = await fetch(api, { signal })
      if (r.ok) info = await r.json()
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  return { title: (info.title ?? '').trim(), author: info.author_name ?? '', image: info.thumbnail_url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }
}

/**
 * 유튜브 주소. TED 강연은 ted.com의 같은 강연 대본을 바로 쓴다(문장이 더 깔끔하다).
 * 그 밖의 영상은 유튜브가 자막을 따로 내주지 않으므로, 영상만 담아 두고(needScript) 화면에서 펼친 대본을 가져오게 한다.
 */
async function fetchYoutubeArticle(id: string, signal?: AbortSignal): Promise<Article> {
  const info = await youtubeInfo(id, signal)
  if (!info.title) throw new ArticleError('유튜브 영상 정보를 가져오지 못했어요. 비공개이거나 없어진 영상일 수 있어요. 인터넷 연결과 주소를 확인해 주세요.')
  if (/^TED/i.test(info.author) || /\bTEDx?\b/.test(info.title)) {
    const talk = await firstTedTalk(tedSlugsFromVideoTitle(info.title), signal)
    // 유튜브판은 앞에 인트로가 붙어 ted.com 대본 시각과 어긋나므로 그 시각은 버린다(앱 안 브라우저로 가져오면 유튜브 대본 시각을 붙인다)
    if (talk) return { ...talk, video: youtubeEmbed(id), cues: undefined }
  }
  return { title: info.title, body: '', image: info.image, video: youtubeEmbed(id), needScript: id }
}

/** 앱 안 브라우저에서 열어 둔 유튜브 화면(HTML)의 펼쳐진 대본으로 글을 만든다 */
async function youtubeFromHtml(html: string, id: string): Promise<Article> {
  const body = youtubeTranscript(html)
  const info = await youtubeInfo(id)
  const video = youtubeEmbed(id)
  const fallback = oneTitle(html)
  const title = info.title || fallback
  if (!body) throw new ArticleError('이 영상에서 대본을 찾지 못했어요. 자막이 없는 영상이거나 대본이 아직 펼쳐지지 않았을 수 있어요. 유튜브 화면의 설명 아래에서 「스크립트 표시」(Show transcript)를 직접 누른 뒤 다시 가져와 주세요.')
  if (!mostlyLatin(body)) throw new ArticleError('가져온 대본이 영어가 아니에요. 이 영상에 영어 자막이 없거나, 유튜브 대본 창의 언어가 다른 말로 되어 있어요. 영어로 바꾼 뒤 다시 가져와 주세요.')
  const cues = youtubeCues(html)
  return { title, body, image: info.image, video, cues: cues.length ? cues : undefined }
}

const oneTitle = (html: string) => (/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s*-\s*YouTube\s*$/i, '').trim()

/** TED-Ed 수업(ed.ted.com/lessons/…) 페이지의 유튜브 영상을 앱 안 임베드 주소로. 페이지에 「Watch on YouTube」 링크가 있고, 없으면 대표 그림(maxresdefault)의 영상 번호를 쓴다. */
function tedEdVideo(raw: string, pageUrl: string): string | undefined {
  try {
    const u = new URL(pageUrl)
    if (!/(^|\.)ed\.ted\.com$/i.test(u.hostname) || !/^\/lessons\/[^/]+/.test(u.pathname)) return undefined
  } catch {
    return undefined
  }
  const id = /\[Watch on YouTube\]\(https?:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{11})/i.exec(raw)?.[1] ?? /i\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/maxresdefault/i.exec(raw)?.[1]
  return id ? `https://www.youtube.com/embed/${id}` : undefined
}

const CNN10_URL = 'https://www.cnn10.com/'
const isCnn10 = (u: string) => {
  try {
    const x = new URL(u)
    return /(^|\.)cnn10\.com$/i.test(x.hostname) || (/(^|\.)cnn\.com$/i.test(x.hostname) && /^\/(studentnews|cnn10)(\/|$)/.test(x.pathname))
  } catch {
    return false
  }
}

/** (아이폰 앱) CNN 10 첫 화면에서 가장 최근 방송의 주소(/cnn10/video/ten-월일년digvid)를 찾는다 */
async function cnn10Latest(signal?: AbortSignal): Promise<string | undefined> {
  const home = await pageSource(CNN10_URL, signal)
  // 주소 끝이 월일년(ten-120926digvid): 년월일로 바꿔 가장 늦은 것
  const key = (p: string) => /ten-(\d{4})(\d{2})/.exec(p)!.slice(1).reverse().join('')
  return [...new Set(home.match(CNN10_EPISODE) ?? [])].sort((a, b) => key(b).localeCompare(key(a)))[0]
}
const CNN10_EPISODE = /\/cnn10\/video\/ten-\d{6}digvid/g

/** (아이폰 앱) 가장 최근 방송의 영상 파일 주소. 못 찾으면 대본만 쓴다 */
async function cnn10Video(signal?: AbortSignal): Promise<string | undefined> {
  if (!isNative()) return undefined
  try {
    const last = await cnn10Latest(signal)
    if (!last) return undefined
    const page = await pageSource('https://www.cnn10.com' + last, signal)
    return /https:\/\/[\w.-]+\.warnermediacdn\.com\/[^\s"'\\<>]+\.mp4/i.exec(page)?.[0]
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return undefined
  }
}

/** 이 주소가 CNN 10 첫 화면이거나 가장 최근 방송 화면인지(대본은 최근 방송 것만 있다) */
async function isCnn10Today(url: string): Promise<boolean> {
  if (!isCnn10(url)) return false
  const path = new URL(url).pathname
  if (/^\/(cnn10\/?)?$/.test(path)) return true
  const ep = path.match(CNN10_EPISODE)?.[0]
  return !!ep && (await cnn10Latest().catch(() => undefined)) === ep
}

export async function fetchArticle(url: string, signal?: AbortSignal): Promise<Article> {
  // CNN 10 방송 주소는 모두 같은 「오늘 대본」으로 가므로 한 주소로 모아 받고, 가져온 날을 제목에 붙인다
  if (isCnn10(url)) {
    const [art, video] = await Promise.all([fetchArticleBase(CNN10_URL, signal), cnn10Video(signal)])
    const d = new Date()
    return { ...art, video: video ?? art.video, title: `CNN 10 대본 (${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} 가져옴)` }
  }
  return fetchArticleBase(url, signal)
}

async function fetchArticleBase(url: string, signal?: AbortSignal): Promise<Article> {
  if (!isUrl(url)) throw new ArticleError('http:// 또는 https:// 로 시작하는 기사 주소를 입력해 주세요.')
  // TED 영상 주소면 스크립트 페이지에서 가져온다(영상 페이지에는 스크립트가 없을 수 있다). 시간 표시는 지운다.
  const ted = parseTedUrl(url)
  if (ted) return fetchTedArticle(ted, signal)
  const yt = parseYoutubeId(url)
  if (yt) return fetchYoutubeArticle(yt, signal)
  const raw1 = await readerText(url, signal)
  // TED-Ed 수업: 페이지에는 짧은 설명만 있으니 ted.com에 같은 영상의 대본이 있으면 그것을 쓴다
  const lesson = tedSlugsFromLesson(url, cleanArticle(raw1).title)
  if (lesson.length) {
    const talk = await firstTedTalk(lesson, signal)
    if (talk) return { ...talk, image: pickImage(raw1) ?? talk.image, video: tedEdVideo(raw1, url) }
  }
  return buildArticle(url, raw1, () => readerText(url, signal, selectorFor(url)))
}

/** 받은 마크다운(raw1)에서 기사를 만든다. 읽힌 것이 약하면 retry()로 「본문 자리만」 받은 마크다운을 한 번 더 받아 본다. */
async function buildArticle(url: string, raw1: string, retry: () => Promise<string>): Promise<Article> {
  let raw = raw1
  let art = cleanArticle(raw1)
  const weak = (a: Article) => a.body.length < 200 || looksLikeMenuText(a.body)
  // 읽힌 것이 약하면(메뉴뿐 · 너무 짧음) 페이지의 「본문 자리」만 콕 집어서 한 번 더 가져와 본다(사이트 구조를 아는 곳은 그 자리, 아니면 article · main)
  if (weak(art)) {
    try {
      const raw2 = await retry()
      const a2 = cleanArticle(raw2)
      if (!weak(a2) || a2.body.length > art.body.length) {
        raw = raw2
        art = a2
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e // 두 번째 시도가 안 돼도 첫 결과로 계속한다
    }
  }
  art.image = pickImage(raw1) ?? pickImage(raw)
  art.video = pickMedia(raw1, url) ?? pickMedia(raw, url) ?? tedEdVideo(raw1, url)
  art.raw = raw1.slice(0, 3000)
  if (art.body.length >= 200 && looksLikeMenuText(art.body)) {
    throw withRaw(new ArticleError('기사 본문이 아니라 사이트 메뉴 글만 읽혀 왔어요. 글 목록에서 기사(글 한 편)를 골랐는지 확인하거나, 기사 본문을 복사해서 붙여넣어 주세요.'), art.raw)
  }
  if (art.body.length < 200 && art.video) {
    throw withRaw(new ArticleError('영상은 있는데 이 페이지에서 읽을 글(대본)은 가져오지 못했어요(메뉴 글만 읽혀서 뺐어요). 영상 아래에 대본이 있다면 복사해서 「붙여넣기」에 넣어 주세요.'), art.raw)
  }
  if (art.body.length < 200) {
    throw withRaw(new ArticleError('본문을 거의 가져오지 못했어요. 구독 기사이거나 기사 페이지가 아닌 주소일 수 있어요. 본문을 복사해서 붙여넣어 주세요.'), art.raw)
  }
  return art
}

/** (아이폰 앱) 앱 안 브라우저에서 사용자가 연 페이지의 HTML로 기사를 만든다 */
export async function articleFromHtml(html: string, url: string): Promise<Article> {
  const yt = parseYoutubeId(url)
  if (yt) {
    // TED 강연은 ted.com 대본이 더 깔끔하니 먼저 찾아 보고, 아니면 화면에 펼쳐진 대본을 쓴다
    const a = await fetchYoutubeArticle(yt).catch(() => null)
    if (a?.body) {
      // 본문은 ted.com 대본을 쓰되, 시각은 지금 연 유튜브 영상의 대본 것이 정확하다(없으면 ted.com 시각)
      const yc = youtubeCues(html)
      return yc.length ? { ...a, cues: yc } : a
    }
    return youtubeFromHtml(html, yt)
  }
  // CNN 10 첫 화면 · 최근 방송 화면: 대본은 첫 화면에만 있으니 거기서 받아 영상과 합친다(지난 방송은 연 화면의 영상과 소개 글)
  if (await isCnn10Today(url)) return fetchArticle(url)
  // TED · TED-Ed는 열어 둔 화면에 대본이 없으므로 주소로 대본을 찾는다
  if (parseTedUrl(url) || tedSlugsFromLesson(url, '').length) return fetchArticleBase(url)
  return buildArticle(url, htmlToMarkdown(html, url), async () => htmlToMarkdown(html, url, selectorFor(url)))
}

export interface ArticleLink {
  title: string
  url: string
  /** 주소에 날짜(/2026/11/28/)가 있으면 그 날짜(YYYY-MM-DD) */
  date?: string
  /** section이면 기사 한 편이 아니라 분류(단계 · 프로그램) 화면: 누르면 그 화면의 기사 목록으로 들어간다 */
  kind?: 'article' | 'section'
  /** 목록 화면에서 이 글 옆에 있던 그림(썸네일) 주소 */
  image?: string
  /** 길이 같은 짧은 덧붙임(TED의 「12:04」 등) */
  meta?: string
}

/** 썸네일로 쓸 만한 그림 주소인지(로고 · 아이콘 · 추적 픽셀 · 데이터 주소는 뺀다) */
function thumbOk(src: string): boolean {
  if (!/^https?:\/\//i.test(src)) return false
  if (/\.(svg|gif)(\?|$)/i.test(src) && !/thumb|poster|cover/i.test(src)) return false
  return !/(logo|icon|sprite|avatar|favicon|pixel|tracking|blank|spacer|badge|placeholder|\/ads?\/|doubleclick|1x1)/i.test(src)
}

const NOT_ARTICLE = /\/(category|categories|section|sections|tag|tags|topic|topics|author|authors|page\/\d+|search|about|contact|subscribe|newsletter|privacy|terms|login|signin|sign-in|account|cart|shop|store|events?|jobs|advertis\w*|careers?|members?|membership|donate|podcasts?|videos?|feed|rss|wp-content|wp-json)(\/|$|\?)/i

/** 기사 주소가 일정한 모양인 사이트: VOA는 글이 /a/ 아래에 있고 /z/ · /p/ 는 단계 · 프로그램 목록(분류) 화면이다 */
const ARTICLE_ONLY: [RegExp, RegExp][] = [[/(^|\.)voanews\.com$/i, /^\/a\//]]
/** 분류(목록) 화면의 주소 모양: 목록 창에서 눌러 들어갈 수 있게 따로 보여 준다 */
const SECTION_ONLY: [RegExp, RegExp][] = [[/(^|\.)voanews\.com$/i, /^\/(z\/\d+|p\/\d+\.html)\/?$/]]

/** 사이트 첫 화면(또는 분야 화면)에서 기사로 보이는 링크 목록을 뽑는다. 사이트마다 모양이 달라 어림짐작이라 못 찾는 사이트도 있다. */
export async function fetchArticleLinks(pageUrl: string, signal?: AbortSignal): Promise<ArticleLink[]> {
  return (await fetchArticleList(pageUrl, signal)).links
}

/** 목록 화면의 제목(Title: 첫 부분)과 기사 링크들 */
export async function fetchArticleList(pageUrl: string, signal?: AbortSignal): Promise<{ title: string; links: ArticleLink[] }> {
  // CNN 10: 에피소드 주소는 모두 cnn10.com 첫 화면으로 넘어가고, 거기에는 「오늘 방송 대본」 한 편만 있다(지난 방송 대본은 공개하지 않는다)
  if (isCnn10(pageUrl)) return { title: 'CNN 10', links: [{ title: '오늘의 CNN 10 대본 (CNN이 올려 둔 가장 최근 방송)', url: CNN10_URL, kind: 'article' }] }
  const raw = await readerText(pageUrl, signal)
  const title = (/^Title:[ \t]*(.+)$/m.exec(raw)?.[1] ?? '').split(/\s+[|–—]\s+/)[0].trim()
  return { title, links: extractLinks(raw, pageUrl) }
}

function extractLinks(raw: string, pageUrl: string): ArticleLink[] {
  let base: URL
  try {
    base = new URL(pageUrl)
  } catch {
    return []
  }
  const host = (h: string) => h.replace(/^www\./, '')
  const isTed = /^(www\.)?ted\.com$/i.test(base.hostname) // ed.ted.com(TED-Ed)은 주소 모양이 달라 일반 사이트로 본다
  // 그림 링크 [![Image 3: 제목](그림)](주소) 는 그림 설명(제목)을 링크 글자로 쓴다. 그림 주소는 번호표(\u0001N\u0002)로 기억해 두고, 그 링크의 썸네일로 쓴다.
  const imgs: string[] = []
  const flat = raw.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, alt: string, src: string) => {
    let abs = ''
    try {
      abs = new URL(src, pageUrl).href
    } catch {
      /* 못 읽는 그림 주소는 쓰지 않는다 */
    }
    const text = alt.replace(/^Image\s*\d+(?::\s*|\s*$)/i, '')
    if (!abs || !thumbOk(abs)) return text
    imgs.push(abs)
    return `\u0001${imgs.length - 1}\u0002${text}`
  })
  const re = /\[([^\[\]]{3,260})\]\((https?:\/\/[^)\s]+)(?:\s+"[^"]*")?\)/g
  const byUrl = new Map<string, ArticleLink>()
  const sections = new Map<string, ArticleLink>()
  const durations = new Map<string, string>()
  let m: RegExpExecArray | null
  while ((m = re.exec(flat))) {
    let u: URL
    try {
      u = new URL(m[2])
    } catch {
      continue
    }
    if (host(u.hostname) !== host(base.hostname)) continue
    const lt = m[1].replace(/\u0001\d+\u0002/g, '')
    // 이 링크의 썸네일: 링크 글자 안의 그림, 아니면 바로 앞에 놓인 그림(사이에 다른 링크가 없을 때)
    let imgNo = /\u0001(\d+)\u0002/.exec(m[1])?.[1]
    if (imgNo === undefined) {
      const tail = /\u0001(\d+)\u0002([^\u0001]{0,200})$/.exec(flat.slice(Math.max(0, m.index - 260), m.index))
      if (tail && !tail[2].includes('](')) imgNo = tail[1]
    }
    const image = imgNo !== undefined ? imgs[Number(imgNo)] : undefined
    u.hash = ''
    const path = u.pathname.replace(/\/+$/, '')
    if (!path || path === base.pathname.replace(/\/+$/, '')) continue
    // 분류(단계 · 프로그램) 화면: 짧은 이름이라도 따로 모은다
    const sec = SECTION_ONLY.find(([h]) => h.test(u.hostname))
    if (sec && sec[1].test(u.pathname)) {
      const name = lt.replace(/\s+/g, ' ').replace(/^#+\s*/, '').trim()
      if (name.length >= 3 && name.length <= 40 && !/^(about|contact|terms|privacy|accessibility|sign|subscribe|image\s*\d+$)/i.test(name) && !sections.has(u.origin + path)) sections.set(u.origin + path, { title: name, url: u.origin + u.pathname, kind: 'section' })
      continue
    }
    if (NOT_ARTICLE.test(u.pathname + '/')) continue
    // 사이트마다 기사 주소의 모양이 정해져 있으면 그것만 쓴다(분류 · 단계 화면 같은 목록 주소는 뺀다)
    const only = ARTICLE_ONLY.find(([h]) => h.test(u.hostname))
    if (only && !only[1].test(u.pathname)) continue
    // TED는 영상(/talks/<이름>) 링크만 쓴다(연사 · 주제 · 다음 쪽 같은 링크는 뺀다)
    if (isTed && (!/^\/talks\/[A-Za-z0-9_-]+$/.test(path) || /^\/talks\/(lang|latest|trending|popular|filters?)$/.test(path))) continue
    const segs = path.split('/').filter(Boolean)
    const slug = segs[segs.length - 1] ?? ''
    // 기사 주소 모양: 경로가 두 칸 이상이거나, 하이픈으로 이어진 긴 제목 주소
    if (!(segs.length >= 2 || (slug.length >= 15 && (slug.match(/-/g) ?? []).length >= 2))) continue
    let title = lt.replace(/\s+/g, ' ').replace(/^#+\s*/, '').replace(/^Video\s+(?:CNN\s?10\s+)?/i, '').trim()
    let meta: string | undefined
    {
      // 「12:04 연사 제목」 · 「제목 10:35」의 길이 표시는 제목에서 떼어 따로 둔다
      const dur = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*/.exec(title)
      const durEnd = /\s+((?:\d{1,2}:)?\d{1,2}:\d{2})$/.exec(title) // 그림 안 글이 「제목 13:36」으로 끝나는 모양
      if (dur) {
        meta = dur[1]
        title = title.slice(dur[0].length)
      } else if (durEnd) {
        meta = durEnd[1]
        title = title.slice(0, durEnd.index)
      }
    }
    // 링크 글자가 「12:04」 뿐인 링크(그림 옆의 길이 표시)는 글이 아니라 그 영상의 길이로 모아 둔다
    const onlyDur = meta && !title ? meta : /^(?:\d{1,2}:)?\d{1,2}:\d{2}$/.test(title) ? title : ''
    if (onlyDur) {
      const k0 = u.origin + path
      const p0 = byUrl.get(k0)
      if (p0) byUrl.set(k0, { ...p0, meta: p0.meta ?? onlyDur })
      else durations.set(k0, onlyDur)
      continue
    }
    if (title.length < 12 || /^(read more|continue reading|more|read|see all|view all|load more)$/i.test(title)) continue
    const key = u.origin + path
    const prev = byUrl.get(key)
    const dm = /\/(20\d{2})\/(\d{1,2})\/(\d{1,2})(?:\/|$)/.exec(u.pathname)
    const date = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : undefined
    if (!prev || title.length > prev.title.length) byUrl.set(key, { title: title.length > 160 ? `${title.slice(0, 160)}…` : title, url: u.origin + u.pathname, date, image: image ?? prev?.image, meta: meta ?? prev?.meta })
    else if (prev && (image || meta)) byUrl.set(key, { ...prev, image: prev.image ?? image, meta: prev.meta ?? meta })
  }
  // 길이 표시가 글 링크보다 먼저 나온 경우도 이어 붙인다
  for (const [k, d] of durations) {
    const p0 = byUrl.get(k)
    if (p0 && !p0.meta) byUrl.set(k, { ...p0, meta: d })
  }
  const list = [...byUrl.values()]
  const secList = [...sections.values()].slice(0, 12)
  // 주소에 날짜가 있는 글이 여럿이면 최신 날짜부터(날짜 없는 글은 원래 순서로 그 뒤에). 없으면 사이트 화면에 놓인 순서 그대로
  if (list.filter((l) => l.date).length >= 3) {
    const dated = list.filter((l) => l.date).sort((a, b) => (b.date as string).localeCompare(a.date as string))
    return [...secList, ...dated, ...list.filter((l) => !l.date)].slice(0, 52)
  }
  return [...secList, ...list.slice(0, 40)]
}

export interface ArticleCheck {
  words: number
  paras: number
  /** ok: 읽을 글로 보임 · warn: 확인이 필요함 */
  level: 'ok' | 'warn'
  /** 확인이 필요한 이유(쉬운 말) */
  notes: string[]
  /** 처음 · 끝 문단의 앞부분(눈으로 맞는지 보라고 보여 준다) */
  first: string
  last: string
}

/** 가져온(또는 붙여넣은) 글이 믿고 읽을 만한지 어림해서 이유와 함께 알려 준다. 틀릴 수 있으니 처음 · 끝을 같이 보여 눈으로 확인하게 한다. */
export function checkArticle(text: string): ArticleCheck {
  const paras = text.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
  const words = text.split(/\s+/).filter(Boolean).length
  const notes: string[] = []
  const letters = (text.match(/\p{L}/gu) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  if (letters > 0 && latin / letters < 0.7) notes.push('영어가 아닌 글이 많이 섞여 있어요.')
  if (words < 40) notes.push(`글이 아주 짧아요(${words}단어). 일부만 가져왔을 수 있어요.`)
  else if (looksLikeMenuText(text)) notes.push('문장 부호가 거의 없어요. 메뉴나 목록일 수 있어요.')
  // 글 끝에 메뉴 글자가 붙어 있는 경우(가장 흔함): 끝 문단이 제목체 낱말 나열이면 알려 준다
  if (paras.length >= 2 && looksLikeNavList(paras[paras.length - 1])) notes.push('글 맨 끝에 메뉴 글자가 붙어 있어요.')
  const avg = paras.length ? words / paras.length : 0
  if (paras.length >= 6 && avg < 8) notes.push('문단이 너무 짧게 끊겨 있어요. 자막 줄이거나 메뉴일 수 있어요.')
  if (paras.some((p) => navCount(p) >= 1 || isPlayerJunk(p) || BOILER.test(p))) notes.push('메뉴 · 쿠키 · 플레이어 문구가 섞여 있을 수 있어요.')
  const clip = (s: string, front: boolean) => (s.length <= 110 ? s : front ? s.slice(0, 110) + '…' : '…' + s.slice(-110))
  return { words, paras: paras.length, level: notes.length ? 'warn' : 'ok', notes, first: clip(paras[0] ?? '', true), last: clip(paras[paras.length - 1] ?? '', false) }
}

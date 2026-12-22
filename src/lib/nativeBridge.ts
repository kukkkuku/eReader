// 아이폰 앱(ios/)에서만 쓰는 다리. 앱 안에서는 사이트 글을 「진짜 브라우저(WKWebView)」로 열어 받아 오므로
// 글 추출 서비스(r.jina.ai)의 한도 · 차단 · CORS 없이 가져온다. 웹(PWA)에서는 window.webkit 이 없어 아무 일도 하지 않는다.

import { mediaFromDoc } from './media'

interface Handler {
  postMessage(m: unknown): void
}
declare global {
  interface Window {
    webkit?: { messageHandlers?: { fetchPage?: Handler; cancelPage?: Handler; openBrowser?: Handler; share?: Handler; google?: Handler; transcribe?: Handler } }
    __erResolve?: (id: number, status: number, body: string) => void
    __erBrowserResult?: (r: BrowserResult | null) => void
    __erTranscribe?: (id: number, r: { p?: number; cues?: [number, string][]; onDevice?: boolean; error?: string }) => void
  }
}

/** 앱 안 브라우저에서 「이 글 가져오기」를 눌렀을 때 넘어오는 것: 열어 둔 페이지의 주소 · 제목 · 렌더된 HTML */
export interface BrowserResult {
  url: string
  title: string
  html: string
}

export const isNative = (): boolean => !!window.webkit?.messageHandlers?.fetchPage

type Pending = { resolve: (v: { status: number; body: string }) => void }
const pending = new Map<number, Pending>()
let seq = 0

window.__erResolve = (id, status, body) => {
  const p = pending.get(id)
  if (!p) return
  pending.delete(id)
  p.resolve({ status, body })
}

/**
 * 앱이 주소를 열어 받아 준다. mode: 'render' = 숨은 브라우저로 열어 스크립트가 그린 뒤의 HTML, 'raw' = 주소의 내용 그대로(텍스트 · HTML).
 * status 0 = 연결 실패, -1 = 시간 초과.
 */
export function nativeFetch(url: string, mode: 'render' | 'raw', signal?: AbortSignal, timeoutSec = 30): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const id = ++seq
    const onAbort = () => {
      pending.delete(id)
      window.webkit?.messageHandlers?.cancelPage?.postMessage({ id })
      reject(new DOMException('aborted', 'AbortError'))
    }
    if (signal?.aborted) return onAbort()
    signal?.addEventListener('abort', onAbort, { once: true })
    pending.set(id, {
      resolve: (v) => {
        signal?.removeEventListener('abort', onAbort)
        resolve(v)
      },
    })
    window.webkit!.messageHandlers!.fetchPage!.postMessage({ id, url, mode, timeout: timeoutSec })
  })
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'SVG', 'FORM', 'BUTTON', 'SELECT', 'TEXTAREA', 'INPUT', 'NAV', 'FOOTER', 'ASIDE', 'DIALOG'])
const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'FIGURE', 'FIGCAPTION', 'HEADER', 'TABLE', 'TR', 'DL', 'DT', 'DD', 'PRE', 'HR', 'BR'])

function absUrl(v: string | null, base: string): string | null {
  if (!v) return null
  try {
    const u = new URL(v.trim(), base)
    return /^https?:$/.test(u.protocol) ? u.href : null
  } catch {
    return null
  }
}

function imgSrc(el: Element, base: string): string | null {
  const lazy = el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || el.getAttribute('data-original')
  const cur = el.getAttribute('src')
  const srcset = (el.getAttribute('srcset') || el.getAttribute('data-srcset') || '').split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)
  const pick = cur && !/^data:/i.test(cur) ? cur : lazy || srcset[srcset.length - 1] || null
  return absUrl(pick, base)
}

// 메뉴 · 머리말 · 꼬리말 · 광고처럼 기사가 아닌 자리를 가리키는 역할 · 클래스 이름
const SKIP_ROLES = new Set(['navigation', 'banner', 'contentinfo', 'complementary', 'search', 'dialog', 'alertdialog', 'menu', 'menubar'])
const SKIP_CLASS = new Set(['nav', 'navbar', 'navigation', 'menu', 'mainmenu', 'main-menu', 'megamenu', 'mega-menu', 'breadcrumb', 'breadcrumbs', 'header', 'site-header', 'footer', 'site-footer', 'cookie', 'cookies', 'consent', 'sidebar', 'social', 'share', 'newsletter', 'skip-link', 'skiplink'])
const LINKY = new Set(['UL', 'OL', 'DIV', 'SECTION', 'HEADER', 'TABLE', 'DL'])

/** 링크 글자가 대부분이고 링크가 여럿이면 메뉴 · 링크 모음 */
function isLinkMenu(el: Element): boolean {
  const links = el.querySelectorAll('a')
  if (links.length < 4) return false
  const total = (el.textContent ?? '').replace(/\s+/g, ' ').trim().length
  if (total === 0) return false
  let linkText = 0
  links.forEach((a) => (linkText += (a.textContent ?? '').replace(/\s+/g, ' ').trim().length))
  return linkText / total > 0.7
}

/** 기사 본문이 들어 있을 만한 가장 큰 자리(article · main)를 찾는다. 없거나 너무 짧으면 body */
function pickRoot(doc: Document): Element {
  let best: Element | null = null
  let bestLen = 0
  doc.querySelectorAll('article, main, [role=main]').forEach((el) => {
    const n = (el.textContent ?? '').replace(/\s+/g, ' ').trim().length
    if (n > bestLen) {
      best = el
      bestLen = n
    }
  })
  return best && bestLen > 400 ? best : doc.body
}

/**
 * 렌더된 HTML → r.jina.ai 가 돌려주던 것과 같은 모양의 마크다운(Title: / URL Source: / Markdown Content:).
 * selector 가 있으면 그 자리 안만 쓴다(못 찾으면 본문 자리 추정).
 */
export function htmlToMarkdown(html: string, pageUrl: string, selector?: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const title = (doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || doc.title || '').replace(/\s+/g, ' ').trim()
  let root: Element = pickRoot(doc)
  if (selector) {
    const hits = [...doc.querySelectorAll(selector)]
    if (hits.length) {
      const holder = doc.createElement('div')
      hits.forEach((h) => holder.appendChild(h.cloneNode(true)))
      root = holder
    }
  }
  const media = mediaFromDoc(doc, pickRoot(doc), pageUrl)
  let imgN = 0
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return (node.textContent ?? '').replace(/\s+/g, ' ')
    if (node.nodeType !== 1) return ''
    const el = node as Element
    const tag = el.tagName.toUpperCase()
    if (el !== root) {
      if (SKIP.has(tag)) return ''
      if (el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden')) return ''
      const role = el.getAttribute('role')
      if (role && SKIP_ROLES.has(role)) return ''
      const cls = (el.getAttribute('class') ?? '').toLowerCase().split(/\s+/)
      if (cls.some((c) => SKIP_CLASS.has(c)) || SKIP_CLASS.has((el.id ?? '').toLowerCase())) return ''
      if (LINKY.has(tag) && isLinkMenu(el)) return ''
    }
    if (tag === 'IMG') {
      const src = imgSrc(el, pageUrl)
      if (!src) return ''
      return `![Image ${++imgN}: ${(el.getAttribute('alt') || '').replace(/[\[\]\n]/g, ' ').trim()}](${src})`
    }
    if (tag === 'PICTURE') {
      const im = el.querySelector('img')
      return im ? walk(im) : ''
    }
    const inner = [...el.childNodes].map(walk).join('')
    if (tag === 'A') {
      const href = absUrl(el.getAttribute('href'), pageUrl)
      const t = inner.replace(/\s+/g, ' ').trim()
      return href && t ? ` [${t}](${href}) ` : ` ${inner} `
    }
    if (/^H[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${inner.replace(/\s+/g, ' ').trim()}\n\n`
    if (tag === 'LI') return `\n* ${inner.replace(/\s+/g, ' ').trim()}\n`
    if (tag === 'BR') return '\n'
    if (tag === 'B' || tag === 'STRONG') return inner.trim() ? ` **${inner.trim()}** ` : ''
    if (tag === 'I' || tag === 'EM') return inner.trim() ? ` *${inner.trim()}* ` : ''
    if (BLOCK.has(tag)) return `\n\n${inner}\n\n`
    // 붙어 있는 글(<span>Home</span><span>Vocabulary</span>)이 한 낱말로 붙지 않게 앞뒤에 공백
    if (tag === 'SPAN' || tag === 'LABEL' || tag === 'TD' || tag === 'TH') return ` ${inner} `
    return inner
  }
  const body = walk(root)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/ ([.,;:!?)])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return `Title: ${title}\n\nURL Source: ${pageUrl}\n${media ? `Media: ${media}\n` : ''}\nMarkdown Content:\n${body}\n`
}

// ---- 앱 안 브라우저(I-grab과 같은 방식): 진짜 브라우저 화면에서 사용자가 기사까지 들어가 「이 글 가져오기」를 누른다 ----
let browserCb: ((r: BrowserResult | null) => void) | null = null
window.__erBrowserResult = (r) => browserCb?.(r)

export const canBrowse = (): boolean => !!window.webkit?.messageHandlers?.openBrowser

/** 앱 안 브라우저를 연다. 사용자가 글을 가져오면 cb 가 불린다(닫기만 하면 불리지 않는다). 돌려주는 함수로 구독을 푼다. */
export function openNativeBrowser(name: string, url: string, cb: (r: BrowserResult | null) => void): () => void {
  browserCb = cb
  window.webkit!.messageHandlers!.openBrowser!.postMessage({ name, url })
  return () => {
    if (browserCb === cb) browserCb = null
  }
}

// ---- 아이폰 공유 창: 고른 문구 · 질문을 AI 앱(Claude · ChatGPT · Gemini 등)으로 보낸다 ----
export const canShareNative = (): boolean => !!window.webkit?.messageHandlers?.share

export function shareNative(text: string) {
  window.webkit?.messageHandlers?.share?.postMessage({ text })
}

// ---- 아이폰 앱의 구글 로그인(ios/EReader/GoogleLogin.swift). 결과는 window.__erGoogle(id, {token, expiresIn} | {error})로 온다 ----
export interface GoogleReply {
  token?: string
  expiresIn?: number
  error?: string
}
const gWait = new Map<number, (r: GoogleReply) => void>()
let gSeq = 0
;(window as unknown as { __erGoogle?: (id: number, r: GoogleReply) => void }).__erGoogle = (id, r) => {
  gWait.get(id)?.(r ?? {})
  gWait.delete(id)
}
export const canGoogleNative = (): boolean => !!window.webkit?.messageHandlers?.google

export function nativeGoogle(op: 'signIn' | 'switch' | 'token' | 'signOut', clientId: string): Promise<GoogleReply> {
  return new Promise((resolve, reject) => {
    const h = window.webkit?.messageHandlers?.google
    if (!h) return reject(new Error('아이폰 앱에서만 쓸 수 있어요.'))
    const id = ++gSeq
    gWait.set(id, resolve)
    h.postMessage({ id, op, clientId })
  })
}

// ---- 기사 오디오(VOA mp3 등)를 기기 음성 인식으로 듣고 단어마다 시각을 찾는다(문장 따라가기 · 섀도잉) ----
export const canTranscribe = (): boolean => !!window.webkit?.messageHandlers?.transcribe

const tJobs = new Map<number, { onProgress: (p: number) => void; resolve: (v: { cues: [number, string][]; onDevice: boolean }) => void; reject: (e: Error) => void }>()
let tSeq = 0
window.__erTranscribe = (id, r) => {
  const j = tJobs.get(id)
  if (!j) return
  if (typeof r.p === 'number') return j.onProgress(r.p)
  tJobs.delete(id)
  if (r.cues) j.resolve({ cues: r.cues, onDevice: !!r.onDevice })
  else j.reject(new Error(r.error || '음성 인식을 하지 못했어요'))
}

/** 오디오를 듣고 [초, 단어] 목록을 돌려준다. 돌려준 cancel로 그만둔다 */
export function transcribeAudio(url: string, onProgress: (p: number) => void): { done: Promise<{ cues: [number, string][]; onDevice: boolean }>; cancel: () => void } {
  const id = ++tSeq
  const done = new Promise<{ cues: [number, string][]; onDevice: boolean }>((resolve, reject) => {
    tJobs.set(id, { onProgress, resolve, reject })
    window.webkit!.messageHandlers!.transcribe!.postMessage({ id, url })
  })
  return {
    done,
    cancel: () => {
      if (!tJobs.delete(id)) return
      window.webkit?.messageHandlers?.transcribe?.postMessage({ id, cancel: true })
    },
  }
}

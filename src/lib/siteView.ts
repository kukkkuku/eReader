// (실험) 사이트 화면 그대로 보기: 받아 온 HTML에서 스크립트 · 입력 양식 · 자동 이동을 모두 빼고, 링크를 누르면 앱으로 알리는 작은 코드만 넣어
// 샌드박스 iframe(srcdoc) 안에 보여 준다. 사이트의 코드는 하나도 실행하지 않으므로 화면이 사이트와 똑같지는 않다(그림 · 글자 중심).

/** iframe 안에서 링크 누름을 앱으로 알리는 표시 이름 */
export const SITE_MSG = 'er-site-link'

const DROP = 'script,noscript,iframe,frame,frameset,object,embed,applet,form,input,button,select,textarea,dialog,base,meta[http-equiv],link[rel=preload],link[rel=modulepreload],link[rel=prefetch],link[rel=prerender],video,audio,canvas,template'

/** 링크 누름을 가로채 부모 창에 알린다(이 코드만 실행된다) */
const BRIDGE = `document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;e.preventDefault();e.stopPropagation();var t=(a.textContent||'').replace(/\\s+/g,' ').trim().slice(0,160);parent.postMessage({t:'${SITE_MSG}',href:a.href,text:t},'*')},true);`

function abs(v: string | null, base: string): string | null {
  if (!v) return null
  try {
    const u = new URL(v.trim(), base)
    return /^https?:$/.test(u.protocol) ? u.href : null
  } catch {
    return null
  }
}

/** 받은 HTML을 안전하게 걸러 iframe srcdoc으로 쓸 문서 문자열로 만든다 */
export function siteDoc(html: string, pageUrl: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll(DROP).forEach((n) => n.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const at of [...el.attributes]) {
      const n = at.name.toLowerCase()
      if (n.startsWith('on') || n === 'srcdoc' || n === 'ping' || n === 'formaction') el.removeAttribute(at.name)
    }
    // 늦게 읽는 그림(data-src · data-lazy-src · data-original)은 바로 보이게 src로 옮긴다
    if (el.tagName === 'IMG') {
      const lazy = el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || el.getAttribute('data-original')
      const cur = el.getAttribute('src')
      if (lazy && (!cur || /^data:/i.test(cur))) el.setAttribute('src', lazy)
      el.removeAttribute('loading')
      el.setAttribute('referrerpolicy', 'no-referrer')
    }
    if (el.tagName === 'A') {
      const h = abs(el.getAttribute('href'), pageUrl)
      if (h) el.setAttribute('href', h)
      else el.removeAttribute('href')
      el.removeAttribute('target')
    }
    for (const a of ['src', 'srcset', 'poster']) {
      const v = el.getAttribute(a)
      if (v && /^\s*(javascript|vbscript):/i.test(v)) el.removeAttribute(a)
    }
  })
  const head = doc.head ?? doc.documentElement
  const csp = doc.createElement('meta')
  csp.setAttribute('http-equiv', 'Content-Security-Policy')
  // 사이트 코드는 막고(스크립트는 아래 우리 코드만), 그림 · 글꼴 · 스타일은 https로 받게 한다
  csp.setAttribute('content', "default-src 'none'; img-src https: http: data:; style-src https: 'unsafe-inline'; font-src https: data:; script-src 'unsafe-inline'")
  head.prepend(csp)
  const meta = doc.createElement('meta')
  meta.setAttribute('name', 'viewport')
  meta.setAttribute('content', 'width=device-width, initial-scale=1')
  head.prepend(meta)
  const baseEl = doc.createElement('base')
  baseEl.setAttribute('href', pageUrl)
  head.prepend(baseEl)
  const st = doc.createElement('style')
  st.textContent = 'html,body{max-width:100%;overflow-x:hidden}img,video{max-width:100%;height:auto}a{cursor:pointer}'
  head.append(st)
  const sc = doc.createElement('script')
  sc.textContent = BRIDGE
  doc.body?.append(sc)
  return `<!doctype html>${doc.documentElement.outerHTML}`
}

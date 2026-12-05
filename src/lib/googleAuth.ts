// 구글 로그인(Google Identity Services 토큰 방식). 서버가 없으므로 이 브라우저에서 바로 로그인 창을 띄워 드라이브 앱 데이터 폴더 접근 토큰을 받는다.
// 토큰은 이 탭(sessionStorage)에만 두고, 약 1시간 뒤 만료되면 다시 로그인한다. 클라이언트 ID는 비밀이 아닌 공개 값이다.
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const CID_KEY = 'er-google-client-id'
const TOKEN_KEY = 'er-google-token'

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void
}
interface GoogleOauth {
  initTokenClient: (cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void }) => TokenClient
}

export function getClientId(): string {
  try {
    return (localStorage.getItem(CID_KEY) || (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim()
  } catch {
    return ''
  }
}
/** 앱에 클라이언트 ID가 처음부터 들어 있는지(빌드 때 넣은 것). 그러면 사용자는 아무것도 준비하지 않고 로그인만 하면 된다. */
export function hasBuiltInClientId(): boolean {
  return !!((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '').trim()
}
export function setClientId(id: string): void {
  try {
    if (id.trim()) localStorage.setItem(CID_KEY, id.trim())
    else localStorage.removeItem(CID_KEY)
  } catch {
    /* 저장 못 하면 이번 한 번만 */
  }
}

interface Saved {
  token: string
  exp: number
}
function readSaved(): Saved | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null') as Saved | null
    return v && v.exp > Date.now() + 60_000 ? v : null
  } catch {
    return null
  }
}

/** 지금 쓸 수 있는 토큰(없거나 곧 만료되면 null) */
export function currentToken(): string | null {
  return readSaved()?.token ?? null
}

export function signOut(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 무시 */
  }
}

let gsi: Promise<GoogleOauth> | null = null
function loadGsi(): Promise<GoogleOauth> {
  const ready = () => (window as unknown as { google?: { accounts?: { oauth2?: GoogleOauth } } }).google?.accounts?.oauth2
  gsi ??= new Promise<GoogleOauth>((resolve, reject) => {
    if (ready()) return resolve(ready() as GoogleOauth)
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    const timer = window.setTimeout(() => reject(new Error('구글 로그인 파일을 불러오지 못했어요(인터넷 · 콘텐츠 차단기 · 인앱 브라우저 제한일 수 있어요).')), 15_000)
    s.onload = () => {
      window.clearTimeout(timer)
      const g = ready()
      g ? resolve(g) : reject(new Error('구글 로그인 준비에 실패했어요.'))
    }
    s.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('구글 로그인 파일을 불러오지 못했어요(인터넷 · 콘텐츠 차단기 · 인앱 브라우저 제한일 수 있어요).'))
    }
    document.head.appendChild(s)
  }).catch((e) => {
    gsi = null // 실패하면 다음에 다시 시도
    throw e
  })
  return gsi
}

/** 로그인 파일을 미리 받아 둔다(버튼을 누른 순간 로그인 창이 바로 뜨도록) */
export function preloadGsi(): void {
  void loadGsi().catch(() => undefined)
}

/** 로그인 창을 띄워 토큰을 받는다. 반드시 사용자가 버튼을 누른 직후에 불러야 창이 막히지 않는다. */
export async function signIn(): Promise<string> {
  const cid = getClientId()
  if (!cid) throw new Error('먼저 구글 클라이언트 ID를 넣어 주세요.')
  const g = await loadGsi()
  return new Promise<string>((resolve, reject) => {
    const client = g.initTokenClient({
      client_id: cid,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(new Error(r.error === 'access_denied' ? '로그인 권한을 허용하지 않으셨어요.' : `구글 로그인에 실패했어요(${r.error ?? '알 수 없음'}). 클라이언트 ID와 허용된 주소를 확인해 주세요.`))
          return
        }
        try {
          sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }))
        } catch {
          /* 저장 못 해도 이번 동기화에는 쓴다 */
        }
        resolve(r.access_token)
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? '로그인 창을 닫으셨어요.' : e.type === 'popup_failed_to_open' ? '로그인 창이 열리지 않았어요. 팝업 차단을 풀어 주세요.' : `구글 로그인에 실패했어요(${e.type ?? e.message ?? '알 수 없음'}).`)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

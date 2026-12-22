// 구글 로그인(드라이브 앱 데이터 폴더 권한 drive.appdata 하나만). 독서 아틀라스(Book/js/gauth.js)와 같은 방식 · 같은 구글 프로젝트.
// - 웹: Google Identity Services 토큰 방식. 토큰은 이 탭(sessionStorage)에만 두고 약 1시간 뒤 다시 로그인한다.
// - 아이폰 앱: 앱 화면(app://)에서는 구글이 로그인 창을 막으므로, 아이폰의 안전한 로그인 창(ASWebAuthenticationSession)을 앱이 띄운다
//   (ios/EReader/GoogleLogin.swift). 한 번 로그인하면 앱이 키체인의 열쇠로 조용히 새 토큰을 받는다.
// 클라이언트 ID는 비밀이 아닌 공개 값이다. 앱에 넣어 두었으므로 사용자는 로그인만 하면 된다(설정에서 다른 ID로 바꿀 수도 있다).
import { canGoogleNative, nativeGoogle } from './nativeBridge'

const WEB_CLIENT_ID = '954915020108-3gjsav6f962dt48k52vutucssqhjde3q.apps.googleusercontent.com'
const IOS_CLIENT_ID = '954915020108-uo2lfpt42svcf3fjattvs6i94p6743tv.apps.googleusercontent.com'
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

const builtInClientId = (): string =>
  canGoogleNative() ? IOS_CLIENT_ID : ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '').trim() || WEB_CLIENT_ID

export function getClientId(): string {
  // 아이폰 앱은 아이폰용 ID만 쓴다(웹용 ID로는 아이폰 로그인 창이 열리지 않는다)
  if (canGoogleNative()) return IOS_CLIENT_ID
  try {
    return (localStorage.getItem(CID_KEY) || builtInClientId()).trim()
  } catch {
    return builtInClientId()
  }
}
/** 앱에 클라이언트 ID가 처음부터 들어 있는지. 그러면 사용자는 아무것도 준비하지 않고 로그인만 하면 된다. */
export function hasBuiltInClientId(): boolean {
  return !!builtInClientId()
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

function save(token: string, expiresIn?: number): string {
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + (expiresIn ?? 3600) * 1000 }))
  } catch {
    /* 저장 못 해도 이번 동기화에는 쓴다 */
  }
  return token
}

/** 지금 쓸 수 있는 토큰(없거나 곧 만료되면 null). 창을 띄우지 않는다 */
export function currentToken(): string | null {
  return readSaved()?.token ?? null
}

/** 쓸 수 있는 토큰. 아이폰 앱은 로그인해 둔 적이 있으면 창 없이 조용히 새로 받는다. 없으면 null */
export async function ensureToken(): Promise<string | null> {
  const t = currentToken()
  if (t || !canGoogleNative()) return t
  const r = await nativeGoogle('token', IOS_CLIENT_ID).catch(() => null)
  return r?.token ? save(r.token, r.expiresIn) : null
}

export function signOut(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 무시 */
  }
  if (canGoogleNative()) void nativeGoogle('signOut', IOS_CLIENT_ID).catch(() => undefined)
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
  if (canGoogleNative()) return
  void loadGsi().catch(() => undefined)
}

/** 로그인 창을 띄워 토큰을 받는다. 반드시 사용자가 버튼을 누른 직후에 불러야 창이 막히지 않는다. pick이면 계정 고르는 화면부터 보여 준다(다른 계정으로 바꿀 때) */
export async function signIn(pick = false): Promise<string> {
  const cid = getClientId()
  if (!cid) throw new Error('먼저 구글 클라이언트 ID를 넣어 주세요.')
  if (canGoogleNative()) {
    const r = await nativeGoogle(pick ? 'switch' : 'signIn', cid)
    if (!r.token) throw new Error(r.error || '로그인을 마치지 못했어요.')
    return save(r.token, r.expiresIn)
  }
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
    client.requestAccessToken({ prompt: pick ? 'select_account' : '' })
  })
}

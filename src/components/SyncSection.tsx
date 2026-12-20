import { useEffect, useState } from 'react'
import { Cloud } from 'lucide-react'
import { Drive, AuthError } from '../lib/gdrive'
import { currentToken, ensureToken, getClientId, hasBuiltInClientId, preloadGsi, setClientId, signIn, signOut } from '../lib/googleAuth'
import { getSyncState, isSyncing, runSync, setSyncState, type SyncResult, type SyncState } from '../lib/sync'
import InfoTip from './InfoTip'

const when = (ms: number) => {
  if (!ms) return '아직 안 했어요'
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const d = new Date(ms)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const summary = (r: SyncResult) => {
  const got = r.pulled.books + r.pulled.words + r.pulled.notes + r.pulled.folders
  const sent = r.pushed.books + r.pushed.words + r.pushed.notes + r.pushed.folders
  const parts: string[] = []
  const p = (n: number, label: string) => n > 0 && parts.push(`${label} ${n}`)
  p(r.pulled.books, '책 받음')
  p(r.pulled.words, '단어 받음')
  p(r.pulled.notes, '메모 받음')
  p(r.pulled.folders, '폴더 받음')
  p(r.pushed.books, '책 보냄')
  p(r.pushed.words, '단어 보냄')
  p(r.pushed.notes, '메모 보냄')
  p(r.pushed.folders, '폴더 보냄')
  p(r.removed, '지움 반영')
  return got + sent + r.removed === 0 ? '모두 같아요. 바뀐 것이 없어요.' : parts.join(' · ')
}

/** 설정 안의 「기기 간 동기화(구글 드라이브)」 */
export default function SyncSection() {
  const [cid, setCid] = useState(getClientId())
  const [editingCid, setEditingCid] = useState(!getClientId())
  // 앱에 클라이언트 ID가 들어 있으면 준비 단계 없이 로그인 버튼만 보여 준다
  const builtIn = hasBuiltInClientId() && !(() => {
    try {
      return localStorage.getItem('er-google-client-id')
    } catch {
      return null
    }
  })()
  const [st, setSt] = useState<SyncState>(getSyncState)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (getClientId()) preloadGsi()
    const on = () => setSt(getSyncState())
    window.addEventListener('er-sync-done', on)
    return () => window.removeEventListener('er-sync-done', on)
  }, [])

  const patch = (p: Partial<SyncState>) => setSt(setSyncState(p))
  const hasId = !!getClientId()

  const run = async () => {
    setMsg(null)
    setBusy(true)
    try {
      // 로그인 창은 버튼을 누른 직후에 띄워야 막히지 않으므로, 토큰이 없으면 가장 먼저 로그인한다
      // (아이폰 앱은 로그인해 둔 적이 있으면 창 없이 토큰을 받는다)
      const token = currentToken() ?? (await ensureToken()) ?? (await signIn())
      if (!st.enabled || !st.email) {
        setStep('계정 확인 중…')
        const me = await new Drive(token).about()
        patch({ enabled: true, email: me.email })
      }
      const r = await runSync(setStep)
      setSt(getSyncState())
      setMsg({ ok: true, text: `동기화했어요. ${summary(r)}${r.warnings.length ? ` (${r.warnings.join(' ')})` : ''}` })
    } catch (e) {
      if (e instanceof AuthError) signOut()
      setMsg({ ok: false, text: (e as Error).message || '동기화하지 못했어요.' })
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  const logout = () => {
    signOut()
    patch({ enabled: false, email: '' })
    setMsg({ ok: true, text: '로그아웃했어요. 이 기기의 책 · 단어는 그대로 남아 있어요.' })
  }

  return (
    <section className="mt-5 rounded-xl border border-neutral-200 px-3 py-3" data-testid="sync-section">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-bold text-forest">
          <Cloud size={18} />
          기기 간 동기화
        </h3>
        <InfoTip wide label="기기 간 동기화 설명 보기">
          <span className="block">
            구글 계정으로 로그인하면 <b>책 · 단어장 · 형광펜 · 메모 · 폴더 · 읽던 자리</b>를 내 구글 드라이브의 <b>이 앱 전용 숨김 폴더</b>에 저장해서 아이패드 · 폰 · 다른 기기에서 같이 써요. 다른 서버는 쓰지 않고, 드라이브의 다른 파일은 볼 수 없어요(권한: 앱 데이터 저장 하나).
          </span>
          <span className="mt-1.5 block text-white/80">
            같은 항목을 두 기기에서 고치면 <b className="text-white">더 늦게 고친 쪽</b>이 남아요. 한 기기에서 지운 것은 다른 기기에서도 지워져요. <b className="text-white">Gemini 키와 글자 크기 같은 이 기기 설정은 동기화하지 않아요.</b>
          </span>
          {builtIn ? (
            <span className="mt-1.5 block text-white/80">
              <b className="text-white">따로 준비할 것은 없어요.</b> 「구글로 로그인하고 동기화」를 누르고 구글 계정을 고르면 돼요. 로그인은 약 1시간 뒤 풀려서, 풀리면 같은 버튼을 다시 눌러 주세요.
            </span>
          ) : (
            <span className="mt-1.5 block text-white/80">
              <b className="text-white">처음 한 번만 준비</b>가 필요해요(앱 주인이 한 번 해 두면 다른 사용자는 로그인만 하면 돼요): ① console.cloud.google.com에서 프로젝트 만들기 ② 「API 및 서비스 → 사용자 인증 정보」에서 <b className="text-white">OAuth 클라이언트 ID(웹 애플리케이션)</b> 만들기 ③ 「승인된 자바스크립트 원본」에 <b className="text-white">https://kukkkuku.github.io</b> 추가 ④ 「Google Drive API」 사용 설정 ⑤ OAuth 동의 화면에 내 구글 계정을 테스트 사용자로 추가 ⑥ 만든 클라이언트 ID(…apps.googleusercontent.com)를 아래에 붙여넣기. 클라이언트 ID는 비밀 번호가 아니라 공개되어도 되는 값이에요.
            </span>
          )}
        </InfoTip>
      </div>

      {(editingCid || !hasId) && (
        <div className="mt-2">
          <label className="block text-xs font-semibold text-neutral-600" htmlFor="gcid">
            구글 클라이언트 ID
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="gcid"
              value={cid}
              onChange={(e) => setCid(e.target.value)}
              autoCapitalize="off"
              spellCheck={false}
              placeholder="1234-abc….apps.googleusercontent.com"
              data-testid="sync-cid"
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2.5 text-[15px]"
            />
            <button
              type="button"
              onClick={() => {
                setClientId(cid)
                if (cid.trim()) preloadGsi()
                setEditingCid(!cid.trim())
                setMsg(cid.trim() ? { ok: true, text: '저장했어요. 아래 「구글로 로그인」을 눌러 주세요.' } : null)
              }}
              data-testid="sync-cid-save"
              className="flex-none rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
            >
              저장
            </button>
          </div>
        </div>
      )}

      {hasId && (
        <>
          {st.enabled && (
            <p className="mt-2 text-sm text-neutral-700" data-testid="sync-account">
              로그인: <b className="text-forest">{st.email || '구글 계정'}</b>
              <br />
              <span className="text-xs text-neutral-500">마지막 동기화: {when(st.lastAt)}</span>
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy || isSyncing()}
              data-testid="sync-run"
              className="rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? '동기화하는 중…' : st.enabled ? '지금 동기화' : '구글로 로그인하고 동기화'}
            </button>
            {st.enabled && (
              <button type="button" onClick={logout} disabled={busy} data-testid="sync-logout" className="rounded-xl border border-neutral-300 px-3 py-2.5 text-sm font-semibold text-neutral-600">
                로그아웃
              </button>
            )}
            {!editingCid && !builtIn && (
              <button type="button" onClick={() => setEditingCid(true)} className="text-xs font-semibold text-neutral-400 underline">
                클라이언트 ID 바꾸기
              </button>
            )}
          </div>
          {busy && step && (
            <p className="mt-1.5 text-xs text-neutral-500" data-testid="sync-step">
              {step}
            </p>
          )}
          <label className="mt-3 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={st.auto} onChange={(e) => patch({ auto: e.target.checked })} data-testid="sync-auto" className="mt-1 h-4 w-4 accent-forest" />
            <span>
              자동으로 동기화(열 때 · 켜 둔 동안 2분마다)
              <span className="block text-xs text-neutral-500">로그인이 살아 있을 때만 돼요(구글 로그인은 약 1시간 뒤 풀려서, 풀리면 위 버튼으로 다시 로그인해요).</span>
            </span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={st.withFiles} onChange={(e) => patch({ withFiles: e.target.checked })} data-testid="sync-files" className="mt-1 h-4 w-4 accent-forest" />
            <span>
              원본 PDF · 사진 파일도 동기화
              <span className="block text-xs text-neutral-500">용량이 커서 시간이 걸려요(드라이브 저장 공간을 써요). 끄면 글 · 단어 · 메모만 동기화하고, 다른 기기에서 원본을 보려면 그 PDF를 다시 선택해요.</span>
            </span>
          </label>
        </>
      )}

      {msg && (
        <p className={`mt-2 rounded-xl px-3 py-2 text-sm leading-relaxed ${msg.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`} role="status" data-testid="sync-msg">
          {msg.text}
        </p>
      )}
    </section>
  )
}

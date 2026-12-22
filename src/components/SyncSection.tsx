import { useEffect, useState } from 'react'
import { Drive, AuthError } from '../lib/gdrive'
import { currentToken, ensureToken, getClientId, hasBuiltInClientId, preloadGsi, setClientId, signIn, signOut } from '../lib/googleAuth'
import { getSyncState, isSyncing, runSync, setSyncState, type SyncResult, type SyncState } from '../lib/sync'
import { askConfirm } from '../lib/confirm'
import { SettingsGroup, SettingsRow, StepProgress, Toggle } from './SettingsUi'

export const when = (ms: number) => {
  if (!ms) return '아직 안 했어요'
  const m = Math.round((Date.now() - ms) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const d = new Date(ms)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const syncSummary = (r: SyncResult) => {
  const got = r.pulled.books + r.pulled.words + r.pulled.notes + r.pulled.folders + (r.pulled.answers ?? 0)
  const sent = r.pushed.books + r.pushed.words + r.pushed.notes + r.pushed.folders + (r.pushed.answers ?? 0)
  const parts: string[] = []
  const p = (n: number, label: string) => n > 0 && parts.push(`${label} ${n}`)
  p(r.pulled.books, '책 받음')
  p(r.pulled.words, '단어 받음')
  p(r.pulled.notes, '메모 받음')
  p(r.pulled.folders, '폴더 받음')
  p(r.pulled.answers ?? 0, 'AI 답 받음')
  p(r.pushed.books, '책 보냄')
  p(r.pushed.words, '단어 보냄')
  p(r.pushed.notes, '메모 보냄')
  p(r.pushed.folders, '폴더 보냄')
  p(r.pushed.answers ?? 0, 'AI 답 보냄')
  p(r.removed, '지움 반영')
  return got + sent + r.removed === 0 ? '모두 같아요. 바뀐 것이 없어요.' : parts.join(' · ')
}

/** 설정 목록의 「기기 간 동기화」 오른쪽에 보이는 글 */
export function syncRowValue() {
  const st = getSyncState()
  return st.enabled ? `켜짐 · ${when(st.lastAt)}` : '꺼짐'
}

/** 설정 → 기기 간 동기화 화면(I-grab과 같은 모양): 설명 · 계정 · 마지막 동기화 · 자동 · 지금 동기화 · 로그아웃 */
export default function SyncSection() {
  const [cid, setCid] = useState(getClientId())
  // 앱에 클라이언트 ID가 들어 있으면 준비 단계 없이 로그인 버튼만 보여 준다
  const builtIn = hasBuiltInClientId() && !(() => {
    try {
      return localStorage.getItem('er-google-client-id')
    } catch {
      return null
    }
  })()
  const [editingCid, setEditingCid] = useState(!getClientId())
  const [st, setSt] = useState<SyncState>(getSyncState)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [autoStep, setAutoStep] = useState('') // 자동 동기화가 도는 중이면 그 진행
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (getClientId()) preloadGsi()
    const on = () => {
      setSt(getSyncState())
      setAutoStep('')
    }
    const onStep = (e: Event) => setAutoStep(String((e as CustomEvent).detail ?? ''))
    window.addEventListener('er-sync-done', on)
    window.addEventListener('er-sync-step', onStep)
    return () => {
      window.removeEventListener('er-sync-done', on)
      window.removeEventListener('er-sync-step', onStep)
    }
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
      setMsg({ ok: true, text: `동기화했어요. ${syncSummary(r)}${r.warnings.length ? ` (${r.warnings.join(' ')})` : ''}` })
    } catch (e) {
      if (e instanceof AuthError) signOut()
      setMsg({ ok: false, text: (e as Error).message || '동기화하지 못했어요.' })
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  /** 로그아웃했다 다시 로그인하지 않고 바로 다른 구글 계정으로 바꾼다. 로그인 창을 닫으면 지금 계정 그대로 */
  const switchAccount = async () => {
    const ok = await askConfirm('다른 구글 계정으로 바꿀까요?\n\n이 기기의 책 · 단어 · 메모는 그대로 남고, 새 계정의 드라이브에 있는 것과 합쳐져요. 지금 계정의 드라이브에 올려 둔 것은 지워지지 않아요.', '계정 바꾸기')
    if (!ok) return
    setMsg(null)
    setBusy(true)
    try {
      setStep('로그인 창을 여는 중…')
      const token = await signIn(true)
      setStep('계정 확인 중…')
      const me = await new Drive(token).about()
      if (me.email && me.email === st.email) {
        setMsg({ ok: true, text: `같은 계정이에요(${me.email}). 바뀐 것은 없어요.` })
        return
      }
      // 계정이 바뀌었으니 지난 동기화 기록은 비우고 새 계정과 처음부터 맞춘다
      patch({ enabled: true, email: me.email, lastAt: 0, last: undefined })
      const r = await runSync(setStep)
      setSt(getSyncState())
      setMsg({ ok: true, text: `${me.email || '새 계정'}(으)로 바꿨어요. ${syncSummary(r)}${r.warnings.length ? ` (${r.warnings.join(' ')})` : ''}` })
    } catch (e) {
      // 로그인 창을 닫았거나 실패하면 지금 계정을 그대로 둔다
      setMsg({ ok: false, text: `계정을 바꾸지 못했어요. ${(e as Error).message || ''} 지금 계정은 그대로예요.` })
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

  const working = busy || isSyncing()
  return (
    <div data-testid="sync-section">
      <p className="mt-1 px-1 text-[13px] leading-relaxed text-neutral-500">
        구글로 로그인하면 책 · 단어장 · 형광펜 · 메모 · 폴더 · 읽던 자리를 내 구글 드라이브의 <b>이 앱 전용 숨김 폴더</b>에 두고 아이폰 · 아이패드끼리 맞춰요. 드라이브의 다른 파일은 볼 수 없어요.
      </p>

      {(editingCid || !hasId) && !builtIn && (
        <SettingsGroup>
          <div className="px-3.5 py-3">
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
                className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-[15px]"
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
                className="flex-none rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white"
              >
                저장
              </button>
            </div>
          </div>
        </SettingsGroup>
      )}

      {hasId && st.enabled && (
        <SettingsGroup>
          <SettingsRow label="계정" value={st.email || '구글 계정'} testId="sync-account" />
          <SettingsRow label="마지막 동기화" value={when(st.lastAt)} />
          <SettingsRow label="자동으로(열 때 · 켜 둔 동안)" right={<Toggle on={st.auto} onChange={(v) => patch({ auto: v })} testId="sync-auto" label="자동으로 동기화" />} />
          <SettingsRow label="원본 PDF · 사진도" right={<Toggle on={st.withFiles} onChange={(v) => patch({ withFiles: v })} testId="sync-files" label="원본 PDF · 사진도 동기화" />} />
        </SettingsGroup>
      )}
      {hasId && st.enabled && <p className="-mt-1 mb-2 px-1 text-xs leading-relaxed text-neutral-400">원본 PDF · 사진은 용량이 커서 시간이 걸려요. 끄면 글 · 단어 · 메모만 맞춰요.</p>}

      {hasId && (
        <SettingsGroup>
          <button type="button" onClick={() => void run()} disabled={working} data-testid="sync-run" className="block w-full px-3.5 py-3 text-left text-[15px] font-semibold text-forest disabled:text-forest">
            {working ? <StepProgress step={step || autoStep || '동기화하는 중…'} /> : st.enabled ? '지금 동기화' : '구글로 로그인'}
          </button>
          {st.enabled && (
            <button type="button" onClick={() => void switchAccount()} disabled={working} data-testid="sync-switch" className="block w-full border-t border-black/5 px-3.5 py-3 text-left text-[15px] font-semibold text-forest disabled:opacity-50">
              다른 계정으로 연결
            </button>
          )}
          {st.enabled && (
            <button type="button" onClick={logout} disabled={working} data-testid="sync-logout" className="block w-full border-t border-black/5 px-3.5 py-3 text-left text-[15px] text-red-600 disabled:opacity-50">
              로그아웃
            </button>
          )}
        </SettingsGroup>
      )}
      {hasId && !st.enabled && <p className="-mt-1 mb-2 px-1 text-xs leading-relaxed text-neutral-400">로그인 창에는 앱 이름이 「Reading Atlas」로 보여요(독서 아틀라스 · I-grab과 같은 로그인이에요).</p>}
      {hasId && !builtIn && !editingCid && (
        <button type="button" onClick={() => setEditingCid(true)} className="px-1 text-xs font-semibold text-neutral-400 underline">
          클라이언트 ID 바꾸기
        </button>
      )}

      {msg && (
        <p className={`mt-1 rounded-xl px-3 py-2 text-sm leading-relaxed ${msg.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`} role="status" data-testid="sync-msg">
          {msg.text}
        </p>
      )}
      <p className="mt-3 px-1 text-xs leading-relaxed text-neutral-400">같은 것을 두 기기에서 고치면 더 늦게 고친 쪽이 남고, 한 기기에서 지운 것은 다른 기기에서도 지워져요. Gemini 키와 글자 크기 같은 이 기기 설정은 맞추지 않아요.</p>
    </div>
  )
}

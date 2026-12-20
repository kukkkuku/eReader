import { useState } from 'react'
import { BookOpen, Cloud, Info, Languages, Palette, Sparkles, SunMoon } from 'lucide-react'
import { DEFAULT_MODEL, READ_THEMES, getReadPrefs, getSettings, saveReadPrefs, saveSettings, type ReadTheme } from '../lib/settings'
import { aiBlockedMinutes, aiBlockedWhy, aiUsageToday, clearAiBlock, testGemini } from '../lib/translate'
import { soundTest } from '../lib/speak'
import { getScheme, getTheme, setScheme, setTheme, type Scheme, type Theme } from '../lib/theme'
import { buildInfo, refreshApp } from '../lib/update'
import Dialog from './Dialog'
import SyncSection, { syncRowValue } from './SyncSection'
import { SettingsGroup, SettingsRow } from './SettingsUi'

type Page = 'sync' | 'look' | 'scheme' | 'read' | 'sound' | 'ai' | 'version'
const TITLES: Record<Page, string> = { sync: '기기 간 동기화', look: '앱 모양', scheme: '화면 색', read: '읽기 화면', sound: '번역 · 소리', ai: 'AI 번역 (Gemini)', version: '버전 · 업데이트' }
const SCHEMES: Record<Scheme, string> = { system: '기기 따라가기', light: '밝게', dark: '어둡게' }

export default function SettingsDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const init = getSettings()
  const [key, setKey] = useState(init.geminiKey)
  const [model, setModel] = useState(init.geminiModel)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [sound, setSound] = useState('')
  const [read, setRead] = useState(getReadPrefs)
  const [appTheme, setAppTheme] = useState<Theme>(getTheme)
  const [scheme, setSchemeState] = useState<Scheme>(getScheme)
  // 설정은 짧은 목록만 먼저 보여 주고, 누른 항목만 따로 연다(I-grab처럼)
  const [page, setPage] = useState<Page | null>(null)
  const setPrefs = (p: Partial<typeof read>) => {
    saveReadPrefs(p)
    setRead(getReadPrefs())
    onSaved() // 읽기 화면이 열려 있으면 바로 바뀐다
  }

  const save = () => {
    const ok = saveSettings({ geminiKey: key, geminiModel: model })
    if (!ok) {
      setMsg({ ok: false, text: '이 브라우저가 저장을 막고 있어요(사생활 보호 모드일 수 있어요).' })
      return false
    }
    onSaved()
    return true
  }

  /** AI 키 · 모델을 바꿨으면 저장. 저장이 막히면 false */
  const keep = () => {
    const now = getSettings()
    return !((key.trim() !== now.geminiKey || (model.trim() || DEFAULT_MODEL) !== now.geminiModel) && !save())
  }
  const done = () => {
    if (keep()) onClose()
  }
  const back = () => {
    if (keep()) {
      setMsg(null)
      setPage(null)
    }
  }

  const test = async () => {
    if (!key.trim()) {
      setMsg({ ok: false, text: '먼저 키를 붙여넣어 주세요.' })
      return
    }
    if (!save()) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await testGemini()
      if (r.switched) {
        setModel(r.model)
        saveSettings({ geminiKey: key, geminiModel: r.model })
        onSaved()
      }
      const sec = (ms: number) => `${(ms / 1000).toFixed(1)}초`
      setMsg({
        ok: !r.slow,
        text: r.switched
          ? r.why === 'slow'
            ? `연결됐어요! 「${model}」는 응답이 느려서(${sec(r.prevMs ?? 0)}) 더 빠른 「${r.model}」(${sec(r.ms)})로 바꿨어요. 이제 단어 뜻과 문장 해석이 AI로 나와요.`
            : `연결됐어요! 처음 모델은 안 돼서 「${r.model}」(${sec(r.ms)})로 바꿨어요. 이제 단어 뜻과 문장 해석이 AI로 나와요.`
          : r.slow
            ? `키는 맞지만 이 모델은 응답이 ${sec(r.ms)}로 느려요. 단어 · 문장은 5초 안에 답이 와야 AI로 나와서 자주 무료 번역으로 넘어갈 수 있어요. 모델 이름을 바꿔 보세요(예: 이름에 lite가 들어간 flash 모델).`
            : `연결됐어요!(응답 ${sec(r.ms)}) 이제 단어 뜻과 문장 해석이 AI로 나와요.`,
      })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || '확인하지 못했어요.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={page ? TITLES[page] : '설정'}
      onClose={done}
      closeDisabled={busy}
      onBack={page ? back : undefined}
      backLabel="설정"
      z={60}
      testId={page ? `settings-page-${page}` : 'settings-list'}
    >
      {!page && (
        <div className="mt-3" data-testid="settings-rows">
          <SettingsGroup>
            <SettingsRow icon={<Cloud size={19} />} label="기기 간 동기화" value={syncRowValue()} onClick={() => setPage('sync')} testId="settings-go-sync" />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow icon={<Palette size={19} />} label="앱 모양" value={appTheme === 'cute' ? '귀여운' : '심플'} onClick={() => setPage('look')} testId="settings-go-look" />
            <SettingsRow icon={<SunMoon size={19} />} label="화면 색" value={SCHEMES[scheme]} onClick={() => setPage('scheme')} testId="settings-go-scheme" />
            <SettingsRow icon={<BookOpen size={19} />} label="읽기 화면" value={READ_THEMES[read.theme].label} onClick={() => setPage('read')} testId="settings-go-read" />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow icon={<Languages size={19} />} label="번역 · 소리" onClick={() => setPage('sound')} testId="settings-go-sound" />
            <SettingsRow icon={<Sparkles size={19} />} label="AI 번역 (Gemini)" value={getSettings().geminiKey ? '키 있음' : '키 없음'} onClick={() => setPage('ai')} testId="settings-go-ai" />
          </SettingsGroup>
          <SettingsGroup>
            <SettingsRow icon={<Info size={19} />} label="버전 · 업데이트" value={buildInfo().version} onClick={() => setPage('version')} testId="settings-go-version" />
          </SettingsGroup>
        </div>
      )}

      {/* ---------- 앱 모양(테마) ---------- */}
      {page === 'look' && (
      <section className="mt-3" data-testid="app-theme">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="앱 모양">
          {(
            [
              { k: 'simple', label: '심플', desc: '아이보리 · 브라운', bg: '#f8f6f1', fg: '#5e4e44', cov: ['#e3c4be', '#bccedd', '#c4d4bb'] },
              { k: 'cute', label: '귀여운', desc: '크림 · 남색 · 캐릭터', bg: '#f5f3ee', fg: '#2d4a5b', cov: ['#e4e1dc', '#e4e1dc', '#e4e1dc'] },
            ] as const
          ).map((t) => {
            const on = appTheme === t.k
            return (
              <button
                key={t.k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setTheme(t.k)
                  setAppTheme(t.k)
                }}
                data-testid={`app-theme-${t.k}`}
                className={`flex flex-col items-stretch justify-start rounded-2xl border-2 p-2.5 text-left ${on ? 'border-forest' : 'border-neutral-200'}`}
              >
                <span className="flex gap-1 rounded-lg p-2" style={{ background: t.bg }}>
                  {t.cov.map((c, i) => (
                    <span key={i} className="h-8 w-6 rounded-[3px]" style={{ background: c, boxShadow: `inset 0 -3px 0 ${t.fg}` }} />
                  ))}
                </span>
                <b className="mt-1.5 block text-[15px]">{t.label}</b>
                <span className="block text-xs text-neutral-500">{t.desc}</span>
              </button>
            )
          })}
        </div>
      </section>
      )}

      {/* ---------- 화면 색(밝게 · 어둡게) ---------- */}
      {page === 'scheme' && (
      <section className="mt-3" data-testid="app-scheme">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1" role="radiogroup" aria-label="화면 색">
          {(
            [
              ['system', '기기 따라가기'],
              ['light', '밝게'],
              ['dark', '어둡게'],
            ] as [Scheme, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={scheme === k}
              onClick={() => {
                setScheme(k)
                setSchemeState(k)
              }}
              data-testid={`app-scheme-${k}`}
              className={`h-9 rounded-lg text-sm font-semibold ${scheme === k ? 'bg-paper text-ink shadow-sm' : 'text-neutral-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-neutral-500">어둡게 하면 책을 읽는 화면도 어두워져요.</p>
      </section>
      )}

      {/* ---------- 읽기 화면 ---------- */}
      {page === 'read' && (
      <section className="mt-3" data-testid="read-prefs">
        <p className="text-xs text-neutral-500">글자 크기는 읽기 화면 위쪽의 <b>「가」</b> 버튼에서 3단계로 바꿔요.</p>

        <p className="mt-4 text-sm font-semibold">화면 보기 테마</p>
        <p className="mt-0.5 text-xs text-neutral-500">누르면 바로 바뀌어요. 서재가 아니라 <b>책을 읽는 화면</b>의 색이에요.</p>
        <div className="mt-1.5 grid grid-cols-4 gap-2" role="radiogroup" aria-label="화면 보기 테마">
          {(Object.keys(READ_THEMES) as ReadTheme[]).map((k) => {
            const t = READ_THEMES[k]
            const on = read.theme === k
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPrefs({ theme: k })}
                data-testid={`theme-${k}`}
                className={`rounded-xl border-2 px-1 py-2 text-center text-xs font-bold ${on ? 'border-forest' : 'border-neutral-200'}`}
              >
                <span className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-300 text-sm font-bold" style={{ background: t.bg, color: t.fg, filter: t.gray ? 'grayscale(1)' : undefined }}>
                  Aa
                </span>
                {t.label}
              </button>
            )
          })}
        </div>
        {/* 서재에서 설정을 열면 읽는 화면이 안 보이므로, 고른 색을 여기서 바로 보여 준다 */}
        <p className="mt-2 rounded-xl border border-neutral-200 px-3 py-2.5 font-serif text-[15px] leading-relaxed" style={{ background: READ_THEMES[read.theme].bg, color: READ_THEMES[read.theme].fg }} data-testid="theme-sample">
          The quick brown fox jumps over the lazy dog.
        </p>

        <label className="mt-3 flex items-start gap-2.5 text-sm" data-testid="keep-lines-row">
          <input type="checkbox" checked={read.keepLines} onChange={(e) => setPrefs({ keepLines: e.target.checked })} data-testid="keep-lines" className="mt-0.5 h-5 w-5 flex-none accent-forest" />
          <span>
            <b>원본 줄바꿈 유지</b>
            <span className="block text-xs text-neutral-500">재배열 보기에서도 PDF의 줄 나눔을 그대로 두고, 쪽수만 화면에 맞게 나눠요.</span>
          </span>
        </label>
        {read.keepLines && (
          <label className="mt-2.5 flex items-start gap-2.5 pl-7 text-sm" data-testid="fit-lines-row">
            <input type="checkbox" checked={read.fitLines} onChange={(e) => setPrefs({ fitLines: e.target.checked })} data-testid="fit-lines" className="mt-0.5 h-5 w-5 flex-none accent-forest" />
            <span>
              <b>줄이 꺾이지 않게 글자 자동 맞춤</b>
              <span className="block text-xs text-neutral-500">원본의 한 줄이 화면에서 두 줄로 꺾여 들쭉날쭉해지지 않도록, 글자를 줄 길이에 맞춰 (위 크기 이하로) 줄여요. 끄면 정한 크기 그대로 보고 긴 줄은 꺾여요.</span>
            </span>
          </label>
        )}
      </section>
      )}

      {page === 'sound' && (
      <div className="mt-3 rounded-xl bg-paper px-3 py-3">
        <button
          type="button"
          onClick={() => {
            setSound('확인 중…')
            void soundTest().then(setSound)
          }}
          className="rounded-full border border-forest/30 bg-paper px-4 py-2 text-sm font-semibold text-forest active:bg-forest-soft"
        >
          🔊 소리 테스트
        </button>
        <p className="mt-2 text-xs leading-relaxed text-neutral-500">발음이 안 들릴 때 눌러 보세요. 결과가 아래에 나와요.</p>
        {sound && <p className="mt-2 text-sm leading-relaxed" role="status" data-testid="sound-result">{sound}</p>}
      </div>
      )}

      {page === 'ai' && (
      <>
      <p className="mt-2 text-sm leading-relaxed text-neutral-600">
        키를 넣으면 문장 속 <b>문맥에 맞는 한국어 뜻</b>과 <b>자연스러운 문장 해석</b>이 나와요. 키가 없어도 무료 자동번역이 나오지만 정확도가 낮아요.
      </p>
      <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm leading-relaxed text-neutral-600">
        <li>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-semibold text-forest underline">
            Google AI Studio 키 발급
          </a>
          에서 구글 계정으로 로그인
        </li>
        <li>「Create API key」로 키를 만들고 복사</li>
        <li>아래 칸에 붙여넣고 「연결 확인」</li>
      </ol>

      <label className="mt-4 block text-sm font-semibold" htmlFor="gkey">
        API 키
      </label>
      <input
        id="gkey"
        type="password"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        placeholder="AIza…"
        className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
      />
      <label className="mt-3 block text-sm font-semibold" htmlFor="gmodel">
        모델 이름 <span className="font-normal text-neutral-400">(바꿀 일이 없으면 그대로)</span>
      </label>
      <input
        id="gmodel"
        type="text"
        autoCapitalize="off"
        spellCheck={false}
        value={model}
        onChange={(e) => setModel(e.target.value)}
        placeholder={DEFAULT_MODEL}
        className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
      />
      <p className="mt-2 text-xs leading-relaxed text-neutral-400">
        키는 이 기기의 브라우저에만 저장되고, 번역할 때 구글 서버로만 보내져요. 무료 한도(분당 · 하루 횟수)가 있어서 넘으면 잠시 무료 자동번역으로 바뀌어요. 다른 사람과 공유하는 기기에서는 쓰지 마세요.
      </p>

      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={() => void test()} disabled={busy} data-testid="ai-test" className="rounded-xl border border-forest/40 px-4 py-2.5 text-sm font-semibold text-forest active:bg-forest-soft disabled:opacity-60">
          {busy ? '확인 중…' : '연결 확인'}
        </button>
        {init.geminiKey && (
          <button
            type="button"
            onClick={() => {
              setKey('')
              saveSettings({ geminiKey: '', geminiModel: model })
              onSaved()
              setMsg({ ok: true, text: '키를 지웠어요.' })
            }}
            className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-neutral-500"
          >
            키 지우기
          </button>
        )}
      </div>
      <p className="mt-1.5 text-xs text-neutral-500">「연결 확인」은 실제로 AI에 물어봐서 요청 횟수를 써요. 키나 모델을 바꿨을 때만 누르면 돼요.</p>

      {msg && (
        <p className={`mt-3 rounded-xl px-3 py-2 text-sm leading-relaxed ${msg.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`} role="status">
          {msg.text}
        </p>
      )}

      {init.geminiKey && (
        <div className="mt-3 rounded-xl bg-paper px-3 py-2.5 text-xs leading-relaxed text-neutral-600" data-testid="ai-usage">
          <p>
            이 앱이 <b>오늘</b> 보낸 AI 요청: <b className="text-forest">{aiUsageToday()}번</b>
            <span className="text-neutral-400"> (단어를 누를 때마다 1번, 「문장 해석」 · 「연결 확인」도 1번 이상)</span>
          </p>
          <p className="mt-1">
            무료 한도는 <b>키가 아니라 구글 프로젝트 단위로 하루(미국 태평양 시간 자정 기준, 한국은 오후 4~5시쯤)</b>마다 세고, 모델에 따라 하루 20번 안팎으로 작은 경우도 있어요. 같은 프로젝트의 키로 다른 곳에서 쓴 것도 함께 계산돼요. 정확한 한도는{' '}
            <a href="https://ai.google.dev/gemini-api/docs/rate-limits" target="_blank" rel="noreferrer" className="font-semibold text-forest underline">
              구글 한도 안내 문서
            </a>
            에서 볼 수 있어요.
          </p>
          {aiBlockedMinutes() > 0 && (
            <p className="mt-1 text-amber-800">
              {aiBlockedWhy() === 'network' ? '구글 AI의 응답이 없어서' : '한도 오류가 나서'} 약 {aiBlockedMinutes()}분 동안 AI를 쉬고 있어요(무료 번역으로 보여 줘요).{' '}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  clearAiBlock()
                  setMsg({ ok: true, text: '다시 AI를 써 볼게요.' })
                }}
              >
                지금 다시 시도
              </button>
            </p>
          )}
        </div>
      )}
      </>
      )}

      {page === 'sync' && <SyncSection />}

      {page === 'version' && (
      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-forest-soft px-3 py-2" data-testid="build-info">
        <p className="min-w-0 text-xs leading-snug text-neutral-600">
          앱 버전 <b className="text-forest">{buildInfo().version}</b>
          <br />
          {buildInfo().time} 빌드 <span className="text-neutral-400">({buildInfo().id})</span>
        </p>
        <button
          type="button"
          onClick={() => void refreshApp()}
          data-testid="app-refresh"
          className="flex-none rounded-lg border border-forest/40 px-3 py-2 text-xs font-semibold text-forest active:bg-white"
        >
          최신 버전으로 새로고침
        </button>
      </div>
      )}

    </Dialog>
  )
}

import { useState } from 'react'
import { DEFAULT_MODEL, getSettings, saveSettings } from '../lib/settings'
import { testGemini } from '../lib/translate'
import { soundTest } from '../lib/speak'

export default function SettingsDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const init = getSettings()
  const [key, setKey] = useState(init.geminiKey)
  const [model, setModel] = useState(init.geminiModel)
  const [autoSave, setAutoSave] = useState(init.autoSave)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [sound, setSound] = useState('')

  const save = () => {
    const ok = saveSettings({ geminiKey: key, geminiModel: model, autoSave })
    if (!ok) {
      setMsg({ ok: false, text: '이 브라우저가 저장을 막고 있어요(사생활 보호 모드일 수 있어요).' })
      return false
    }
    onSaved()
    return true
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
        saveSettings({ geminiKey: key, geminiModel: r.model, autoSave })
        onSaved()
      }
      setMsg({
        ok: true,
        text: r.switched
          ? `연결됐어요! 처음 모델은 안 돼서 「${r.model}」로 바꿨어요. 이제 단어 뜻과 문장 해석이 AI로 나와요.`
          : '연결됐어요! 이제 단어 뜻과 문장 해석이 AI로 나와요.',
      })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || '확인하지 못했어요.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div className="max-h-[90%] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">설정</h2>

        <label className="mt-4 flex items-start gap-3 rounded-xl bg-paper px-3 py-3">
          <input
            type="checkbox"
            checked={autoSave}
            onChange={(e) => {
              setAutoSave(e.target.checked)
              saveSettings({ geminiKey: getSettings().geminiKey, geminiModel: getSettings().geminiModel, autoSave: e.target.checked })
              onSaved()
            }}
            className="mt-1 h-5 w-5 flex-none accent-[#2f4a3a]"
          />
          <span className="text-sm leading-relaxed">
            <b>누른 단어를 단어장에 자동 저장</b>
            <br />
            <span className="text-neutral-500">끄면 카드의 북마크 버튼을 눌러야 저장돼요.</span>
          </span>
        </label>

        <div className="mt-4 rounded-xl bg-paper px-3 py-3">
          <button
            type="button"
            onClick={() => {
              setSound('확인 중…')
              void soundTest().then(setSound)
            }}
            className="rounded-full border border-forest/30 bg-white px-4 py-2 text-sm font-semibold text-forest active:bg-forest-soft"
          >
            🔊 소리 테스트
          </button>
          <p className="mt-2 text-xs leading-relaxed text-neutral-500">발음이 안 들릴 때 눌러 보세요. 결과가 아래에 나와요.</p>
          {sound && <p className="mt-2 text-sm leading-relaxed" role="status" data-testid="sound-result">{sound}</p>}
        </div>

        <h3 className="mt-5 font-bold text-forest">AI 번역 (Gemini)</h3>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">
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
          <li>아래 칸에 붙여넣고 「저장하고 확인」</li>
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

        {msg && (
          <p className={`mt-3 rounded-xl px-3 py-2 text-sm leading-relaxed ${msg.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`} role="status">
            {msg.text}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-between gap-2">
          <button type="button" onClick={onClose} className="rounded-2xl border border-neutral-200 px-4 py-3 font-semibold">
            닫기
          </button>
          <div className="flex gap-2">
            {init.geminiKey && (
              <button
                type="button"
                onClick={() => {
                  setKey('')
                  saveSettings({ geminiKey: '', geminiModel: model, autoSave })
                  onSaved()
                  setMsg({ ok: true, text: '키를 지웠어요.' })
                }}
                className="rounded-2xl border border-neutral-200 px-4 py-3 font-semibold text-neutral-500"
              >
                키 지우기
              </button>
            )}
            <button
              type="button"
              onClick={() => void test()}
              disabled={busy}
              className="rounded-2xl bg-forest px-4 py-3 font-semibold text-white disabled:opacity-60"
            >
              {busy ? '확인 중…' : '저장하고 확인'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

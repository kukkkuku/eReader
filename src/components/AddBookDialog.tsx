import { useRef, useState } from 'react'
import { extractPdf } from '../lib/pdfText'
import { saveBook, saveFile } from '../lib/db'
import { estimatePages, newId, titleFromFileName } from '../lib/util'

interface Props {
  onClose: () => void
  onAdded: (id: string) => void
}

export default function AddBookDialog({ onClose, onAdded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [error, setError] = useState('')

  const pick = async (file: File) => {
    setError('')
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('PDF 파일만 올릴 수 있어요. (사진은 다음 단계에서 지원할 예정이에요.)')
      return
    }
    setBusy(true)
    try {
      // 폰이 저장 공간을 마음대로 비우지 않도록 요청(허용 여부는 브라우저가 정함)
      void navigator.storage?.persist?.()
      const buf = await file.arrayBuffer()
      // pdf.js는 넘겨받은 바이트를 가져가 버리므로 글자 추출에는 복사본을 쓰고, 원본은 따로 저장한다
      const r = await extractPdf(buf.slice(0), (d, t) => setProgress([d, t]))
      if (r.chars < Math.max(80, r.pageTotal * 20)) {
        setError('글자를 거의 읽지 못했어요. 사진을 찍어 만든 PDF(스캔본)는 아직 지원하지 않아요. 글자를 드래그해서 복사할 수 있는 PDF를 올려 주세요.')
        return
      }
      const now = Date.now()
      const id = newId()
      let hasFile = false
      try {
        await saveFile(id, buf)
        hasFile = true
      } catch {
        /* 저장 공간이 모자라면 원본 없이 글자만 저장(원본 보기는 쓸 수 없음) */
      }
      await saveBook(
        {
          id,
          title: titleFromFileName(file.name),
          cover: r.cover,
          createdAt: now,
          updatedAt: now,
          chars: r.chars,
          pageCount: estimatePages(r.chars),
          pageCountExact: false,
          lastPage: 0,
          lastPara: 0,
          hasFile,
          mode: hasFile ? 'orig' : 'reflow',
        },
        r.paragraphs,
      )
      onAdded(id)
    } catch (e) {
      console.error(e)
      setError('파일을 읽는 중 문제가 생겼어요. 암호가 걸렸거나 깨진 PDF일 수 있어요.')
    } finally {
      setBusy(false)
      setProgress(null)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5" onClick={busy ? undefined : onClose}>
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">책 추가</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-neutral-600">
          글자가 들어 있는 영어 PDF 한 개를 선택하세요.
          <br />
          <span className="text-neutral-400">파일은 이 기기 안에서만 처리하고 어디에도 올리지 않아요. 원본 PDF도 이 기기에 저장해서 원본 모양 그대로 볼 수 있어요.</span>
        </p>

        {busy && (
          <div className="mt-4" role="status">
            <div className="h-2 overflow-hidden rounded-full bg-forest-soft">
              <div
                className="h-full bg-forest transition-all"
                style={{ width: progress ? `${(progress[0] / progress[1]) * 100}%` : '5%' }}
              />
            </div>
            <p className="mt-2 text-sm text-neutral-500">
              {progress ? `글자 읽는 중… ${progress[0]} / ${progress[1]}쪽` : '파일 여는 중…'}
            </p>
          </div>
        )}
        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700">{error}</p>}

        <div className="mt-6 flex justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-2xl border border-neutral-200 px-5 py-3 font-semibold disabled:opacity-40"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white disabled:opacity-60"
          >
            파일 선택
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void pick(f)
          }}
        />
      </div>
    </div>
  )
}

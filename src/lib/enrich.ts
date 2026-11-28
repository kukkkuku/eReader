// 저장한 단어의 내용을 채운다(영어 뜻 · 어원 · 한국어 뜻). 카드에서 저장할 때와 단어장의 「뜻 채우기」가 같이 쓴다.
import { lookupDictionary, lookupEtymology } from './dictionary'
import { translateWordKo, type KoWord } from './translate'
import type { WordRecord } from './types'

export const ENRICH_VERSION = 2

const RANK = { mymemory: 1, wiktionary: 2, builtin: 2, gemini: 3 } as const

/** 한국어 뜻을 합친다. 더 믿을 만한 출처(AI > 번역표 > 자동번역)일 때만 덮어쓴다. */
export function mergeKo(rec: WordRecord, kw: KoWord): WordRecord {
  const cur = rec.koSource ? RANK[rec.koSource] : rec.ko ? 1 : 0
  if (RANK[kw.source] < cur) return rec
  return { ...rec, ko: kw.meaning, pos: kw.pos ?? rec.pos, koOther: kw.other, koSenses: kw.senses ?? rec.koSenses, koSource: kw.source }
}

/** 예전 방식으로 저장된 단어나 비어 있는 부분을 다시 조사해 채운다. 인터넷이 안 되면 있는 것만 채우고 enriched는 올리지 않는다. */
export async function enrichRecord(rec: WordRecord): Promise<WordRecord> {
  // 구동사는 내장 사전의 뜻이 이미 들어 있어 다시 조사하지 않는다(한 단어용 사전이 엉뚱한 뜻으로 덮어쓰지 않게)
  if (rec.phraseWords) return { ...rec, enriched: ENRICH_VERSION }
  let out = { ...rec }
  let complete = true
  let base = rec.word
  try {
    const entry = await lookupDictionary(rec.tapped || rec.word)
    if (entry) {
      base = entry.word
      out = {
        ...out,
        meanings: entry.meanings,
        phonetic: out.phonetic ?? entry.phonetic,
        audio: out.audio ?? entry.audio,
        enDef: out.enDef ?? entry.meanings[0]?.defs[0]?.def,
      }
    }
  } catch {
    complete = false
  }
  try {
    const ety = await lookupEtymology(base)
    if (ety) out.etymology = ety
  } catch {
    complete = false
  }
  try {
    out = mergeKo(out, await translateWordKo(rec.tapped || rec.word, rec.sentence))
  } catch {
    complete = false
  }
  if (complete) out.enriched = ENRICH_VERSION
  return out
}

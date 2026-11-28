/** 문장 안에서 누른 단어만 굵게 */
export default function Sentence({ text, word }: { text: string; word: string }) {
  const i = text.toLowerCase().indexOf(word.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <b className="text-forest">{text.slice(i, i + word.length)}</b>
      {text.slice(i + word.length)}
    </>
  )
}

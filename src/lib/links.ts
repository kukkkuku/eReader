/** 외부 사전 · 발음 사이트로 가는 링크(그 사이트를 열 뿐, 내용을 가져오지 않는다) */
export function dictLinks(word: string): { label: string; sub: string; url: string }[] {
  const w = encodeURIComponent(word.toLowerCase())
  return [
    { label: '네이버', sub: '한국어 뜻', url: `https://en.dict.naver.com/#/search?query=${w}` },
    { label: 'Longman', sub: '영영 · 예문', url: `https://www.ldoceonline.com/dictionary/${w}` },
    { label: 'YouGlish', sub: '실제 발음 영상', url: `https://youglish.com/pronounce/${w}/english` },
    { label: 'Etymonline', sub: '어원', url: `https://www.etymonline.com/word/${w}` },
  ]
}

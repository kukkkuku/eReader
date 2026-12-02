// 같이 보는 영상 · 오디오 주소의 종류(임베드 창 / 영상 파일 / 오디오 파일)와, 기사 페이지에서 영상 · 오디오 파일 주소 찾기.

export type MediaKind = 'video' | 'audio' | 'embed'

export function mediaKind(url: string | undefined): MediaKind {
  if (!url) return 'embed'
  const path = url.split(/[?#]/)[0]
  if (/\.(mp4|m4v|webm|mov)$/i.test(path)) return 'video'
  if (/\.(mp3|m4a|aac|ogg|oga|wav)$/i.test(path)) return 'audio'
  return 'embed'
}

// 영상 파일 주소가 페이지에 있다고 믿을 만한 사이트(아무 사이트의 광고 영상을 붙이지 않도록 한정한다)
const MEDIA_HOSTS = [/(^|\.)voanews\.com$/i]

const FILE = (ext: string) => new RegExp(`https?:\\/\\/[^\\s)\\]"'<>]+\\.(?:${ext})(?:\\?[^\\s)\\]"'<>]*)?`, 'gi')

/** 글 추출 결과(마크다운)에서 영상(mp4 등) 파일 주소를, 없으면 오디오(mp3 등) 파일 주소를 찾는다. 화질은 휴대폰에 가벼운 360p를 먼저 고른다. */
export function pickMedia(raw: string, pageUrl: string): string | undefined {
  let host = ''
  try {
    host = new URL(pageUrl).hostname
  } catch {
    return undefined
  }
  if (!MEDIA_HOSTS.some((re) => re.test(host))) return undefined
  const videos = [...new Set(raw.match(FILE('mp4|m4v|webm')) ?? [])]
  if (videos.length) {
    for (const q of ['360p', '480p', '240p', '720p', '1080p']) {
      const hit = videos.find((v) => v.includes(q))
      if (hit) return hit
    }
    return videos[0]
  }
  return [...new Set(raw.match(FILE('mp3|m4a')) ?? [])][0]
}

// 기사(뉴스) 표지 일러스트. 이미지를 못 가져왔거나 직접 붙여넣은 글일 때 쓴다.
// 실제 매체의 로고는 쓰지 않고, 출처 이름만 글자로 넣는다.

const PALETTES: Record<string, [string, string]> = {
  BBC: ['#b3261e', '#7f1a15'],
  'The Guardian': ['#1b3a7a', '#12274f'],
  CNN: ['#c62828', '#8e1c1c'],
  TIME: ['#d32f2f', '#9a2323'],
  'Breaking News English': ['#2e7d6b', '#1f5a4c'],
  NYT: ['#37474f', '#263238'],
  Reuters: ['#e65100', '#a33a00'],
  AP: ['#c62828', '#8e1c1c'],
  'Washington Post': ['#263238', '#10181c'],
  VOA: ['#1565c0', '#0e4585'],
}
const FALLBACK: [string, string][] = [
  ['#2e6a57', '#1f4a3d'],
  ['#6a4c93', '#4a3468'],
  ['#c26a2a', '#8f4a18'],
  ['#2b6a9e', '#1d4a70'],
  ['#8a5a44', '#5f3c2b'],
]

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

export default function ArticleCover({ source, className = '' }: { source?: string; className?: string }) {
  const name = (source ?? '').trim()
  const label = name ? (name.length > 18 ? `${name.slice(0, 17)}…` : name) : 'NEWS'
  const [c1, c2] = PALETTES[name] ?? FALLBACK[hash(name) % FALLBACK.length]
  const variant = hash(name || 'news') % 3
  const fs = Math.max(6, Math.min(11.5, 72 / (label.length * 0.62)))
  return (
    <svg viewBox="0 0 86 120" role="img" aria-label={name ? `${name} 기사` : '기사'} className={className} data-testid="article-cover" preserveAspectRatio="xMidYMid slice">
      <rect width="86" height="120" fill="#f6f1e7" />
      {/* 제호 */}
      <rect width="86" height="24" fill={c1} />
      <rect y="24" width="86" height="2.5" fill={c2} />
      <text x="43" y="16" textAnchor="middle" fontSize={fs} fontWeight="800" fill="#fff" fontFamily="Georgia, 'Times New Roman', serif" letterSpacing="0.3">
        {label}
      </text>
      {/* 사진 자리: 그림 3가지 중 하나 */}
      <rect x="7" y="33" width="72" height="44" rx="2" fill="#dfe8ee" />
      {variant === 0 && (
        <g>
          <circle cx="62" cy="46" r="6" fill="#f3c969" />
          <path d="M7 77 L28 52 L42 66 L54 56 L79 77 Z" fill={c1} opacity="0.85" />
          <path d="M7 77 L22 63 L34 77 Z" fill={c2} opacity="0.9" />
        </g>
      )}
      {variant === 1 && (
        <g fill={c1}>
          <rect x="12" y="55" width="9" height="22" opacity="0.8" />
          <rect x="23" y="45" width="11" height="32" />
          <rect x="36" y="52" width="8" height="25" opacity="0.7" />
          <rect x="46" y="40" width="12" height="37" fill={c2} />
          <rect x="60" y="50" width="10" height="27" opacity="0.85" />
          <circle cx="68" cy="40" r="4" fill="#f3c969" />
        </g>
      )}
      {variant === 2 && (
        <g fill="none" stroke={c1} strokeWidth="1.6">
          <circle cx="43" cy="55" r="17" fill="#fff" opacity="0.7" />
          <ellipse cx="43" cy="55" rx="7" ry="17" />
          <path d="M26 55 H60 M29 46 H57 M29 64 H57" />
        </g>
      )}
      {/* 기사 글줄 */}
      <rect x="7" y="83" width="72" height="4" rx="1" fill="#2b2b2b" opacity="0.8" />
      <rect x="7" y="90" width="52" height="4" rx="1" fill="#2b2b2b" opacity="0.8" />
      {[100, 105.5, 111].map((y, i) => (
        <rect key={y} x="7" y={y} width={i === 2 ? 40 : 72} height="2.4" rx="1" fill="#9a958a" />
      ))}
    </svg>
  )
}

// 서재 카드의 기본 표지(그림이 없을 때): 폴더 캐릭터와 같은 일러스트 느낌.
// 기사는 「NEWS」 신문 친구, 책은 「BOOK」 책 친구. 굵은 갈색 선 + 파스텔 + 얼굴 · 다리.
import { Face, INK } from './FolderChar'

const BG = '#e4e1dc'
const sw = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

function Frame({ label, className, testId, children }: { label: string; className: string; testId: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 86 120" role="img" aria-label={label} className={className} data-testid={testId} preserveAspectRatio="xMidYMid slice">
      <rect width="86" height="120" fill={BG} />
      <ellipse cx="43" cy="108" rx="22" ry="3" fill="#000" opacity="0.08" />
      {children}
    </svg>
  )
}

/** 기사 기본 표지: 접힌 모서리 신문 친구 */
export default function ArticleCover({ className = '' }: { className?: string }) {
  return (
    <Frame label="기사" className={className} testId="article-cover">
      {/* 다리 */}
      <path d="M32 90 V106 H39 M54 90 V106 H61" fill="none" {...sw} />
      {/* 뒤에 겹친 신문 */}
      <path d="M17 22 H62 a3 3 0 0 1 3 3 V88 H17 Z" fill="#cfc8bd" {...sw} />
      {/* 앞 신문 */}
      <path d="M13 17 H48 L66 35 V86 a3 3 0 0 1 -3 3 H16 a3 3 0 0 1 -3 -3 V20 a3 3 0 0 1 3 -3 Z" fill="#fff7e8" {...sw} />
      <path d="M48 17 L66 35 H53 a5 5 0 0 1 -5 -5 Z" fill="#f4c698" {...sw} />
      <text x="17" y="33" fontSize="15" fontWeight="800" fill={INK} fontFamily="'Arial Black', 'Helvetica Neue', Arial, sans-serif" textLength="27" lengthAdjust="spacingAndGlyphs">
        NEWS
      </text>
      <path d="M17 40 H61" fill="none" {...sw} strokeWidth={2} />
      <Face cx={39.5} cy={57} mood={1} scale={0.8} />
      <path d="M17 76 H61 M17 82 H48" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </Frame>
  )
}

/** 책 기본 표지(첫 쪽 그림이 없을 때): 책 친구 */
export function BookPlaceholder({ className = '' }: { className?: string }) {
  return (
    <Frame label="책" className={className} testId="book-placeholder">
      <path d="M32 90 V106 H39 M54 90 V106 H61" fill="none" {...sw} />
      {/* 책장 옆면 */}
      <path d="M20 16 H66 a3 3 0 0 1 3 3 V88 a3 3 0 0 1 -3 3 H20 Z" fill="#fff7e8" {...sw} />
      <path d="M24 91 H66 a3 3 0 0 0 3 -3" fill="none" stroke={INK} strokeWidth="1.6" opacity="0.6" />
      {/* 표지 */}
      <rect x="15" y="12" width="48" height="76" rx="3.5" fill="#86b8e2" {...sw} />
      <path d="M23 12 V88" fill="none" {...sw} strokeWidth={2.2} />
      <text x="27" y="30" fontSize="13" fontWeight="800" fill="#fff" stroke={INK} strokeWidth="0.9" paintOrder="stroke" fontFamily="'Arial Black', 'Helvetica Neue', Arial, sans-serif" textLength="32" lengthAdjust="spacingAndGlyphs">
        BOOK
      </text>
      <Face cx={41} cy={55} mood={0} scale={0.64} />
      <path d="M29 76 H57" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </Frame>
  )
}

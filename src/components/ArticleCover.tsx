// 서재 카드의 기본 표지(그림이 없을 때): 베이지 바탕 + 회색 선 그림.
// 기사는 「NEWS」 신문, 책은 「BOOK」 책. 두 그림은 같은 색 · 같은 선 굵기로 맞춰 한 세트처럼 보이게 한다.

const BG = '#e6ded8'
const LINE = '#a39d96'
const PAPER = '#f2f2f2'
const BACK = '#d6cfc8'
const SW = 2.2

function Frame({ label, className, testId, children }: { label: string; className: string; testId: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 86 120" role="img" aria-label={label} className={className} data-testid={testId} preserveAspectRatio="xMidYMid slice">
      <rect width="86" height="120" fill={BG} />
      {children}
    </svg>
  )
}

const title = (text: string) => (
  <text x="4" y="22" fontSize="20" fontWeight="300" fill="none" stroke={LINE} strokeWidth="1.1" fontFamily="'Arial Narrow', 'Helvetica Neue', Arial, sans-serif" textLength="38" lengthAdjust="spacingAndGlyphs">
    {text}
  </text>
)

/** 기사 기본 표지: 접힌 모서리가 있는 신문 */
export default function ArticleCover({ className = '' }: { className?: string }) {
  return (
    <Frame label="기사" className={className} testId="article-cover">
      <g transform="translate(10.5 22) scale(1)" strokeLinejoin="round" strokeLinecap="round">
        {/* 뒤에 겹친 신문 */}
        <path d="M8 -4 H48 a4 4 0 0 1 4 4 V70 a4 4 0 0 1 -4 4" transform="translate(7 -1)" fill={BACK} stroke={LINE} strokeWidth={SW} />
        <path d="M6 -2 H46 a4 4 0 0 1 4 4 V72 a4 4 0 0 1 -4 4" transform="translate(5 -1)" fill="#fff" stroke={LINE} strokeWidth={SW} />
        {/* 앞 신문 */}
        <path d="M4 0 H42 L56 14 V74 a4 4 0 0 1 -4 4 H4 a4 4 0 0 1 -4 -4 V4 a4 4 0 0 1 4 -4 Z" fill={PAPER} stroke={LINE} strokeWidth={SW} />
        {/* 접힌 모서리 */}
        <path d="M42 0 L56 14 H46 a4 4 0 0 1 -4 -4 Z" fill="#dcdcdc" stroke={LINE} strokeWidth={SW} />
        {title('NEWS')}
        <g fill="none" stroke={LINE} strokeWidth="1.6">
          <path d="M4 27 H52 M4 33 H52" />
          <rect x="4" y="38" width="16" height="14" />
          <path d="M24 39 H52 M24 44 H52 M24 49 H52" />
          <path d="M4 58 H52 M4 63 H52" />
          <rect x="4" y="67" width="14" height="7" />
          <rect x="20" y="67" width="4" height="7" />
          <path d="M28 68 H52 M28 73 H52" />
        </g>
      </g>
    </Frame>
  )
}

/** 책 기본 표지(첫 쪽 그림이 없을 때): 같은 선 그림 모양의 책 */
export function BookPlaceholder({ className = '' }: { className?: string }) {
  return (
    <Frame label="책" className={className} testId="book-placeholder">
      <g transform="translate(12 22) scale(1)" strokeLinejoin="round" strokeLinecap="round">
        {/* 옆으로 보이는 책장 */}
        <path d="M6 -3 H46 a4 4 0 0 1 4 4 V71 a4 4 0 0 1 -4 4 H6" transform="translate(8 0)" fill={BACK} stroke={LINE} strokeWidth={SW} />
        <path d="M6 -1.5 H46 a4 4 0 0 1 4 4 V73 a4 4 0 0 1 -4 4 H6" transform="translate(5 -0.5)" fill="#fff" stroke={LINE} strokeWidth={SW} />
        {/* 표지 */}
        <rect x="0" y="0" width="52" height="76" rx="4" fill={PAPER} stroke={LINE} strokeWidth={SW} />
        <path d="M9 0 V76" stroke={LINE} strokeWidth="1.6" fill="none" />
        <text x="14" y="22" fontSize="17" fontWeight="300" fill="none" stroke={LINE} strokeWidth="1" fontFamily="'Arial Narrow', 'Helvetica Neue', Arial, sans-serif" textLength="32" lengthAdjust="spacingAndGlyphs">
          BOOK
        </text>
        <g fill="none" stroke={LINE} strokeWidth="1.6">
          <path d="M14 28 H46" />
          <rect x="14" y="34" width="32" height="22" />
          <path d="M14 63 H46 M14 68 H36" />
        </g>
      </g>
    </Frame>
  )
}

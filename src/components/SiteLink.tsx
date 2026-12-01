import { ExternalLink } from 'lucide-react'

/** 「글 보기」 아래에 두는 작은 링크: 그 사이트(첫 화면)를 새 창으로 바로 연다 */
export default function SiteLink({ url, className = '' }: { url: string; className?: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      data-testid="site-link"
      className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-500 underline-offset-2 active:bg-neutral-100 ${className}`}
    >
      <ExternalLink size={12} />
      사이트 열기
    </a>
  )
}

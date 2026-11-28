// 앱 안에서 띄우는 확인 창. 브라우저 기본 confirm()은 아이폰의 앱 안 브라우저 · 홈 화면 앱 등에서
// 창이 안 뜨고 곧바로 「취소」로 처리되는 경우가 있어(삭제가 안 되는 증상) 직접 그린 창을 쓴다.
export interface ConfirmRequest {
  message: string
  okLabel: string
  resolve: (ok: boolean) => void
}

let listener: ((r: ConfirmRequest) => void) | null = null

export function setConfirmListener(fn: ((r: ConfirmRequest) => void) | null): void {
  listener = fn
}

/** 확인 창을 띄우고 「확인」이면 true. 창을 그릴 곳이 아직 없으면 기본 confirm()으로 대신한다. */
export function askConfirm(message: string, okLabel = '지우기'): Promise<boolean> {
  return new Promise((resolve) => {
    if (!listener) return resolve(window.confirm(message))
    listener({ message, okLabel, resolve })
  })
}

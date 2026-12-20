import React from 'react'
import ReactDOM from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { initSpeech } from './lib/speak'
import { applyTheme, getTheme, startScheme } from './lib/theme'
import { isNative } from './lib/nativeBridge'
import './index.css'

// 아이폰 앱(ios/)은 화면 파일이 앱 안에 들어 있어 서비스 워커가 필요 없다
if (!isNative()) registerSW({
  immediate: true,
  // 홈 화면 앱은 다시 열어도 새로 불러오지 않을 때가 많아서, 앱으로 돌아올 때마다 · 30분마다 새 버전이 있는지 확인한다
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => void reg.update().catch(() => {})
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    window.setInterval(check, 30 * 60 * 1000)
  },
})
initSpeech()
applyTheme(getTheme())
startScheme()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

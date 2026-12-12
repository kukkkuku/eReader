import React from 'react'
import ReactDOM from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { initSpeech } from './lib/speak'
import { applyTheme, getTheme } from './lib/theme'
import './index.css'

registerSW({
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

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

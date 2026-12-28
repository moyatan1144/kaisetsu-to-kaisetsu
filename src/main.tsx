import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { registerSW } from './lib/pwa';
import { ENTRY } from './firebase';
import 'katex/dist/katex.min.css';
import './styles.css';

// 教室用・管理者用の入口：ホーム画面に追加したときにそのページが開くように、名前と開くページを分ける
if (ENTRY !== 'student') {
  const label = ENTRY === 'owner' ? '管理者' : '教室';
  document.title = `解説の解説（${label}）`;
  document.querySelector('link[rel=manifest]')?.setAttribute('href', `/manifest-${ENTRY}.webmanifest`);
  document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', `解説の解説 ${label}`);
}

registerSW();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

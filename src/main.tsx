import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { recoverFromStaleApp } from './ui/recover';

// Clickjacking guard: GitHub Pages can't send the frame-ancestors header, so
// refuse to run inside another site's frame.
if (window.top !== window.self) {
  document.body.textContent = 'FAU BD Cricketers cannot be shown inside another website.';
} else {
  // A screen's script file is missing (the phone is running an old copy of the
  // app after an update): load the new copy instead of leaving a blank page.
  window.addEventListener('vite:preloadError', (e) => {
    if (recoverFromStaleApp()) e.preventDefault();
  });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

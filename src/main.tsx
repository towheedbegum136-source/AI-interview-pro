import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register service worker for home screen installation & offline shell support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore registration failures in restricted browser environments
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);

import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {registerPWA} from './utils/pwaRegister';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    try {
      const reloadKey = 'felow_chunk_reload_once';
      if (!window.sessionStorage.getItem(reloadKey)) {
        window.sessionStorage.setItem(reloadKey, '1');
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

registerPWA();

createRoot(document.getElementById('root')!).render(<App />);

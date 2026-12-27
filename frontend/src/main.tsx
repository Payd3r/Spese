import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './contexts/AuthContext';
import App from './app/App';
import './styles/tokens.css';
import './styles/base.css';
import './ui/ui.css';
import './native/native.css';
import './styles/desktop.css';
import { installTheme } from './native/theme';
import { installGestures } from './native/gestures';
import { installHistory } from './native/history';
import { installKeyboard } from './native/keyboard';
import { initPwa } from './app/pwa';

installTheme();
installHistory();
installGestures();
installKeyboard();
initPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);

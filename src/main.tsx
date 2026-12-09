import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import { registerSW } from 'virtual:pwa-register';
import { isNativeAndroid } from './lib/nativeAndroid';
import App from './App';
import './index.css';

// Register offline PWA service worker only in web browser mode (Capacitor bundles assets locally)
if (!isNativeAndroid()) {
  registerSW({ immediate: true });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

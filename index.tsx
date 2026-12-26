import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { registerGameUpdates } from './game/registerGameUpdates';
import { wakeMultiplayerServerOnVisit } from './game/systems/ServerWakeup';
import { installBackButton } from './game/systems/BackButton';

const isPreviewHost =
  typeof location !== 'undefined' &&
  /(-git-.*\.vercel\.app|^deploy-preview-.*--.*\.netlify\.app)$/i.test(location.hostname);

if (!isPreviewHost) {
  let started = false;
  const startSW = () => {
    if (started) return;
    started = true;
    registerGameUpdates();
  };
  const onScene = (e: Event) => {
    if ((e as CustomEvent).detail) {
      window.removeEventListener('scene-changed', onScene);
      startSW();
    }
  };
  window.addEventListener('scene-changed', onScene);
  window.setTimeout(startSW, 6000);
}
wakeMultiplayerServerOnVisit();
installBackButton();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  // StrictMode is temporarily disabled to prevent double-initialization of Phaser in dev mode
  // which can cause context loss or duplicate canvases if not handled perfectly.
  // <React.StrictMode>
    <App />
  // </React.StrictMode>
);
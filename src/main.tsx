import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerServiceWorker } from './lib/notify';
import './index.css';
import { isDemo } from './lib/demo';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (isDemo) void import('./demo/overlay'); // caption pill + recording helpers, demo only
else void registerServiceWorker();

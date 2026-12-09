import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { seedIfNeeded } from './lib/seed';
import { completeLichessConnect } from './lib/lichessAuth';

seedIfNeeded();
void completeLichessConnect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

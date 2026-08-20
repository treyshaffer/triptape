import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import Sandbox from './Sandbox';

createRoot(document.getElementById('sandbox-root')!).render(
  <StrictMode>
    <Sandbox />
  </StrictMode>,
);

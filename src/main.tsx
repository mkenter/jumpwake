import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AtlasShell } from './components/AtlasShell';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from './data/starterAtlas';

import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The application root element is missing.');
}

createRoot(rootElement).render(
  <StrictMode>
    <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />
  </StrictMode>,
);

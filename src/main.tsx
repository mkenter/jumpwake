import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AtlasShell } from './components/AtlasShell';
import { createGeneratedAtlas } from './data/generatedAtlas';

import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The application root element is missing.');
}

const opening = createGeneratedAtlas(crypto.randomUUID());

createRoot(rootElement).render(
  <StrictMode>
    <AtlasShell knowledge={opening.knowledge} context={opening.context} />
  </StrictMode>,
);

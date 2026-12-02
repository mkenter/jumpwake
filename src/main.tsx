import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AtlasShell } from './components/AtlasShell';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from './data/starterAtlas';
import { projectAtlas } from './engine/atlas';

const view = projectAtlas(STARTER_KNOWLEDGE, STARTER_CONTEXT);
import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The application root element is missing.');
}

createRoot(rootElement).render(
  <StrictMode>
    {window.location.pathname === '/planner' ||
    new URLSearchParams(window.location.search).has('passage') ? (
      <App />
    ) : (
      <AtlasShell
        view={view}
        initialLocation={STARTER_CONTEXT.initialLocation}
      />
    )}
  </StrictMode>,
);

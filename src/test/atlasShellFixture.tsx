import { createRoot } from 'react-dom/client';
import { AtlasShell } from '../components/AtlasShell';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from '../data/starterAtlas';
import '../styles/global.css';

createRoot(document.getElementById('root')!).render(
  <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
);

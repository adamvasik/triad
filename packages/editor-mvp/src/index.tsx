import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import './lib/ui/ui.css';
import EditorApp from './pages/EditorApp';

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <React.StrictMode>
    <EditorApp />
  </React.StrictMode>
);
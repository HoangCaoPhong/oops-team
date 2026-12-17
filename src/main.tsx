import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import './styles.css';
import App from './App';

// `npm run build:preview` makes a self-contained copy for sandboxed previews, where the URL can't carry routes.
const preview = import.meta.env.VITE_ROUTER === 'memory';

const root = document.getElementById('root');
if (!root) throw new Error('Không tìm thấy phần tử gốc của ứng dụng.');
createRoot(root).render(
  <StrictMode>
    {/* The URL drives controlled filters, so route changes must update them synchronously. */}
    {preview ? (
      <MemoryRouter useTransitions={false}>
        <App />
      </MemoryRouter>
    ) : (
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    )}
  </StrictMode>,
);

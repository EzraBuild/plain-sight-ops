import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { MockApiUnavailable } from '@/app/MockApiUnavailable';
import '@/styles/index.css';

async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_ENABLE_MOCKS === 'false') return;
  const { startMockApi } = await import('@/mocks/browser');
  await startMockApi();
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
const root = createRoot(container);

enableMocking().then(
  () =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  () => root.render(<MockApiUnavailable />),
);

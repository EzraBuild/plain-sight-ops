import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { MockApiUnavailable } from '@/app/MockApiUnavailable';
import { AppProviders } from '@/app/providers';
import { syncOnlineStatusAtStartup } from '@/lib/online';
import '@/styles/index.css';

async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_ENABLE_MOCKS === 'false') return;
  const { startMockApi } = await import('@/mocks/browser');
  await startMockApi();
}

syncOnlineStatusAtStartup();

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');
const root = createRoot(container);

enableMocking().then(
  () =>
    root.render(
      <StrictMode>
        <AppProviders>
          <App />
        </AppProviders>
      </StrictMode>,
    ),
  () => root.render(<MockApiUnavailable />),
);

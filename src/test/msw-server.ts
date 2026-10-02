import { setupServer } from 'msw/node';
import { handlers } from '@/mocks/handlers';

/** Node-side MSW server: the same handlers the browser uses, no service worker. */
export const server = setupServer(...handlers);

import type { UserSummary } from '@/api/schemas';

/** Authentication is out of scope, so the signed-in user is fixed. */
export const CURRENT_USER: UserSummary = {
  id: 'usr-current',
  name: 'Current User',
  email: 'current.user@example.com',
};

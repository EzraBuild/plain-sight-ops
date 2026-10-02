import { useQuery } from '@tanstack/react-query';
import { fetchServices, fetchUsers } from '@/api/endpoints';

/** Users and services rarely change, so they stay fresh much longer than incidents. */
const REFERENCE_STALE_TIME = 5 * 60_000;

export const referenceKeys = {
  users: ['users'] as const,
  services: ['services'] as const,
};

export function useUsers() {
  return useQuery({
    queryKey: referenceKeys.users,
    queryFn: ({ signal }) => fetchUsers(signal),
    staleTime: REFERENCE_STALE_TIME,
  });
}

export function useServices() {
  return useQuery({
    queryKey: referenceKeys.services,
    queryFn: ({ signal }) => fetchServices(signal),
    staleTime: REFERENCE_STALE_TIME,
  });
}

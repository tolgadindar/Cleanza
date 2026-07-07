'use client';

import {
  useEffect,
  useQuery,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useAdminAccess } from '../components/AdminAccessProvider';
import {
  canRunAdminDashboardQueries,
  logDashboardQuerySkipped,
  logDashboardQueryStarted,
} from '../lib/adminAccess';

export function useAdminQuery<
  TQueryFnData = unknown,
  TError = unknown,
  TData = TQueryFnData,
>(
  options: UseQueryOptions<TQueryFnData, TError, TData>,
): UseQueryResult<TData, TError> {
  const access = useAdminAccess();
  const canRun = canRunAdminDashboardQueries(access) && (options.enabled ?? true);
  const { queryFn, ...rest } = options;

  useEffect(() => {
    if (access.status === 'loading' && (options.enabled ?? true)) {
      logDashboardQuerySkipped(options.queryKey);
    }
  }, [access.status, options.enabled, options.queryKey]);

  return useQuery({
    ...rest,
    enabled: canRun,
    queryFn: queryFn
      ? async (ctx) => {
          if (access.uid) {
            logDashboardQueryStarted(options.queryKey, access.uid);
          }
          return queryFn(ctx);
        }
      : undefined,
  });
}

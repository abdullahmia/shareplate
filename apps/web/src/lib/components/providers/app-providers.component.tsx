'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useIdleTimeout } from '@/lib/hooks/use-idle-timeout.hook';
import { Toaster } from '@/lib/ui/sonner.ui';

function IdleTimeoutWatcher() {
  useIdleTimeout();
  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(() => createQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <IdleTimeoutWatcher />
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}

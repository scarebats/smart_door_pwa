'use client';

import React, { useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';
import { useIsMounted } from '@/hooks/useMounted';

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export const OfflineIndicator: React.FC = () => {
  const isMounted = useIsMounted();
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  if (!isMounted || isOnline) return null;

  return (
    <aside
      aria-label="Status Jaringan"
      className="fixed bottom-3 left-3 right-3 sm:right-auto z-50 flex items-center justify-center gap-2 rounded-xl bg-neutral-900 text-white px-4 py-2.5 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 text-amber-400" />
      <span>Sedang offline — menggunakan cache lokal PWA</span>
    </aside>
  );
};

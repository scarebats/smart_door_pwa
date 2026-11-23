'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

/**
 * Hook idiomatik React 18/19 untuk mendeteksi apakah komponen telah terpasang di browser.
 * Mengembalikan false di server (SSR) dan true di client setelah hidrasi tanpa memicu
 * cascading renders atau peringatan lint react-hooks/set-state-in-effect.
 */
export function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

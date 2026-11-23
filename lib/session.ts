import { useSyncExternalStore } from 'react';
import { UserSession, UserRole } from './types';

// Durasi sesi 2 minggu (14 hari) sesuai spesifikasi
export const SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_STORAGE_KEY = 'smart_door_user_session';
const SESSION_CHANGE_EVENT = 'smart_door_session_change';

function emitSessionChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
  }
}

/**
 * Simpan sesi login pengguna ke localStorage dengan batas kedaluwarsa 2 minggu
 */
export function saveUserSession(user: {
  id: string;
  username: string;
  fullName?: string;
  email?: string;
  role: UserRole;
}): UserSession {
  const now = Date.now();
  const session: UserSession = {
    userId: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    email: user.email || '',
    role: user.role,
    loginAt: now,
    expiresAt: now + SESSION_DURATION_MS,
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    emitSessionChange();
  }
  return session;
}

/**
 * Dapatkan sesi aktif pengguna.
 * Jika waktu saat ini melebihi 2 minggu (expiresAt), sesi otomatis dihapus dan mengembalikan null.
 */
export function getUserSession(): { session: UserSession | null; wasExpired: boolean } {
  if (typeof window === 'undefined') {
    return { session: null, wasExpired: false };
  }

  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) {
    return { session: null, wasExpired: false };
  }

  try {
    const session = JSON.parse(raw) as UserSession;
    const now = Date.now();

    // Validasi masa aktif 2 minggu
    if (now >= session.expiresAt) {
      // Sesi telah habis, bersihkan penyimpanan
      localStorage.removeItem(SESSION_STORAGE_KEY);
      emitSessionChange();
      return { session: null, wasExpired: true };
    }

    return { session, wasExpired: false };
  } catch (error) {
    console.error('Gagal membaca sesi pengguna:', error);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    emitSessionChange();
    return { session: null, wasExpired: false };
  }
}

/**
 * Hapus sesi pengguna (Logout)
 */
export function clearUserSession(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    emitSessionChange();
  }
}

/**
 * Hook reaktif untuk membaca sesi pengguna dengan sinkronisasi useSyncExternalStore
 */
export function useUserSessionStore(): { session: UserSession | null; wasExpired: boolean } {
  const rawState = useSyncExternalStore(
    (callback) => {
      window.addEventListener(SESSION_CHANGE_EVENT, callback);
      window.addEventListener('storage', callback);
      return () => {
        window.removeEventListener(SESSION_CHANGE_EVENT, callback);
        window.removeEventListener('storage', callback);
      };
    },
    () => {
      const { session, wasExpired } = getUserSession();
      return JSON.stringify({ session, wasExpired });
    },
    () => JSON.stringify({ session: null, wasExpired: false })
  );

  return JSON.parse(rawState);
}

/**
 * Format sisa waktu sesi dalam hitungan hari dan jam
 */
export function formatSessionRemaining(expiresAt: number): string {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'Kedaluwarsa';

  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 1000 * 60));

  if (days > 0) {
    return `${days} hari ${hours} jam`;
  }
  const minutes = Math.floor((diff % (60 * 1000 * 60)) / (60 * 1000));
  return `${hours} jam ${minutes} menit`;
}

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase';
import { DoorState, LockStatus, ActivityLog, UserSession, UserRole, UserAccount } from './types';
import { hashPassword } from './crypto-utils';

export const DOOR_DOC_ID = 'smart-door-1';

// Retensi log aktivitas: 1 bulan (30 hari dalam milidetik)
export const LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Menghitung apakah sebuah log aktivitas sudah melewati batas 1 bulan (30 hari)
 */
export function isActivityLogExpired(log: ActivityLog, nowMs: number = Date.now()): boolean {
  if (typeof log.expiresAtMs === 'number') {
    return nowMs >= log.expiresAtMs;
  }
  const createdMs = new Date(log.timestamp).getTime();
  if (Number.isNaN(createdMs)) return false;
  return nowMs - createdMs >= LOG_RETENTION_MS;
}

/**
 * Menghapus log aktivitas yang sudah berumur >= 1 bulan secara otomatis dari Firestore
 */
export async function cleanupExpiredActivityLogs(): Promise<number> {
  try {
    const logsColRef = collection(db, 'activity_logs');
    const snapshot = await getDocs(logsColRef);
    const now = Date.now();
    const expiredIds: string[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as ActivityLog;
      if (isActivityLogExpired(data, now)) {
        expiredIds.push(docSnap.id);
      }
    });

    if (expiredIds.length === 0) return 0;

    // Hapus dalam batch (maks 450 per batch)
    const batch = writeBatch(db);
    expiredIds.slice(0, 450).forEach((id) => {
      batch.delete(doc(db, 'activity_logs', id));
    });
    await batch.commit();

    return expiredIds.length;
  } catch (error) {
    console.warn('Pembersihan log kadaluarsa dilewati:', error);
    return 0;
  }
}

/**
 * Inisialisasi data awal (Bootstrap) jika database Firebase masih kosong
 */
export async function seedInitialDataIfEmpty(): Promise<void> {
  try {
    // 1. Cek atau inisialisasi dokumen status pintu IoT (tanpa batteryLevel dan wifiRssi)
    const doorDocRef = doc(db, 'door_state', DOOR_DOC_ID);
    const doorSnap = await getDoc(doorDocRef);

    if (!doorSnap.exists()) {
      const initialDoor: DoorState = {
        id: DOOR_DOC_ID,
        status: 'LOCKED',
        doorSensor: 'CLOSED',
        lastAction: 'LOCK',
        lastActionBy: 'System Setup',
        lastActionRole: 'system',
        updatedAt: new Date().toISOString(),
        mqttTopic: 'smartdoor/device01/command',
      };
      await setDoc(doorDocRef, initialDoor);
    }

    // 2. Cek atau buat akun default admin dan user sesuai spesifikasi
    const usersColRef = collection(db, 'users');
    const usersSnap = await getDocs(usersColRef);

    if (usersSnap.empty) {
      const adminPassHash = await hashPassword('admin123');
      const userPassHash = await hashPassword('user123');

      const defaultAdmin: UserAccount = {
        id: 'user_admin_default',
        username: 'admin',
        fullName: 'admin',
        email: 'admin@smartdoor.local',
        role: 'admin',
        passwordHash: adminPassHash,
        createdAt: new Date().toISOString(),
        status: 'active',
      };

      const defaultUser: UserAccount = {
        id: 'user_standard_default',
        username: 'user',
        fullName: 'user',
        email: 'user@smartdoor.local',
        role: 'user',
        passwordHash: userPassHash,
        createdAt: new Date().toISOString(),
        status: 'active',
      };

      await setDoc(doc(db, 'users', defaultAdmin.id), defaultAdmin);
      await setDoc(doc(db, 'users', defaultUser.id), defaultUser);
    }

    // 3. Jalankan pembersihan otomatis log yang sudah melewati 1 bulan
    await cleanupExpiredActivityLogs();
  } catch (error) {
    console.warn('Inisialisasi data Firestore (non-fatal jika offline):', error);
  }
}

/**
 * Subscribe status pintu secara realtime via Firestore snapshot
 */
export function subscribeDoorState(
  onUpdate: (state: DoorState) => void,
  onError?: (error: Error) => void
): () => void {
  const doorDocRef = doc(db, 'door_state', DOOR_DOC_ID);

  const unsubscribe = onSnapshot(
    doorDocRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const raw = snapshot.data() as Record<string, unknown>;
        onUpdate({
          id: (raw.id as string) || DOOR_DOC_ID,
          status: (raw.status as LockStatus) || 'LOCKED',
          doorSensor: (raw.doorSensor as DoorState['doorSensor']) || 'CLOSED',
          lastAction: (raw.lastAction as DoorState['lastAction']) || 'LOCK',
          lastActionBy: (raw.lastActionBy as string) || 'System',
          lastActionRole: (raw.lastActionRole as DoorState['lastActionRole']) || 'system',
          updatedAt: (raw.updatedAt as string) || new Date().toISOString(),
          mqttTopic: (raw.mqttTopic as string) || 'smartdoor/device01/command',
        });
      } else {
        const fallback: DoorState = {
          id: DOOR_DOC_ID,
          status: 'LOCKED',
          doorSensor: 'CLOSED',
          lastAction: 'LOCK',
          lastActionBy: 'System',
          lastActionRole: 'system',
          updatedAt: new Date().toISOString(),
          mqttTopic: 'smartdoor/device01/command',
        };
        onUpdate(fallback);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `door_state/${DOOR_DOC_ID}`);
      } catch (e) {
        if (onError) onError(e as Error);
      }
    }
  );

  return unsubscribe;
}

/**
 * Kirim perintah Buka / Kunci Pintu (Remote IoT)
 * Mengupdate Firestore & mencatat Activity Log dengan masa retensi 1 bulan
 */
export async function toggleDoorLock(
  targetStatus: LockStatus,
  session: UserSession
): Promise<{ success: boolean; message: string }> {
  try {
    const doorDocRef = doc(db, 'door_state', DOOR_DOC_ID);
    const actionName = targetStatus === 'UNLOCKED' ? 'UNLOCK' : 'LOCK';
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    const updatePayload = {
      id: DOOR_DOC_ID,
      status: targetStatus,
      lastAction: actionName,
      lastActionBy: session.fullName || session.username,
      lastActionRole: session.role,
      updatedAt: nowIso,
      doorSensor: targetStatus === 'UNLOCKED' ? 'OPEN' : 'CLOSED',
      mqttTopic: 'smartdoor/device01/command',
    };

    // Menggunakan setDoc agar skema bersih tanpa field sisa lama (batteryLevel/wifiRssi)
    await setDoc(doorDocRef, updatePayload);

    // Catat log aktivitas ke Firestore dengan batas retensi 1 bulan (30 hari)
    const logColRef = collection(db, 'activity_logs');
    const newLogRef = doc(logColRef);
    const expiresAtMs = now + LOG_RETENTION_MS;
    const logData: ActivityLog = {
      id: newLogRef.id,
      action: targetStatus === 'UNLOCKED' ? 'UNLOCK_DOOR' : 'LOCK_DOOR',
      actorId: session.userId,
      actorName: session.fullName || session.username,
      actorRole: session.role,
      details: `${session.role.toUpperCase()} ${session.username} mengirim perintah ${actionName} ke Smart Door.`,
      timestamp: nowIso,
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
    };
    await setDoc(newLogRef, logData);

    return {
      success: true,
      message: `Pintu berhasil di-${targetStatus === 'UNLOCKED' ? 'BUKA' : 'KUNCI'} via perintah IoT.`,
    };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, `door_state/${DOOR_DOC_ID}`);
    } catch (e) {
      throw e;
    }
    return { success: false, message: 'Gagal mengubah status pintu.' };
  }
}

/**
 * Tambah catatan aktivitas umum (Login/Logout/Manajemen Akun) dengan masa retensi 1 bulan
 */
export async function logActivity(
  action: ActivityLog['action'],
  session: { userId: string; username: string; role: 'admin' | 'user' | 'system' | 'esp32'; fullName?: string },
  details: string,
  targetUser?: string
): Promise<void> {
  try {
    const now = Date.now();
    const expiresAtMs = now + LOG_RETENTION_MS;
    const newLogRef = doc(collection(db, 'activity_logs'));
    const logData: ActivityLog = {
      id: newLogRef.id,
      action,
      actorId: session.userId,
      actorName: session.fullName || session.username,
      actorRole: session.role,
      targetUser: targetUser || '',
      details,
      timestamp: new Date(now).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresAtMs,
    };
    await setDoc(newLogRef, logData);
  } catch (error) {
    console.warn('Gagal mencatat log aktivitas:', error);
  }
}

/**
 * Subscribe Log Aktivitas secara realtime
 * - Otomatis memfilter & menghapus log yang sudah berumur >= 1 bulan (30 hari)
 * - Admin mendapatkan seluruh log aktivitas sistem
 * - User hanya mendapatkan log aktivitas yang dilakukannya sendiri
 */
export function subscribeActivityLogs(
  role: UserRole,
  currentUsername: string,
  currentUserId: string,
  onUpdate: (logs: ActivityLog[]) => void,
  onError?: (error: Error) => void
): () => void {
  const logsRef = collection(db, 'activity_logs');
  const q = query(logsRef, orderBy('timestamp', 'desc'), limit(150));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const logs: ActivityLog[] = [];
      const expiredIds: string[] = [];
      const now = Date.now();

      snapshot.forEach((docSnap) => {
        const item = { ...(docSnap.data() as ActivityLog), id: docSnap.id };

        // Jika sudah berusia >= 1 bulan, tandai untuk dihapus dan jangan tampilkan
        if (isActivityLogExpired(item, now)) {
          expiredIds.push(docSnap.id);
          return;
        }

        if (role === 'admin') {
          logs.push(item);
        } else {
          if (
            item.actorId === currentUserId ||
            item.actorName.toLowerCase() === currentUsername.toLowerCase()
          ) {
            logs.push(item);
          }
        }
      });

      // Hapus log kedaluwarsa di latar belakang
      if (expiredIds.length > 0) {
        expiredIds.forEach((id) => {
          deleteDoc(doc(db, 'activity_logs', id)).catch(() => {});
        });
      }

      onUpdate(logs);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'activity_logs');
      } catch (e) {
        if (onError) onError(e as Error);
      }
    }
  );

  return unsubscribe;
}

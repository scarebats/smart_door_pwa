import {
  collection,
  doc,
  setDoc,
  getDocs,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from './firebase';
import { UserAccount, UserRole, UserSession } from './types';
import { hashPassword } from './crypto-utils';
import { logActivity } from './door-service';

/**
 * Autentikasi Pengguna berdasarkan Username & Password
 */
export async function authenticateCredentials(
  usernameInput: string,
  plainPasswordInput: string
): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
  try {
    const cleanUsername = usernameInput.trim().toLowerCase();
    const cleanPassword = plainPasswordInput.trim();

    if (!cleanUsername || !cleanPassword) {
      return { success: false, error: 'Username dan password wajib diisi.' };
    }

    const inputHash = await hashPassword(cleanPassword);
    const usersCol = collection(db, 'users');
    const snapshot = await getDocs(usersCol);

    // Jika koleksi users masih kosong sama sekali, seed akun default admin & user
    if (snapshot.empty) {
      const adminHash = await hashPassword('admin123');
      const userHash = await hashPassword('user123');

      const defaultAdmin: UserAccount = {
        id: 'user_admin_default',
        username: 'admin',
        fullName: 'admin',
        email: 'admin@smartdoor.local',
        role: 'admin',
        passwordHash: adminHash,
        createdAt: new Date().toISOString(),
        status: 'active',
      };

      const defaultUser: UserAccount = {
        id: 'user_standard_default',
        username: 'user',
        fullName: 'user',
        email: 'user@smartdoor.local',
        role: 'user',
        passwordHash: userHash,
        createdAt: new Date().toISOString(),
        status: 'active',
      };

      await setDoc(doc(db, 'users', defaultAdmin.id), defaultAdmin);
      await setDoc(doc(db, 'users', defaultUser.id), defaultUser);

      if (cleanUsername === 'admin' && inputHash === adminHash) {
        await logActivity('LOGIN', {
          userId: defaultAdmin.id,
          username: defaultAdmin.username,
          fullName: defaultAdmin.fullName,
          role: defaultAdmin.role,
        }, `User ${defaultAdmin.username} (${defaultAdmin.role}) masuk ke sistem.`);
        return { success: true, user: defaultAdmin };
      }

      if (cleanUsername === 'user' && inputHash === userHash) {
        await logActivity('LOGIN', {
          userId: defaultUser.id,
          username: defaultUser.username,
          fullName: defaultUser.fullName,
          role: defaultUser.role,
        }, `User ${defaultUser.username} (${defaultUser.role}) masuk ke sistem.`);
        return { success: true, user: defaultUser };
      }
    }

    let matchedUser: UserAccount | null = null;
    snapshot.forEach((docSnap) => {
      const u = docSnap.data() as UserAccount;
      if (u.username.toLowerCase() === cleanUsername) {
        matchedUser = { ...u, id: docSnap.id };
      }
    });

    if (!matchedUser) {
      return { success: false, error: 'Username atau password tidak sesuai.' };
    }

    const typedMatchedUser = matchedUser as UserAccount;

    if (typedMatchedUser.status === 'suspended') {
      return { success: false, error: 'Akun Anda dinonaktifkan oleh administrator.' };
    }

    if (typedMatchedUser.passwordHash !== inputHash) {
      return { success: false, error: 'Password yang dimasukkan salah.' };
    }

    // Catat log aktivitas login
    await logActivity('LOGIN', {
      userId: typedMatchedUser.id,
      username: typedMatchedUser.username,
      fullName: typedMatchedUser.fullName,
      role: typedMatchedUser.role,
    }, `User ${typedMatchedUser.username} (${typedMatchedUser.role}) berhasil masuk ke sistem.`);

    return { success: true, user: typedMatchedUser };
  } catch (error) {
    console.error('Error saat login:', error);
    return { success: false, error: 'Terjadi kesalahan sistem saat verifikasi akun.' };
  }
}

/**
 * Mengambil daftar seluruh akun (Khusus Administrator)
 */
export async function getAllUserAccounts(): Promise<UserAccount[]> {
  try {
    const usersCol = collection(db, 'users');
    const snapshot = await getDocs(usersCol);
    const users: UserAccount[] = [];

    snapshot.forEach((docSnap) => {
      users.push({
        ...(docSnap.data() as UserAccount),
        id: docSnap.id,
      });
    });

    return users.sort((a, b) => a.username.localeCompare(b.username));
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, 'users');
    } catch (e) {
      console.warn('Gagal memuat daftar user:', e);
    }
    return [];
  }
}

/**
 * Menambahkan Akun Baru (Admin atau User)
 */
export async function createUserAccount(
  data: {
    username: string;
    fullName: string;
    email?: string;
    role: UserRole;
    plainPassword: string;
  },
  adminSession: UserSession
): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
  try {
    if (adminSession.role !== 'admin') {
      return { success: false, error: 'Hanya Admin yang berhak menambahkan akun.' };
    }

    const cleanUsername = data.username.trim().toLowerCase();
    if (!cleanUsername || cleanUsername.length < 3) {
      return { success: false, error: 'Username minimal 3 karakter tanpa spasi.' };
    }

    if (!data.plainPassword || data.plainPassword.length < 6) {
      return { success: false, error: 'Password minimal 6 karakter.' };
    }

    const allExisting = await getAllUserAccounts();
    if (allExisting.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { success: false, error: `Username "${cleanUsername}" sudah digunakan.` };
    }

    const passwordHash = await hashPassword(data.plainPassword);
    const newUserId = `usr_${cleanUsername}_${Date.now().toString(36)}`;

    const newUser: UserAccount = {
      id: newUserId,
      username: cleanUsername,
      fullName: data.fullName.trim() || cleanUsername,
      email: data.email?.trim() || `${cleanUsername}@smartdoor.local`,
      role: data.role,
      passwordHash,
      createdAt: new Date().toISOString(),
      status: 'active',
    };

    await setDoc(doc(db, 'users', newUserId), newUser);

    await logActivity(
      'CREATE_ACCOUNT',
      adminSession,
      `Admin ${adminSession.username} membuat akun baru "${newUser.username}" dengan role ${newUser.role}.`,
      newUser.username
    );

    return { success: true, user: newUser };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, 'users');
    } catch (e) {
      console.error('Error create user:', e);
    }
    return { success: false, error: 'Gagal menambahkan akun baru ke database.' };
  }
}

/**
 * Mengubah Kata Sandi Akun (Khusus Administrator)
 */
export async function changeUserPassword(
  userId: string,
  targetUsername: string,
  newPlainPassword: string,
  adminSession: UserSession
): Promise<{ success: boolean; error?: string }> {
  try {
    if (adminSession.role !== 'admin') {
      return { success: false, error: 'Hanya Admin yang berhak mengubah password pengguna.' };
    }

    if (!newPlainPassword || newPlainPassword.length < 6) {
      return { success: false, error: 'Password baru minimal 6 karakter.' };
    }

    const newHash = await hashPassword(newPlainPassword);
    const userDocRef = doc(db, 'users', userId);

    await updateDoc(userDocRef, {
      passwordHash: newHash,
      updatedAt: new Date().toISOString(),
    });

    await logActivity(
      'UPDATE_PASSWORD',
      adminSession,
      `Admin ${adminSession.username} memperbarui password untuk akun "${targetUsername}".`,
      targetUsername
    );

    return { success: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    } catch (e) {
      console.error('Gagal ganti password:', e);
    }
    return { success: false, error: 'Gagal memperbarui kata sandi akun.' };
  }
}

/**
 * Menghapus Akun Pengguna / Admin (Khusus Administrator)
 */
export async function deleteUserAccount(
  userId: string,
  targetUsername: string,
  adminSession: UserSession
): Promise<{ success: boolean; error?: string }> {
  try {
    if (adminSession.role !== 'admin') {
      return { success: false, error: 'Hanya Admin yang berhak menghapus akun.' };
    }

    if (adminSession.userId === userId || adminSession.username.toLowerCase() === targetUsername.toLowerCase()) {
      return { success: false, error: 'Tidak dapat menghapus akun Anda sendiri saat sedang login.' };
    }

    const userDocRef = doc(db, 'users', userId);
    await deleteDoc(userDocRef);

    await logActivity(
      'DELETE_ACCOUNT',
      adminSession,
      `Admin ${adminSession.username} menghapus akun "${targetUsername}".`,
      targetUsername
    );

    return { success: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
    } catch (e) {
      console.error('Gagal hapus akun:', e);
    }
    return { success: false, error: 'Gagal menghapus akun pengguna.' };
  }
}

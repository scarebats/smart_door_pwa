'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  UserPlus,
  Users,
  KeyRound,
  Trash2,
  Shield,
  User,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserAccount, UserRole, UserSession } from '@/lib/types';
import {
  getAllUserAccounts,
  createUserAccount,
  changeUserPassword,
  deleteUserAccount,
} from '@/lib/user-service';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  adminSession: UserSession;
  onUserListChanged?: () => void;
}

export const UserManagementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  adminSession,
  onUserListChanged,
}) => {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'list' | 'create'>('list');

  // Form tambah user
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Dialog ganti password
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUsername, setEditingUsername] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Dialog konfirmasi hapus
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deletingUsername, setDeletingUsername] = useState<string>('');

  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const list = await getAllUserAccounts();
      setUsers(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let isCancelled = false;
    getAllUserAccounts()
      .then((list) => {
        if (!isCancelled) {
          setUsers(list);
        }
      })
      .catch((err) => console.error(err));

    return () => {
      isCancelled = true;
    };
  }, [isOpen]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setLoading(true);

    const res = await createUserAccount(
      {
        username,
        fullName,
        email,
        role,
        plainPassword: password,
      },
      adminSession
    );

    setLoading(false);

    if (res.success) {
      setMessage({ text: `Akun "${username}" berhasil ditambahkan.`, type: 'success' });
      setUsername('');
      setFullName('');
      setEmail('');
      setPassword('');
      setShowCreatePassword(false);
      setActiveTab('list');
      fetchUsers();
      if (onUserListChanged) onUserListChanged();
    } else {
      setMessage({ text: res.error || 'Gagal menambahkan akun.', type: 'error' });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    setMessage(null);
    setLoading(true);

    const res = await changeUserPassword(
      editingUserId,
      editingUsername,
      newPassword,
      adminSession
    );

    setLoading(false);

    if (res.success) {
      setMessage({
        text: `Password untuk akun "${editingUsername}" berhasil diperbarui.`,
        type: 'success',
      });
      setEditingUserId(null);
      setNewPassword('');
      setShowNewPassword(false);
      fetchUsers();
      if (onUserListChanged) onUserListChanged();
    } else {
      setMessage({ text: res.error || 'Gagal mengubah password.', type: 'error' });
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUserId) return;
    setMessage(null);
    setLoading(true);

    const res = await deleteUserAccount(deletingUserId, deletingUsername, adminSession);
    setLoading(false);

    if (res.success) {
      setMessage({
        text: `Akun "${deletingUsername}" telah berhasil dihapus.`,
        type: 'success',
      });
      setDeletingUserId(null);
      fetchUsers();
      if (onUserListChanged) onUserListChanged();
    } else {
      setMessage({ text: res.error || 'Gagal menghapus akun.', type: 'error' });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-2xl bg-white border border-neutral-200 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-neutral-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-neutral-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-neutral-900">Kelola Akun Pengguna</h2>
                  <p className="hidden sm:block text-xs text-neutral-500">
                    Tambah akun baru, ubah kata sandi, atau hapus akses pengguna Smart Door
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Notifikasi Status */}
            {message && (
              <div
                className={`px-6 py-3 text-xs flex items-center gap-2 border-b ${
                  message.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {message.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* Nav Tabs */}
            <div className="flex border-b border-neutral-100 px-2 sm:px-6 bg-neutral-50/70 overflow-x-auto text-xs font-medium">
              <button
                onClick={() => {
                  setActiveTab('list');
                  setEditingUserId(null);
                  setDeletingUserId(null);
                }}
                className={`py-3 px-4 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'list'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Daftar Akun ({users.length})</span>
              </button>
              <button
                onClick={() => {
                  setActiveTab('create');
                  setEditingUserId(null);
                  setDeletingUserId(null);
                }}
                className={`py-3 px-4 border-b-2 flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                  activeTab === 'create'
                    ? 'border-neutral-900 text-neutral-900 font-semibold'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tambah Akun Baru</span>
              </button>
            </div>

            {/* Body Content */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
              {activeTab === 'list' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-neutral-500 pb-2 border-b border-neutral-100">
                    <span>Akun terdaftar pada sistem Smart Door</span>
                    <button
                      onClick={fetchUsers}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 text-neutral-600 hover:text-neutral-900 transition disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      <span>Muat Ulang</span>
                    </button>
                  </div>

                  {users.length === 0 ? (
                    <div className="text-center py-10 text-neutral-400 text-xs">
                      Belum ada akun terdaftar atau sedang memuat...
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {users.map((u) => {
                        const isSelf =
                          u.id === adminSession.userId || u.username === adminSession.username;
                        return (
                          <div
                            key={u.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  u.role === 'admin'
                                    ? 'bg-neutral-900 text-white'
                                    : 'bg-neutral-100 text-neutral-600'
                                }`}
                              >
                                {u.role === 'admin' ? (
                                  <Shield className="w-4 h-4" />
                                ) : (
                                  <User className="w-4 h-4" />
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2 text-sm">
                                  <span className="font-semibold text-neutral-900">{u.username}</span>
                                  <span className="text-neutral-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-xs text-neutral-500 capitalize">
                                    {u.role === 'admin' ? 'Administrator' : 'User'}
                                  </span>
                                  {isSelf && (
                                    <>
                                      <span className="text-neutral-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-xs font-medium text-emerald-700">
                                        Aktif sekarang
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                  {u.fullName || u.username}
                                  {u.email ? ` · ${u.email}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-auto">
                              <button
                                onClick={() => {
                                  setEditingUserId(u.id);
                                  setEditingUsername(u.username);
                                  setDeletingUserId(null);
                                  setNewPassword('');
                                  setShowNewPassword(false);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-medium text-neutral-800 transition whitespace-nowrap"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-neutral-600" />
                                <span>Ganti Sandi</span>
                              </button>

                              <button
                                onClick={() => {
                                  setDeletingUserId(u.id);
                                  setDeletingUsername(u.username);
                                  setEditingUserId(null);
                                }}
                                disabled={isSelf}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                                  isSelf
                                    ? 'bg-neutral-50 text-neutral-300 cursor-not-allowed'
                                    : 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                                }`}
                                title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus Akun'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'create' && (
                <form onSubmit={handleCreateUser} className="space-y-4 max-w-lg">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      Username Akun *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="contoh: staf_gudang"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-xs focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="contoh: Budi Santoso"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-xs focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      Email (Opsional)
                    </label>
                    <input
                      type="email"
                      placeholder="budi@smartdoor.local"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-xs focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      Peran Akun *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRole('user')}
                        className={`p-3 rounded-xl border text-left flex items-start gap-3 transition ${
                          role === 'user'
                            ? 'bg-neutral-900 border-neutral-900 text-white'
                            : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <User className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold">User</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              role === 'user' ? 'text-neutral-300' : 'text-neutral-500'
                            }`}
                          >
                            Buka/tutup pintu & log sendiri
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRole('admin')}
                        className={`p-3 rounded-xl border text-left flex items-start gap-3 transition ${
                          role === 'admin'
                            ? 'bg-neutral-900 border-neutral-900 text-white'
                            : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
                        }`}
                      >
                        <Shield className="w-4 h-4 mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold">Admin</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              role === 'admin' ? 'text-neutral-300' : 'text-neutral-500'
                            }`}
                          >
                            Kontrol penuh & kelola akun
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1.5">
                      Kata Sandi Baru * (Minimal 6 karakter)
                    </label>
                    <div className="relative">
                      <input
                        type={showCreatePassword ? 'text' : 'password'}
                        required
                        placeholder="Masukkan kata sandi"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-xs focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCreatePassword(!showCreatePassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-neutral-700 transition rounded-lg"
                        aria-label={showCreatePassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      >
                        {showCreatePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-xs transition disabled:opacity-50"
                    >
                      {loading ? 'Menyimpan...' : 'Simpan Akun Baru'}
                    </button>
                  </div>
                </form>
              )}

              {/* Dialog Ganti Password */}
              {editingUserId && (
                <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-200/70">
                    <span className="text-xs font-semibold text-neutral-900 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-neutral-700" />
                      Ganti Password: <span className="font-mono">@{editingUsername}</span>
                    </span>
                    <button
                      onClick={() => setEditingUserId(null)}
                      className="text-neutral-500 hover:text-neutral-900 text-xs"
                    >
                      Batal
                    </button>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-3">
                    <div>
                      <label className="block text-xs text-neutral-600 mb-1">
                        Kata Sandi Baru (Minimal 6 karakter)
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          required
                          placeholder="Masukkan password baru"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full pl-3 pr-10 py-2 rounded-lg bg-white border border-neutral-200 text-neutral-900 text-xs focus:outline-hidden focus:border-neutral-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 transition rounded-lg"
                          aria-label={showNewPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        >
                          {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingUserId(null)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-100 text-xs font-medium"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={loading || newPassword.length < 6}
                        className="px-4 py-1.5 rounded-lg bg-neutral-900 text-white font-semibold text-xs hover:bg-neutral-800 disabled:opacity-50"
                      >
                        {loading ? 'Memproses...' : 'Perbarui Sandi'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Dialog Konfirmasi Hapus */}
              {deletingUserId && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-3">
                  <div className="flex items-center gap-2 text-rose-800 text-xs font-semibold">
                    <AlertCircle className="w-4 h-4" />
                    <span>Konfirmasi Penghapusan Akun</span>
                  </div>
                  <p className="text-xs text-rose-900/80 leading-relaxed">
                    Apakah Anda yakin ingin menghapus akun <strong>@{deletingUsername}</strong>? Tindakan ini tidak dapat dibatalkan.
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeletingUserId(null)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-100 text-xs font-medium"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteUser}
                      disabled={loading}
                      className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs disabled:opacity-50"
                    >
                      {loading ? 'Menghapus...' : 'Ya, Hapus Akun'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-neutral-100 bg-neutral-50/70">
              <span className="text-xs text-neutral-500">Sesi login aktif berlaku selama 2 minggu.</span>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-neutral-200/80 hover:bg-neutral-300/80 text-neutral-900 font-medium text-xs transition"
              >
                Selesai
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

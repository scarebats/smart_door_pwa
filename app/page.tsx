'use client';

import React, { useState, useEffect } from 'react';
import {
  Lock,
  Unlock,
  Shield,
  User,
  LogOut,
  Clock,
  Users,
  Cpu,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  DoorOpen,
  DoorClosed,
  Eye,
  EyeOff,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DoorState, ActivityLog, LockStatus } from '@/lib/types';
import {
  useUserSessionStore,
  saveUserSession,
  clearUserSession,
  formatSessionRemaining,
} from '@/lib/session';
import { useIsMounted } from '@/hooks/useMounted';
import {
  seedInitialDataIfEmpty,
  subscribeDoorState,
  toggleDoorLock,
  subscribeActivityLogs,
} from '@/lib/door-service';
import { authenticateCredentials } from '@/lib/user-service';
import { PWAInstallButton } from '@/components/PWAInstallButton';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { MqttArchitectureModal } from '@/components/MqttArchitectureModal';
import { UserManagementModal } from '@/components/UserManagementModal';

// Formatter tanggal deterministik untuk mencegah perbedaan lokalitas SSR & Client
function formatLogDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return isoString;
  }
}

// Label manusiawi untuk tipe aksi log
function getActionLabel(action: ActivityLog['action']): string {
  switch (action) {
    case 'UNLOCK_DOOR':
      return 'Buka Pintu';
    case 'LOCK_DOOR':
      return 'Kunci Pintu';
    case 'LOGIN':
      return 'Masuk Sistem';
    case 'LOGOUT':
      return 'Keluar Sistem';
    case 'CREATE_ACCOUNT':
      return 'Tambah Akun';
    case 'UPDATE_PASSWORD':
      return 'Ubah Kata Sandi';
    case 'DELETE_ACCOUNT':
      return 'Hapus Akun';
    default:
      return action;
  }
}

export default function SmartDoorApp() {
  const isMounted = useIsMounted();
  const { session, wasExpired } = useUserSessionStore();

  // Form Login
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // State IoT Pintu (tanpa batteryLevel dan wifiRssi)
  const [doorState, setDoorState] = useState<DoorState>({
    id: 'smart-door-1',
    status: 'LOCKED',
    doorSensor: 'CLOSED',
    lastAction: 'LOCK',
    lastActionBy: 'System',
    lastActionRole: 'system',
    updatedAt: new Date().toISOString(),
    mqttTopic: 'smartdoor/device01/command',
  });
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);

  // State Log Aktivitas
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logFilterAction, setLogFilterAction] = useState<string>('ALL');

  // Modals
  const [showMqttModal, setShowMqttModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);

  // Inisialisasi awal database Firestore (seed akun admin/user, door state, dan bersihkan log >= 1 bulan)
  useEffect(() => {
    seedInitialDataIfEmpty();
  }, []);

  // Subscription realtime Firestore (status pintu dan log aktivitas)
  useEffect(() => {
    if (!isMounted || !session) return;

    const unsubscribeDoor = subscribeDoorState((state) => {
      setDoorState(state);
    });

    const unsubscribeLogs = subscribeActivityLogs(
      session.role,
      session.username,
      session.userId,
      (newLogs) => {
        setLogs(newLogs);
      }
    );

    return () => {
      unsubscribeDoor();
      unsubscribeLogs();
    };
  }, [isMounted, session]);

  // Handler Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);

    try {
      const result = await authenticateCredentials(loginUsername, loginPassword);
      if (result.success && result.user) {
        // Simpan sesi pengguna selama 2 minggu (14 hari)
        saveUserSession(result.user);
        setLoginUsername('');
        setLoginPassword('');
        setShowPassword(false);
      } else {
        setLoginError(result.error || 'Username atau kata sandi salah.');
      }
    } catch (err) {
      console.error(err);
      setLoginError('Terjadi kendala saat menghubungkan ke sistem.');
    } finally {
      setLoginLoading(false);
    }
  };

  // Handler Logout
  const handleLogout = () => {
    clearUserSession();
    setActionFeedback(null);
  };

  // Handler Buka / Kunci Pintu (Remote IoT)
  const handleToggleLock = async () => {
    if (!session || actionLoading) return;

    const nextStatus: LockStatus = doorState.status === 'LOCKED' ? 'UNLOCKED' : 'LOCKED';
    setActionLoading(true);
    setActionFeedback(null);

    try {
      const res = await toggleDoorLock(nextStatus, session);
      if (res.success) {
        setActionFeedback({
          text:
            nextStatus === 'UNLOCKED'
              ? 'Pintu berhasil dibuka dan diteruskan ke jalur MQTT.'
              : 'Pintu berhasil dikunci kembali.',
          type: 'success',
        });
      } else {
        setActionFeedback({ text: res.message, type: 'error' });
      }
    } catch {
      setActionFeedback({ text: 'Gagal mengirim perintah ke perangkat Smart Door.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  // Filter Log Aktivitas
  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.details.toLowerCase().includes(logSearch.toLowerCase()) ||
      log.actorName.toLowerCase().includes(logSearch.toLowerCase()) ||
      getActionLabel(log.action).toLowerCase().includes(logSearch.toLowerCase());

    const matchesAction = logFilterAction === 'ALL' ? true : log.action === logFilterAction;

    return matchesSearch && matchesAction;
  });

  // =============================================================
  // TAMPILAN 1: HALAMAN LOGIN (TANPA AKUN DEMO, BERSIH & RINGAN)
  // =============================================================
  if (!isMounted || !session) {
    return (
      <div className="min-h-screen bg-neutral-50 flex flex-col justify-between px-3 sm:px-8 py-4 sm:py-6 text-neutral-900">
        <OfflineIndicator />

        {/* Header Minimalis */}
        <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="text-base font-bold tracking-tight text-neutral-900">Smart Door</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
          </div>
        </header>

        {/* Kontainer Login Terpusat */}
        <main className="w-full max-w-[400px] mx-auto my-auto py-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white rounded-2xl sm:rounded-3xl border border-neutral-200/90 p-5 sm:p-9 shadow-xs"
          >
            <div className="mb-7">
              <div className="w-11 h-11 rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-800 mb-5">
                <KeyRound className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-neutral-900 text-balance">
                Masuk ke Smart Door
              </h1>
              <p className="text-sm text-neutral-500 mt-1.5 leading-relaxed">
                Masukkan kredensial akun Anda untuk mengontrol akses pintu jarak jauh.
              </p>
            </div>

            {/* Notifikasi Sesi 2 Minggu Berakhir */}
            <AnimatePresence>
              {isMounted && wasExpired && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5"
                >
                  <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <div className="leading-relaxed">
                    <span className="font-semibold block">Sesi 2 minggu telah berakhir</span>
                    <span>Silakan masuk kembali untuk memperbarui akses sesi Anda.</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Pesan Error */}
            <AnimatePresence>
              {loginError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{loginError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form Login */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Masukkan username"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-sm focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-4 pr-11 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-900 placeholder-neutral-400 text-sm focus:outline-hidden focus:border-neutral-900 focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-neutral-700 transition rounded-lg"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loginLoading}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loginLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </motion.button>
            </form>

            <p className="mt-6 text-center text-xs text-neutral-400">
              Sesi aktif tersimpan otomatis hingga 14 hari
            </p>
          </motion.div>
        </main>

        <footer className="w-full max-w-5xl mx-auto text-center py-2 text-xs text-neutral-400">
          Smart Door Controller
        </footer>
      </div>
    );
  }

  // =============================================================
  // TAMPILAN 2: DASHBOARD KENDALI (ADMIN / USER)
  // =============================================================
  const isDoorUnlocked = doorState.status === 'UNLOCKED';
  const isPhysicalDoorOpen = doorState.doorSensor === 'OPEN';

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col justify-between">
      <OfflineIndicator />

      {/* Top Bar 3-Zona Bersih */}
      <header className="sticky top-0 z-40 bg-neutral-50/85 backdrop-blur-md border-b border-neutral-200/80">
        <div className="max-w-5xl mx-auto px-3 sm:px-8 min-h-16 py-2 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zona 1: Brand Wordmark */}
          <span className="text-sm sm:text-base font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0">
            Smart Door
          </span>

          {/* Zona 2: Navigasi Aksi Bersih */}
          <nav className="min-w-0 flex items-center gap-2 sm:gap-6 text-xs sm:text-sm font-medium text-neutral-600">
            <button
              onClick={() => setShowMqttModal(true)}
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Cpu className="w-4 h-4 text-neutral-500" />
              <span className="hidden sm:inline">Integrasi ESP32</span>
              <span className="sm:hidden">MQTT</span>
            </button>

            {session.role === 'admin' && (
              <button
                onClick={() => setShowUserModal(true)}
                className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Users className="w-4 h-4 text-neutral-500" />
                <span className="hidden md:inline">Kelola Akun</span>
              </button>
            )}
          </nav>

          {/* Zona 3: Install & Logout */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-200 text-xs font-medium text-neutral-700 hover:text-rose-600 transition whitespace-nowrap shrink-0"
              title="Keluar dari sesi"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama Dashboard */}
      <main className="max-w-5xl mx-auto w-full px-3 sm:px-8 py-5 sm:py-10 space-y-6 sm:space-y-8 flex-1">
        {/* Ringkasan Identitas & Sesi (Tipografi Unboxed) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-neutral-500">
              {session.role === 'admin' ? 'Administrator' : 'Pengguna'} · Sesi aktif tersisa{' '}
              <span className="tabular-nums text-neutral-700">
                {formatSessionRemaining(session.expiresAt)}
              </span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 mt-1">
              Halo, {session.fullName || session.username}
            </h1>
          </div>
        </div>

        {/* Umpan Balik Aksi */}
        <AnimatePresence>
          {actionFeedback && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className={`px-4 py-3 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                actionFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {actionFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{actionFeedback.text}</span>
              </div>
              <button
                onClick={() => setActionFeedback(null)}
                className="text-neutral-500 hover:text-neutral-900 font-medium whitespace-nowrap"
              >
                Tutup
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* PANEL UTAMA KONTROL PINTU (FLUID & TAKTIL) */}
        <motion.section
          layout
          className="rounded-2xl sm:rounded-3xl bg-white border border-neutral-200/90 p-4 sm:p-9 shadow-xs"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
            {/* Status Visual Pintu */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
              <motion.div
                key={doorState.status}
                initial={{ scale: 0.9, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className={`w-24 h-24 rounded-3xl flex items-center justify-center shrink-0 transition-colors duration-300 ${
                  isDoorUnlocked
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                    : 'bg-neutral-900 text-white'
                }`}
              >
                {isDoorUnlocked ? (
                  <Unlock className="w-10 h-10" />
                ) : (
                  <Lock className="w-10 h-10" />
                )}
              </motion.div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs font-medium text-neutral-500">
                  <span className="inline-flex items-center gap-1.5">
                    {isPhysicalDoorOpen ? (
                      <>
                        <DoorOpen className="w-3.5 h-3.5 text-amber-600" />
                        <span className="text-amber-700">Daun pintu terbuka</span>
                      </>
                    ) : (
                      <>
                        <DoorClosed className="w-3.5 h-3.5 text-neutral-500" />
                        <span>Daun pintu tertutup</span>
                      </>
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-neutral-500 break-all">{doorState.mqttTopic}</span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">
                  {isDoorUnlocked ? 'Pintu Terbuka' : 'Pintu Terkunci'}
                </h2>

                <p className="text-xs text-neutral-500">
                  Aksi terakhir: <span className="font-medium text-neutral-800">{doorState.lastAction}</span> oleh{' '}
                  <span className="font-medium text-neutral-800">{doorState.lastActionBy}</span>
                </p>
              </div>
            </div>

            {/* Tombol Remote Buka / Kunci */}
            <div className="w-full md:w-auto flex flex-col items-stretch sm:items-end gap-2">
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleToggleLock}
                disabled={actionLoading}
                className={`w-full md:w-64 min-h-[54px] px-6 py-4 rounded-2xl font-semibold text-sm transition-colors flex items-center justify-center gap-3 disabled:opacity-50 ${
                  isDoorUnlocked
                    ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-200'
                    : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                }`}
              >
                {actionLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengirim perintah...</span>
                  </>
                ) : isDoorUnlocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Kunci Pintu</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Buka Pintu</span>
                  </>
                )}
              </motion.button>
              <span className="text-[11px] text-neutral-400 text-center md:text-right">
                Sinkronisasi real-time ke Firebase & ESP32
              </span>
            </div>
          </div>

          {/* Informasi Tambahan Minimalis (Pemisah Garis Halus) */}
          <div className="mt-8 pt-5 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-neutral-700 font-medium">
                {session.role === 'admin' ? (
                  <Shield className="w-3.5 h-3.5 text-neutral-700" />
                ) : (
                  <User className="w-3.5 h-3.5 text-neutral-500" />
                )}
                {session.role === 'admin' ? 'Akses Penuh Admin' : 'Akses Pengguna'}
              </span>
              <span aria-hidden="true" className="text-neutral-300">
                ·
              </span>
              <span>Perangkat: {doorState.id}</span>
            </div>

            <button
              onClick={() => setShowMqttModal(true)}
              className="text-neutral-700 hover:text-neutral-950 font-medium underline underline-offset-4 transition"
            >
              Lihat Skema Firmware ESP32
            </button>
          </div>
        </motion.section>

        {/* SECTION: RIWAYAT LOG AKTIVITAS (RETENSI 1 BULAN) */}
        <section className="rounded-2xl sm:rounded-3xl bg-white border border-neutral-200/90 p-4 sm:p-9 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-neutral-900 tracking-tight">
                {session.role === 'admin'
                  ? 'Log Aktivitas Sistem'
                  : 'Riwayat Akses Saya'}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {session.role === 'admin'
                  ? 'Seluruh catatan buka/tutup pintu dan manajemen akun · Otomatis terhapus setelah 1 bulan'
                  : 'Catatan aktivitas pintu yang Anda lakukan · Otomatis terhapus setelah 1 bulan'}
              </p>
            </div>

            {/* Kontrol Cari & Filter */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari aktivitas..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="pl-8 pr-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-900 placeholder-neutral-400 focus:outline-hidden focus:border-neutral-900 focus:bg-white w-full sm:w-52 transition"
                />
              </div>

              {session.role === 'admin' && (
                <select
                  value={logFilterAction}
                  onChange={(e) => setLogFilterAction(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 focus:outline-hidden focus:border-neutral-900 transition"
                >
                  <option value="ALL">Semua Aktivitas</option>
                  <option value="UNLOCK_DOOR">Buka Pintu</option>
                  <option value="LOCK_DOOR">Kunci Pintu</option>
                  <option value="CREATE_ACCOUNT">Tambah Akun</option>
                  <option value="UPDATE_PASSWORD">Ganti Sandi</option>
                  <option value="DELETE_ACCOUNT">Hapus Akun</option>
                  <option value="LOGIN">Masuk Sistem</option>
                </select>
              )}
            </div>
          </div>

          {/* Daftar Log dengan Pemisah Garis Halus */}
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center border-t border-neutral-100">
              <p className="text-xs text-neutral-400">
                Belum ada catatan aktivitas yang tercatat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 border-t border-neutral-100 max-h-[420px] overflow-y-auto">
              {filteredLogs.map((log) => {
                const isUnlock = log.action === 'UNLOCK_DOOR';
                const isLock = log.action === 'LOCK_DOOR';
                const isAccountAction =
                  log.action === 'CREATE_ACCOUNT' ||
                  log.action === 'UPDATE_PASSWORD' ||
                  log.action === 'DELETE_ACCOUNT';

                return (
                  <div
                    key={log.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-neutral-50/70 px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isUnlock
                            ? 'bg-emerald-50 text-emerald-600'
                            : isLock
                            ? 'bg-neutral-100 text-neutral-700'
                            : isAccountAction
                            ? 'bg-neutral-900 text-white'
                            : 'bg-neutral-100 text-neutral-500'
                        }`}
                      >
                        {isUnlock ? (
                          <Unlock className="w-3.5 h-3.5" />
                        ) : isLock ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : isAccountAction ? (
                          <Users className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-neutral-900">{log.actorName}</span>
                          <span className="text-neutral-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-neutral-500 capitalize">{log.actorRole}</span>
                          <span className="text-neutral-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-neutral-700">
                            {getActionLabel(log.action)}
                          </span>
                        </div>
                        <p className="text-neutral-600 mt-0.5 leading-relaxed">{log.details}</p>
                      </div>
                    </div>

                    <div className="self-end sm:self-center text-right text-[11px] text-neutral-400 font-mono tabular-nums shrink-0">
                      {formatLogDate(log.timestamp)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Footer Bersih */}
      <footer className="w-full border-t border-neutral-200/80 bg-neutral-50 py-5 px-4 sm:px-8">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span>Smart Door IoT Controller</span>
          <div className="flex items-center gap-5">
            <button
              onClick={() => setShowMqttModal(true)}
              className="hover:text-neutral-900 transition"
            >
              Dokumentasi ESP32 & MQTT
            </button>
            {session.role === 'admin' && (
              <button
                onClick={() => setShowUserModal(true)}
                className="hover:text-neutral-900 transition"
              >
                Manajemen Akun
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Modal Integrasi ESP32 & MQTT */}
      <MqttArchitectureModal
        isOpen={showMqttModal}
        onClose={() => setShowMqttModal(false)}
      />

      {/* Modal Manajemen Pengguna (Khusus Admin) */}
      {session.role === 'admin' && (
        <UserManagementModal
          isOpen={showUserModal}
          onClose={() => setShowUserModal(false)}
          adminSession={session}
        />
      )}
    </div>
  );
}

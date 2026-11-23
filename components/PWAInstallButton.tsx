'use client';

import React, { useState } from 'react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { Download, Smartphone, X } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install, mounted } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!mounted || isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white px-3.5 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 active:scale-[0.98]"
        title="Pasang aplikasi Smart Door ke layar utama"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-800 px-3.5 py-2 text-xs font-medium transition whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-neutral-600" />
          <span className="hidden sm:inline">Pasang di iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-neutral-200 p-6 shadow-2xl text-neutral-900">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                <h3 className="text-base font-semibold text-neutral-900">Pasang di iPhone / iPad</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="text-neutral-400 hover:text-neutral-900 p-1.5 rounded-lg transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-neutral-600 leading-relaxed">
                <p>
                  1. Buka menu Safari, lalu ketuk tombol <strong>Bagikan (Share)</strong>.
                </p>
                <p>
                  2. Gulir ke bawah dan pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </p>
                <p>
                  3. Ketuk <strong>Tambah</strong> di sudut kanan atas.
                </p>
              </div>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-xl bg-neutral-900 hover:bg-neutral-800 py-2.5 text-sm font-medium text-white transition"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

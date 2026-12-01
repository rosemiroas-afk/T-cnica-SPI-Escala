import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X, Smartphone, Monitor } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already running as an installed PWA, hide the button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-2 rounded-xl bg-[#E1261C] px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-[#B81D15] transition-all active:scale-95 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span className="hidden sm:inline">Baixar App</span>
        <span className="sm:hidden">Instalar</span>
      </button>
    );
  }

  // iOS Safari flow (beforeinstallprompt is not supported by WebKit)
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-2 rounded-xl bg-[#E1261C] px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-[#B81D15] transition-all active:scale-95 cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          <span>Baixar App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1E1E1E] p-6 shadow-2xl border border-[#E5E7EB] dark:border-[#2E2E2E] animate-in fade-in zoom-in duration-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-[#E1261C]" />
                  Instalar no iPhone / iPad
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-full hover:bg-[#F4F5F7] dark:hover:bg-[#262626] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-sm text-[#6B7280] dark:text-neutral-300">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-[#E1261C]/20 flex items-center justify-center font-bold text-[#E1261C]">1</div>
                  <p>Toque no ícone de <strong>Compartilhar</strong> na barra do Safari.</p>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-red-50 dark:bg-[#E1261C]/20 flex items-center justify-center font-bold text-[#E1261C]">2</div>
                  <p>Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.</p>
                </div>
              </div>

              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-xl bg-[#F4F5F7] dark:bg-[#262626] py-3 text-sm font-bold text-[#1F2937] dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-[#333333] transition-colors cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

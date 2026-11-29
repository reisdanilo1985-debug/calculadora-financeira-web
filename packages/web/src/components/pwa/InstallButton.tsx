import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { useStandalone } from '@/hooks/useStandalone';
import { IosInstallSheet } from './IosInstallSheet';

/** Botão compacto "Instalar" para o cabeçalho da landing — só no celular, quando a instalação é possível. */
export function InstallButton() {
  const standalone = useStandalone();
  const { canInstall, installed, iosSafari, promptInstall } = useInstallPrompt();
  const [iosOpen, setIosOpen] = useState(false);

  if (standalone || installed || !(canInstall || iosSafari)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => (canInstall ? promptInstall() : setIosOpen(true))}
        aria-label="Instalar aplicativo"
        title="Instalar aplicativo"
        className="botao-tatil botao-tatil--suave text-primary md:hidden h-11 w-11 flex items-center justify-center"
      >
        <Download className="h-4 w-4" />
      </button>
      <IosInstallSheet open={iosOpen} onOpenChange={setIosOpen} />
    </>
  );
}

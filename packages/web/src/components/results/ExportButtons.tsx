import React, { useState } from 'react';
import { FileText, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportarExcel, exportarPDF, type DadosExportacao } from '@/lib/relatorio';

type Formato = 'PDF' | 'Excel';
const FORMATOS: { formato: Formato; Icone: typeof FileText; gerar: (d: DadosExportacao) => Promise<void> }[] = [
  { formato: 'PDF', Icone: FileText, gerar: exportarPDF },
  { formato: 'Excel', Icone: FileSpreadsheet, gerar: exportarExcel },
];

/** Exportar o resultado em PDF ou Excel. Se a geração falhar, diz na tela em vez de não acontecer nada. */
export function ExportButtons(dados: DadosExportacao) {
  const [gerando, setGerando] = useState<Formato | null>(null);
  const [falhou, setFalhou] = useState<Formato | null>(null);

  const exportar = async (formato: Formato, gerar: (d: DadosExportacao) => Promise<void>) => {
    setGerando(formato);
    setFalhou(null);
    try {
      await gerar(dados);
    } catch (e) {
      console.error(`Falha ao gerar o ${formato}`, e);
      setFalhou(formato);
    } finally {
      setGerando(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {FORMATOS.map(({ formato, Icone, gerar }) => (
        <Button key={formato} variant="outline" size="sm" onClick={() => exportar(formato, gerar)} disabled={gerando !== null} className="gap-1.5">
          <Icone className="h-4 w-4" />
          {gerando === formato ? 'Gerando...' : `Exportar ${formato}`}
        </Button>
      ))}
      {falhou && (
        <p role="alert" className="basis-full text-sm text-erro">
          Não foi possível gerar o {falhou}. Verifique a conexão e tente de novo.
        </p>
      )}
    </div>
  );
}

/**
 * Data civil 'AAAA-MM-DD' de Brasília (fuso em que a PTAX é publicada), sem
 * depender do fuso do navegador nem do servidor:
 *   - "AAAA-MM-DD" ou dataHoraCotacao da Olinda ("AAAA-MM-DD HH:mm:ss.SSS",
 *     já em horário de Brasília) → os 10 primeiros caracteres;
 *   - instante ISO com fuso ("…Z") → convertido para America/Sao_Paulo.
 */
export function isoBrasilia(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}(?:$| )/.test(valor)) return valor.slice(0, 10);
  const d = new Date(valor);
  if (isNaN(d.getTime())) return String(valor).slice(0, 10);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const parte = (tipo: string) => partes.find(p => p.type === tipo)?.value ?? '';
  return `${parte('year')}-${parte('month')}-${parte('day')}`;
}

/** 'DD/MM/AAAA' da data civil de Brasília */
export function dataBR(valor: string): string {
  return isoBrasilia(valor).split('-').reverse().join('/');
}


/**
 * Marca da plataforma nos arquivos exportados (PDF e Excel).
 * Cores = tokens do tema (index.css); logo = a mesma marca do cabeçalho (`.marca-logo`):
 * moldura âmbar de 14 × 14 com traço 2 e miolo recuado 3.
 */
export const NOME_MARCA = 'Correção Financeira';

/** Tokens do tema, em hexadecimal sem "#" (formato do Excel; o PDF usa `rgb`). */
export const COR = {
  grafite: '0A0C0D',      // --background
  painel: '141819',       // --popover
  linhaEscura: '2D373B',  // --border-strong
  ambar: 'FFB224',        // --primary
  textoClaro: 'D6DDDD',   // --foreground
  apagadoClaro: '939FA3', // --muted-foreground
  alta: '6FD6A8',         // --up
  queda: 'FF7A66',        // --erro
  // Papel: os mesmos matizes, escurecidos para contraste AA sobre branco
  papel: 'FFFFFF',
  faixa: 'F6F8F8',
  linha: 'DDE3E4',
  texto: '1A2023',
  apagado: '5B696E',
  ambarEscuro: '8A5A00',
  premissa: 'FFF4DC',
  evento: 'E8EFF6',
  carencia: 'F1F3F3',
} as const;

export const rgb = (hex: string): [number, number, number] =>
  [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** Marca do cabeçalho em PNG transparente (112 px), para o Excel. No PDF ela é desenhada em vetor. */
export const LOGO_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAHAAAABwCAYAAADG4PRLAAAA8klEQVR42u3asQ0AIAhFQYZx/8IFcQIrQ9B4P3kLcC2Rc6TeLRwBoAAKIEABFEABBCiAAiiAAAVQAFUIGHY0gAABAjSAAAECBAjQAAIECBAgQAMIECBAgAANIECAAAECNIAAAQIECNB+AWx/nAUIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABAgQIECBAgAABGkCAAAECBGgAAQIEiAAgQIAAAQI0gAABAgQI0AACBAgQIEADCBAgQIAA7VJANT8eOwJAARRAgAIogAIIUAAFUAABCqAAat8C3Q40ojhiDakAAAAASUVORK5CYII=';

/** Datas da 12C: ΔDYS e DATE. Intervalo válido: 15/10/1582 a 25/11/4046. */
import { D, Dec } from './numero';
import { ErroHP } from './erros';

export interface Data {
  d: number;
  m: number;
  y: number;
}
const MS_DIA = 86400000;
const MIN = Date.UTC(1582, 9, 15);
const MAX = Date.UTC(4046, 10, 25);

function utc(dt: Data): number {
  const t = new Date(0);
  t.setUTCFullYear(dt.y, dt.m - 1, dt.d);
  t.setUTCHours(0, 0, 0, 0);
  return t.getTime();
}

/** Lê MM.DDAAAA (M.DY) ou DD.MMAAAA (D.MY). Lança Error 8 se inválida. */
export function lerData(x: Dec, dmy: boolean): Data {
  if (x.isNeg()) throw new ErroHP(8);
  const [ip, fp] = x.toFixed(6, D.ROUND_DOWN).split('.');
  const a = parseInt(ip, 10);
  const b = parseInt(fp.slice(0, 2), 10);
  const y = parseInt(fp.slice(2, 6), 10);
  const dt: Data = dmy ? { d: a, m: b, y } : { d: b, m: a, y };
  const t = utc(dt);
  const chk = new Date(t);
  if (
    chk.getUTCFullYear() !== dt.y ||
    chk.getUTCMonth() + 1 !== dt.m ||
    chk.getUTCDate() !== dt.d ||
    t < MIN ||
    t > MAX
  ) {
    throw new ErroHP(8);
  }
  return dt;
}

export function escreverData(dt: Data, dmy: boolean): Dec {
  const dd = String(dmy ? dt.m : dt.d).padStart(2, '0');
  return new D(`${dmy ? dt.d : dt.m}.${dd}${String(dt.y).padStart(4, '0')}`);
}

/** Dias corridos entre duas datas (d2 − d1). */
export function diasReais(d1: Data, d2: Data): number {
  return Math.round((utc(d2) - utc(d1)) / MS_DIA);
}

/** Dias na base 30/360 como a 12C (d1=31→30; d2=31 só vira 30 se d1 for 30). */
export function dias30360(d1: Data, d2: Data): number {
  const a = Math.min(d1.d, 30);
  const b = d2.d === 31 && a === 30 ? 30 : d2.d;
  return 360 * (d2.y - d1.y) + 30 * (d2.m - d1.m) + (b - a);
}

export function somarDias(dt: Data, dias: number): Data {
  const t = utc(dt) + dias * MS_DIA;
  if (t < MIN || t > MAX) throw new ErroHP(8);
  const r = new Date(t);
  return { d: r.getUTCDate(), m: r.getUTCMonth() + 1, y: r.getUTCFullYear() };
}

/** 1 = segunda … 7 = domingo. */
export function diaDaSemana(dt: Data): number {
  const w = new Date(utc(dt)).getUTCDay();
  return w === 0 ? 7 : w;
}

/**
 * Emulador RPN independente das funções financeiras de uma calculadora de
 * mesa clássica. TS puro, sem DOM. API: `tecla(codigo)`, `estado()`,
 * `serializar()` / `Calculadora12C.restaurar()`.
 * Emulador independente, não afiliado à Hewlett-Packard.
 */
import { CEM, D, Dec, UM, ZERO, arredondar, estoura, r10 } from './numero';
import { ErroHP, MENSAGENS_ERRO } from './erros';
import { formatarEntrada, formatarFix } from './formato';
import { ParamsTVM, VarTVM, resolver } from './tvm';
import { Fluxo, MAX_FLUXOS, MAX_NJ, irr, npv } from './fluxo';
import { amortizar } from './amort';
import { Data, dias30360, diaDaSemana, diasReais, escreverData, lerData, somarDias } from './datas';
import { db, sl, soyd } from './depreciacao';
import { Somas, desvioAmostral, media, mediaPonderada, regressao, regressaoX } from './estatistica';

interface Entrada {
  mant: string;
  neg: boolean;
  exp: string | null;
  expNeg: boolean;
}
interface Pendente {
  tipo: 'STO' | 'RCL';
  op: '+' | '-' | '*' | '/' | null;
  ponto: boolean;
}
interface Dados {
  x: Dec;
  y: Dec;
  z: Dec;
  t: Dec;
  lstx: Dec;
  reg: Dec[]; // 0..9 = R0..R9; 10..19 = R.0..R.9 (R1..R6 = somatórios da estatística)
  tvm: Record<VarTVM, Dec>;
  begin: boolean;
  c: boolean;
  fix: number;
  f: boolean;
  g: boolean;
  erro: number | null;
  entrada: Entrada | null;
  liftOk: boolean;
  pend: Pendente | null;
  fluxos: Fluxo[];
  amortizados: number;
  /** a última tecla executada foi n/i/PV/PMT/FV/12×/12÷ (a próxima tecla financeira CALCULA) */
  ultimaFin: boolean;
  dmy: boolean;
  diaSemana: number | null;
  /** true = padrão HP (1,234.56); false = BR (1.234,56). */
  decimalHp: boolean;
  /** ON foi tocado: a próxima tecla decimal troca o formato. */
  aguardandoSep: boolean;
}

export interface EstadoCalculadora12C {
  display: string;
  pilha: { x: string; y: string; z: string; t: string };
  lstx: string;
  f: boolean;
  g: boolean;
  modo: 'BEG' | 'END';
  fix: number;
  /** flag C (juros compostos na fração de período) */
  c: boolean;
  erro: { codigo: number; mensagem: string } | null;
  entrando: boolean;
  registradores: string[];
  tvm: Record<VarTVM, string>;
  fluxos: { valor: string; vezes: number }[];
  formatoData: 'DMY' | 'MDY';
  /** Padrão da 12C (HP) ou brasileiro (BR). ON + tecla decimal troca. */
  formatoDecimal: 'HP' | 'BR';
  amortizados: number;
}

const ALIAS: Record<string, string> = {
  '×': '*', x: '*', '÷': '/', '−': '-', ',': '.', 'X<>Y': 'x<>y', 'x≷y': 'x<>y',
  RDOWN: 'R↓', INV: '1/x', POW: 'y^x', SQRT: '√x', EXP: 'e^x', DPCT: 'Δ%', 'ΔDYS': 'DDYS',
  'Σ+': 'SIGMA+', 'Σ-': 'SIGMA-', 'ŷ,r': 'YR', 'x̂,r': 'XR', 'x̄': 'MEDIA', s: 'DESVIO', 'x̄w': 'XW', 'n!': 'FAT',
  '12×': '12x',
};
const FISICAS = new Set([
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '*', '/', 'CHS', 'EEX', 'ENTER',
  'CLx', 'x<>y', 'R↓', '1/x', 'y^x', '%', 'Δ%', '%T', 'n', 'i', 'PV', 'PMT', 'FV', 'STO', 'RCL',
  'SST', 'R/S', 'ON',
]);
const MAPA_F: Record<string, string> = {
  n: 'AMORT', PV: 'NPV', PMT: 'RND', FV: 'IRR', '%T': 'SL', 'Δ%': 'SOYD', '%': 'DB',
  SST: 'CLEAR_SIGMA', 'x<>y': 'CLEAR_FIN', CLx: 'CLEAR_REG',
};
const MAPA_G: Record<string, string> = {
  n: '12x', i: '12÷', PV: 'CF0', PMT: 'CFj', FV: 'Nj', '7': 'BEG', '8': 'END', '4': 'D.MY',
  '5': 'M.DY', EEX: 'DDYS', CHS: 'DATE', 'y^x': '√x', '1/x': 'e^x', '%T': 'LN', 'Δ%': 'FRAC',
  '%': 'INTG', '0': 'MEDIA', '.': 'DESVIO', '1': 'XR', '2': 'YR', '6': 'XW', '3': 'FAT', '+': 'SIGMA+',
  '-': 'SIGMA-', ENTER: 'LSTx',
};
const VARS_TVM: VarTVM[] = ['n', 'i', 'PV', 'PMT', 'FV'].map((v) => v.toLowerCase() as VarTVM);

function novoDados(): Dados {
  return {
    x: ZERO, y: ZERO, z: ZERO, t: ZERO, lstx: ZERO,
    reg: Array.from({ length: 20 }, () => ZERO),
    tvm: { n: ZERO, i: ZERO, pv: ZERO, pmt: ZERO, fv: ZERO },
    begin: false, c: false, fix: 2, f: false, g: false, erro: null, entrada: null, liftOk: true,
    pend: null, fluxos: [], amortizados: 0, ultimaFin: false, dmy: false, diaSemana: null, decimalHp: true, aguardandoSep: false,
  };
}
function copiar(d: Dados): Dados {
  return {
    ...d,
    reg: [...d.reg],
    tvm: { ...d.tvm },
    entrada: d.entrada ? { ...d.entrada } : null,
    pend: d.pend ? { ...d.pend } : null,
    fluxos: d.fluxos.map((f) => ({ ...f })),
  };
}

export class Calculadora12C {
  private s: Dados = novoDados();
  private marcouFin = false;

  /** Restaura de `serializar()`. */
  static restaurar(json: string): Calculadora12C {
    const c = new Calculadora12C();
    const o = JSON.parse(json);
    if (!o || o.v !== 1) throw new Error('Estado serializado inválido');
    const d = (v: string) => new D(v);
    const s = c.s;
    s.x = d(o.x); s.y = d(o.y); s.z = d(o.z); s.t = d(o.t); s.lstx = d(o.lstx);
    s.reg = (o.reg as string[]).map(d);
    if (s.reg.length !== 20) throw new Error('Estado serializado inválido');
    s.tvm = { n: d(o.tvm.n), i: d(o.tvm.i), pv: d(o.tvm.pv), pmt: d(o.tvm.pmt), fv: d(o.tvm.fv) };
    s.begin = !!o.begin; s.c = !!o.c; s.fix = Math.min(9, Math.max(0, o.fix | 0));
    s.f = !!o.f; s.g = !!o.g; s.erro = o.erro ?? null; s.entrada = o.entrada ?? null;
    s.liftOk = !!o.liftOk; s.pend = o.pend ?? null;
    s.fluxos = (o.fluxos as { valor: string; vezes: number }[]).map((f) => ({ valor: d(f.valor), vezes: f.vezes }));
    s.amortizados = o.amortizados | 0; s.ultimaFin = !!o.ultimaFin; s.dmy = !!o.dmy; s.diaSemana = o.diaSemana ?? null;
    s.decimalHp = o.decimalHp !== false; s.aguardandoSep = !!o.aguardandoSep;
    return c;
  }

  serializar(): string {
    const s = this.s;
    const t = (v: Dec) => v.toString();
    return JSON.stringify({
      v: 1, x: t(s.x), y: t(s.y), z: t(s.z), t: t(s.t), lstx: t(s.lstx), reg: s.reg.map(t),
      tvm: { n: t(s.tvm.n), i: t(s.tvm.i), pv: t(s.tvm.pv), pmt: t(s.tvm.pmt), fv: t(s.tvm.fv) },
      begin: s.begin, c: s.c, fix: s.fix, f: s.f, g: s.g, erro: s.erro, entrada: s.entrada,
      liftOk: s.liftOk, pend: s.pend, fluxos: s.fluxos.map((f) => ({ valor: t(f.valor), vezes: f.vezes })),
      amortizados: s.amortizados, ultimaFin: s.ultimaFin, dmy: s.dmy, diaSemana: s.diaSemana, decimalHp: s.decimalHp,
    });
  }

  estado(): EstadoCalculadora12C {
    const s = this.s;
    const t = (v: Dec) => v.toString();
    const x = this.valorX();
    let display: string;
    const fmt = s.decimalHp ? 'HP' as const : 'BR' as const;
    if (s.erro !== null) display = `Error ${s.erro}`;
    else if (s.entrada) display = formatarEntrada(s.entrada.mant || '0', s.entrada.neg, s.entrada.exp, s.entrada.expNeg, fmt);
    else if (s.diaSemana !== null) display = this.formatarData(x);
    else display = formatarFix(x, s.fix, fmt);
    return {
      display,
      pilha: { x: t(x), y: t(s.y), z: t(s.z), t: t(s.t) },
      lstx: t(s.lstx),
      f: s.f, g: s.g, modo: s.begin ? 'BEG' : 'END', fix: s.fix, c: s.c,
      erro: s.erro === null ? null : { codigo: s.erro, mensagem: MENSAGENS_ERRO[s.erro] },
      entrando: s.entrada !== null,
      registradores: s.reg.map(t),
      tvm: { n: t(s.tvm.n), i: t(s.tvm.i), pv: t(s.tvm.pv), pmt: t(s.tvm.pmt), fv: t(s.tvm.fv) },
      fluxos: s.fluxos.map((f) => ({ valor: t(f.valor), vezes: f.vezes })),
      formatoData: s.dmy ? 'DMY' : 'MDY',
      formatoDecimal: s.decimalHp ? 'HP' : 'BR',
      amortizados: s.amortizados,
    };
  }

  // ---------------------------------------------------------------- teclas
  tecla(codigoBruto: string): void {
    const s = this.s;
    if (s.erro !== null) {
      // Qualquer tecla apenas limpa o erro (a pilha foi preservada).
      s.erro = null; s.f = false; s.g = false; s.pend = null;
      return;
    }
    const codigo = ALIAS[codigoBruto] ?? codigoBruto;
    const snap = copiar(s);
    try {
      s.diaSemana = null;
      this.marcouFin = false;
      this.despachar(codigo);
      // f/g e prefixos STO/RCL em aberto não mudam a marca; qualquer outra tecla a desliga
      // (as financeiras a ligam via marcouFin).
      if (this.marcouFin) this.s.ultimaFin = true;
      else if (codigo !== 'f' && codigo !== 'g' && !this.s.pend) this.s.ultimaFin = false;
    } catch (e) {
      if (!(e instanceof ErroHP)) throw e;
      this.s = snap;
      this.s.erro = e.codigo;
      this.s.f = false; this.s.g = false; this.s.pend = null;
    }
  }

  private despachar(codigo: string): void {
    const s = this.s;
    if (s.aguardandoSep) {
      s.aguardandoSep = false;
      if (codigo === '.') {
        s.decimalHp = !s.decimalHp;
        s.f = false; s.g = false;
        return;
      }
      // outra tecla: o ON era só prefixo; cai no fluxo normal
    }
    if (codigo === 'ON') { s.aguardandoSep = true; s.f = false; s.g = false; return; }
    if (s.pend && this.resolverPendente(codigo)) return;
    if (codigo === 'f') { s.f = true; s.g = false; return; }
    if (codigo === 'g') { s.g = true; s.f = false; return; }
    let nome: string | null = codigo;
    if (s.f || s.g) {
      const mapa = s.f ? MAPA_F : MAPA_G;
      if (mapa[codigo]) nome = mapa[codigo];
      else if (s.f && /^[0-9]$/.test(codigo)) nome = 'FIX' + codigo;
      else if (FISICAS.has(codigo)) nome = null;
      s.f = false; s.g = false;
    }
    if (nome !== null) {
      this.executar(nome);
      // só as teclas financeiras deixam a marca (executar() a liga de volta no fim delas)
    }
  }

  private resolverPendente(codigo: string): boolean {
    const s = this.s;
    const p = s.pend as Pendente;
    if (p.tipo === 'STO' && !p.op && ['+', '-', '*', '/'].includes(codigo)) { p.op = codigo as Pendente['op']; return true; }
    if (p.tipo === 'STO' && !p.op && !p.ponto && codigo === 'EEX') { s.c = !s.c; s.pend = null; return true; }
    if (codigo === '.' && !p.ponto) { p.ponto = true; return true; }
    if (/^[0-9]$/.test(codigo)) {
      const idx = Number(codigo) + (p.ponto ? 10 : 0);
      s.pend = null;
      if (p.tipo === 'STO') this.armazenar(idx, p.op);
      else this.empurrar(s.reg[idx]);
      return true;
    }
    if (p.tipo === 'RCL' && !p.ponto && (VARS_TVM as string[]).includes(codigo.toLowerCase()) && FISICAS.has(codigo)) {
      s.pend = null;
      this.empurrar(s.tvm[codigo.toLowerCase() as VarTVM]);
      return true;
    }
    s.pend = null; s.f = false; s.g = false; // sequência inválida: cancela e ignora
    return true;
  }

  // ------------------------------------------------------------- utilitários
  private valorX(): Dec {
    const e = this.s.entrada;
    if (!e) return this.s.x;
    return r10(new D(`${e.neg ? '-' : ''}${e.mant || '0'}e${e.exp === null || e.exp === '' ? 0 : (e.expNeg ? '-' : '') + e.exp}`));
  }
  private finalizar(): void {
    const s = this.s;
    if (s.entrada) { s.x = this.valorX(); s.entrada = null; s.liftOk = true; }
  }
  private levantar(): void { const s = this.s; s.t = s.z; s.z = s.y; s.y = s.x; }
  private empurrar(v: Dec): void {
    const s = this.s;
    this.finalizar();
    if (s.liftOk) this.levantar();
    s.x = this.validar(v);
    s.liftOk = true;
  }
  private validar(v: Dec, erro = 0): Dec {
    if (!v.isFinite() || estoura(v)) throw new ErroHP(erro);
    const r = r10(v);
    return r.abs().lt('1e-99') ? ZERO : r;
  }
  private binaria(fn: (y: Dec, x: Dec) => Dec): void {
    const s = this.s;
    this.finalizar();
    const r = this.validar(fn(s.y, s.x));
    s.lstx = s.x; s.x = r; s.y = s.z; s.z = s.t; s.liftOk = true;
  }
  private unaria(fn: (x: Dec) => Dec): void {
    const s = this.s;
    this.finalizar();
    const r = this.validar(fn(s.x));
    s.lstx = s.x; s.x = r; s.liftOk = true;
  }
  /** Resultado de dois valores (X e Y) consumindo o operando. */
  private dupla(vx: Dec, vy: Dec): void {
    const s = this.s;
    const a = this.validar(vx), b = this.validar(vy);
    s.lstx = s.x; s.x = a; s.y = b; s.liftOk = true;
  }
  private armazenar(idx: number, op: Pendente['op']): void {
    const s = this.s;
    this.finalizar();
    if (idx < 0 || idx > 19) throw new ErroHP(6);
    const x = s.x;
    if (!op) { s.reg[idx] = x; return; }
    const r0 = s.reg[idx];
    let r: Dec;
    if (op === '+') r = r0.plus(x);
    else if (op === '-') r = r0.minus(x);
    else if (op === '*') r = r0.times(x);
    else { if (x.isZero()) throw new ErroHP(0); r = r0.div(x); }
    s.reg[idx] = this.validar(r, 1);
  }
  private params(): ParamsTVM {
    const s = this.s;
    return { ...s.tvm, begin: s.begin, composto: s.c };
  }
  private formatarData(x: Dec): string {
    const s = this.s;
    const dt = lerData(x, s.dmy);
    const dd = String(dt.d).padStart(2, '0'), mm = String(dt.m).padStart(2, '0');
    return `${s.dmy ? dd : mm}-${s.dmy ? mm : dd}-${dt.y} ${s.diaSemana}`;
  }
  private somas(): Somas {
    const r = this.s.reg;
    return [r[1], r[2], r[3], r[4], r[5], r[6]];
  }

  // --------------------------------------------------------------- funções
  private executar(nome: string): void {
    const s = this.s;
    if (/^[0-9]$/.test(nome) || nome === '.' || nome === 'EEX') return this.entradaTecla(nome);
    if (/^FIX[0-9]$/.test(nome)) { this.finalizar(); s.fix = Number(nome[3]); return; }
    switch (nome) {
      case 'CHS':
        if (s.entrada) {
          if (s.entrada.exp !== null) s.entrada.expNeg = !s.entrada.expNeg;
          else s.entrada.neg = !s.entrada.neg;
        } else s.x = s.x.neg().isZero() ? ZERO : s.x.neg();
        return;
      case 'ENTER': this.finalizar(); this.levantar(); s.liftOk = false; return;
      case 'CLx': s.entrada = null; s.x = ZERO; s.liftOk = false; return;
      case 'x<>y': this.finalizar(); [s.x, s.y] = [s.y, s.x]; s.liftOk = true; return;
      case 'R↓': this.finalizar(); [s.x, s.y, s.z, s.t] = [s.y, s.z, s.t, s.x]; s.liftOk = true; return;
      case 'LSTx': this.empurrar(s.lstx); return;
      case '+': return this.binaria((y, x) => y.plus(x));
      case '-': return this.binaria((y, x) => y.minus(x));
      case '*': return this.binaria((y, x) => y.times(x));
      case '/': return this.binaria((y, x) => { if (x.isZero()) throw new ErroHP(0); return y.div(x); });
      case 'y^x':
        return this.binaria((y, x) => {
          if (y.isZero() && x.lte(0)) throw new ErroHP(0);
          if (y.isNeg() && !x.isInteger()) throw new ErroHP(0);
          return y.pow(x);
        });
      case '1/x': return this.unaria((x) => { if (x.isZero()) throw new ErroHP(0); return UM.div(x); });
      case '√x': return this.unaria((x) => { if (x.isNeg()) throw new ErroHP(0); return x.sqrt(); });
      case 'e^x': return this.unaria((x) => x.exp());
      case 'LN': return this.unaria((x) => { if (x.lte(0)) throw new ErroHP(0); return x.ln(); });
      case 'INTG': return this.unaria((x) => x.trunc());
      case 'FRAC': return this.unaria((x) => x.minus(x.trunc()));
      case 'ABS': return this.unaria((x) => x.abs());
      case 'RND': return this.unaria((x) => arredondar(x, s.fix));
      case 'FAT':
        return this.unaria((x) => {
          if (!x.isInteger() || x.isNeg() || x.gt(69)) throw new ErroHP(0);
          let r = UM;
          for (let k = 2; k <= x.toNumber(); k++) r = r.times(k);
          return r;
        });
      case '%': this.finalizar(); { const r = this.validar(s.y.times(s.x).div(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; } return;
      case 'Δ%':
        this.finalizar();
        if (s.y.isZero()) throw new ErroHP(0);
        { const r = this.validar(s.x.minus(s.y).div(s.y).times(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; }
        return;
      case '%T':
        this.finalizar();
        if (s.y.isZero()) throw new ErroHP(0);
        { const r = this.validar(s.x.div(s.y).times(CEM)); s.lstx = s.x; s.x = r; s.liftOk = true; }
        return;
      case 'STO': this.finalizar(); s.pend = { tipo: 'STO', op: null, ponto: false }; return;
      case 'RCL': this.finalizar(); s.pend = { tipo: 'RCL', op: null, ponto: false }; return;
      case 'n': case 'i': case 'PV': case 'PMT': case 'FV': return this.teclaTVM(nome.toLowerCase() as VarTVM);
      case '12x': this.finalizar(); { const v = this.validar(s.x.times(12)); s.x = v; s.tvm.n = v; s.amortizados = 0; s.liftOk = true; this.marcouFin = true; } return;
      case '12÷': this.finalizar(); { const v = this.validar(s.x.div(12)); s.x = v; s.tvm.i = v; s.amortizados = 0; s.liftOk = true; this.marcouFin = true; } return;
      case 'BEG': s.begin = true; return;
      case 'END': s.begin = false; return;
      case 'CLEAR_FIN':
        this.finalizar();
        s.tvm = { n: ZERO, i: ZERO, pv: ZERO, pmt: ZERO, fv: ZERO };
        s.fluxos = []; s.amortizados = 0;
        return;
      case 'CLEAR_REG': {
        const f = novoDados();
        Object.assign(s, { x: f.x, y: f.y, z: f.z, t: f.t, lstx: f.lstx, reg: f.reg, tvm: f.tvm, fluxos: f.fluxos, amortizados: 0, entrada: null, liftOk: true });
        return;
      }
      case 'CLEAR_SIGMA':
        this.finalizar();
        for (let k = 1; k <= 6; k++) s.reg[k] = ZERO;
        s.x = s.y = s.z = s.t = ZERO;
        s.liftOk = true;
        return;
      case 'CF0': this.finalizar(); s.fluxos = [{ valor: s.x, vezes: 1 }]; s.liftOk = true; return;
      case 'CFj':
        this.finalizar();
        if (s.fluxos.length === 0) throw new ErroHP(3);
        if (s.fluxos.length >= MAX_FLUXOS) throw new ErroHP(6);
        s.fluxos.push({ valor: s.x, vezes: 1 });
        return;
      case 'Nj': {
        this.finalizar();
        if (s.fluxos.length < 2) throw new ErroHP(3);
        if (s.x.isInteger() && s.x.gt(MAX_NJ)) throw new ErroHP(6);
        if (!s.x.isInteger() || s.x.lt(1)) throw new ErroHP(3);
        s.fluxos[s.fluxos.length - 1].vezes = s.x.toNumber();
        return;
      }
      case 'NPV': this.finalizar(); this.empurrar(npv(s.fluxos, s.tvm.i)); return;
      case 'IRR': { this.finalizar(); const r = this.validar(irr(s.fluxos), 7); s.tvm.i = r; this.empurrar(r); return; }
      case 'AMORT': {
        this.finalizar();
        const q = s.x;
        if (!q.isInteger() || q.isNeg()) throw new ErroHP(5);
        if (s.tvm.pmt.isZero()) throw new ErroHP(5);
        const nAntes = s.tvm.n.trunc();
        const r = amortizar({
          saldo: s.tvm.pv, pmt: s.tvm.pmt, i: s.tvm.i, begin: s.begin,
          jaAmortizados: nAntes.isNeg() ? 0 : nAntes.toNumber(), quantidade: q.toNumber(), casas: s.fix,
        });
        const novoPv = this.validar(r.saldo, 5);
        const novoN = this.validar(s.tvm.n.plus(q), 5);
        this.dupla(r.juros, r.principal);
        s.z = q;
        s.tvm.pv = novoPv;
        s.tvm.n = novoN; // a 12C soma as parcelas amortizadas ao registrador n
        s.amortizados += q.toNumber();
        return;
      }
      case 'D.MY': s.dmy = true; return;
      case 'M.DY': s.dmy = false; return;
      case 'DDYS': {
        this.finalizar();
        const d2 = lerData(s.x, s.dmy), d1 = lerData(s.y, s.dmy);
        this.dupla(new D(diasReais(d1, d2)), new D(dias30360(d1, d2)));
        return;
      }
      case 'DATE': {
        this.finalizar();
        const dt: Data = lerData(s.y, s.dmy);
        const nova = somarDias(dt, s.x.trunc().toNumber());
        this.binaria(() => escreverData(nova, s.dmy));
        s.diaSemana = diaDaSemana(nova);
        return;
      }
      case 'SL': case 'SOYD': case 'DB': {
        this.finalizar();
        const { n, pv, fv, i } = s.tvm;
        const r = nome === 'SL' ? sl(n, pv, fv, s.x) : nome === 'SOYD' ? soyd(n, pv, fv, s.x) : db(n, pv, fv, i, s.x);
        this.dupla(r.depreciacao, r.restante);
        return;
      }
      case 'SIGMA+': case 'SIGMA-': {
        this.finalizar();
        const sg = nome === 'SIGMA+' ? UM : UM.neg();
        const { x, y } = s;
        const inc = [sg, x.times(sg), x.times(x).times(sg), y.times(sg), y.times(y).times(sg), x.times(y).times(sg)];
        for (let k = 0; k < 6; k++) s.reg[k + 1] = s.reg[k + 1].plus(inc[k]);
        s.lstx = s.x; s.x = this.validar(s.reg[1]); s.liftOk = false;
        return;
      }
      case 'MEDIA': case 'DESVIO': {
        this.finalizar();
        const r = nome === 'MEDIA' ? media(this.somas()) : desvioAmostral(this.somas());
        const a = this.validar(r.y), b = this.validar(r.x);
        s.liftOk = true; this.empurrar(a); this.empurrar(b);
        return;
      }
      case 'XW': this.finalizar(); this.empurrar(mediaPonderada(this.somas())); return;
      case 'YR': {
        this.finalizar();
        const r = regressao(this.somas(), s.x);
        this.dupla(r.yEst, r.r);
        return;
      }
      case 'XR': {
        this.finalizar();
        const r = regressaoX(this.somas(), s.x);
        this.dupla(r.xEst, r.r);
        return;
      }
      default:
        return; // código desconhecido: ignorado
    }
  }

  private teclaTVM(v: VarTVM): void {
    const s = this.s;
    // Como a 12C: a tecla ARMAZENA o X quando houve digitação ou quando a tecla anterior não foi
    // financeira (ex.: `2 ENTER 3 + PV` grava 5); CALCULA quando a anterior foi n/i/PV/PMT/FV.
    if (s.entrada || !s.ultimaFin) {
      this.finalizar();
      s.tvm[v] = s.x;
      s.amortizados = 0;
      // gravar desabilita o stack lift (o próximo dígito substitui X), como ENTER/CLx
      s.liftOk = false;
      this.marcouFin = true;
      return;
    }
    let r = resolver(v, this.params());
    if (v === 'n') {
      // Como a 12C: n fracionário calculado é arredondado PARA CIMA (com tolerância a ruído numérico).
      const inteiro = r.toDecimalPlaces(0, D.ROUND_HALF_UP);
      r = r.minus(inteiro).abs().lt('1e-9') ? inteiro : r.ceil();
    }
    let valido: Dec;
    try { valido = this.validar(r, 5); } catch { throw new ErroHP(5); }
    s.tvm[v] = valido;
    s.amortizados = 0;
    this.empurrar(valido);
    this.marcouFin = true;
  }

  private entradaTecla(c: string): void {
    const s = this.s;
    if (!s.entrada) {
      if (s.liftOk) this.levantar();
      s.entrada = { mant: '', neg: false, exp: null, expNeg: false };
    }
    const e = s.entrada;
    if (c === 'EEX') {
      if (e.exp === null) { if (e.mant === '') e.mant = '1'; e.exp = ''; }
      return;
    }
    if (e.exp !== null) {
      if (c !== '.' && e.exp.length < 2) e.exp += c;
      return;
    }
    if (c === '.') {
      if (!e.mant.includes('.')) e.mant = (e.mant || '0') + '.';
      return;
    }
    if (e.mant.replace('.', '').length >= 10) return;
    e.mant = e.mant === '0' ? c : e.mant + c;
  }
}

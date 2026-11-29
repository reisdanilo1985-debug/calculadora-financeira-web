import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { Calculadora12C } from '@correcao/core';
import { TECLAS, codigoDoTeclado } from '@/components/hp12c/teclas';

const estadoApos = (...cods: string[]) => { const c = new Calculadora12C(); cods.forEach(k => c.tecla(k)); return c.serializar(); };

describe('layout 12C', () => {
  it('40 teclas físicas na grade 10×4 (ENTER ocupa duas linhas → 39 botões... + metade de baixo)', () => {
    // 10 colunas × 4 linhas = 40 células; ENTER ocupa 2 → 39 botões
    expect(TECLAS).toHaveLength(39);
    expect(new Set(TECLAS.map(t => t.id)).size).toBe(39);
  });
  it('toda tecla tem aria-label descritivo', () => {
    for (const t of TECLAS) expect(t.aria.length).toBeGreaterThan(0);
    expect(TECLAS.find(t => t.id === 'n')!.aria).toBe('n, tempo (número de períodos)');
    expect(TECLAS.find(t => t.id === 'PMT')!.aria).toBe('PMT, pagamento');
  });
  it('layout físico 10×4 na ordem da 12C (R/S, SST e ON visíveis; sem BEG/END/12× na linha 4)', () => {
    const ids = TECLAS.filter(t => !t.alta).map(t => t.id);
    const enter = TECLAS.find(t => t.alta)!;
    expect(enter.id).toBe('ENTER');
    expect(TECLAS.slice(0, 10).map(t => t.rotulo)).toEqual(['n', 'i', 'PV', 'PMT', 'FV', 'CHS', '7', '8', '9', '÷']);
    expect(TECLAS.slice(20, 26).map(t => t.rotulo)).toEqual(['R/S', 'SST', 'R↓', 'x↔y', 'CLx', 'ENTER']);
    expect(TECLAS.slice(30, 35).map(t => t.rotulo)).toEqual(['ON', 'f', 'g', 'STO', 'RCL']);
    expect(ids).not.toContain('BEG');
    expect(ids).not.toContain('END');
    expect(ids).not.toContain('12x');
  });
  it('legendas g das teclas numéricas seguem a HP 12C (1=x̂,r, 2=ŷ,r, 6=x̄w)', () => {
    const gDe = (id: string) => TECLAS.find(t => t.id === id)?.g;
    expect(gDe('7')).toBe('BEG');
    expect(gDe('8')).toBe('END');
    expect(gDe('9')).toBe('MEM');
    expect(gDe('4')).toBe('D.MY');
    expect(gDe('5')).toBe('M.DY');
    expect(gDe('6')).toBe('x̄w');
    expect(gDe('1')).toBe('x̂,r');
    expect(gDe('2')).toBe('ŷ,r');
    expect(gDe('3')).toBe('n!');
    expect(gDe('0')).toBe('x̄');
    expect(gDe('dot')).toBe('s');
    expect(gDe('sigma')).toBe('Σ−');
    // mapeamento no motor: g+1 estima x, g+2 estima y, g+6 média ponderada
    expect(estadoApos('g', '1')).toBe(estadoApos('XR'));
    expect(estadoApos('g', '2')).toBe(estadoApos('YR'));
    expect(estadoApos('g', '6')).toBe(estadoApos('XW'));
  });
  it('legendas f/g implementadas = função que o motor executa (f+tecla ≡ código direto da legenda)', () => {
    const DIRETO: Record<string, string> = {
      AMORT: 'AMORT', NPV: 'NPV', RND: 'RND', IRR: 'IRR', SL: 'SL', SOYD: 'SOYD', DB: 'DB', 'Σ': 'CLEAR_SIGMA', REG: 'CLEAR_REG', FIN: 'CLEAR_FIN',
      '12×': '12x', '12÷': '12÷', CF0: 'CF0', CFj: 'CFj', Nj: 'Nj', BEG: 'BEG', END: 'END', 'D.MY': 'D.MY', 'M.DY': 'M.DY', 'ΔDYS': 'DDYS', DATE: 'DATE',
      '√x': '√x', 'eˣ': 'e^x', LN: 'LN', FRAC: 'FRAC', INTG: 'INTG', 'x̄': 'MEDIA', s: 'DESVIO', 'x̂,r': 'XR', 'ŷ,r': 'YR', 'x̄w': 'XW', 'n!': 'FAT', 'Σ−': 'SIGMA-', LSTx: 'LSTx',
    };
    let conferidas = 0;
    for (const t of TECLAS) {
      const prep = ['5', 'ENTER', '3', 'ENTER', '2'];
      if (t.f && !t.fEmBreve) {
        expect(DIRETO[t.f], `legenda f ${t.f}`).toBeDefined();
        expect(estadoApos(...prep, 'f', t.codigo), `f ${t.id}`).toBe(estadoApos(...prep, DIRETO[t.f]));
        conferidas += 1;
      }
      if (t.g && !t.gEmBreve) {
        expect(DIRETO[t.g], `legenda g ${t.g}`).toBeDefined();
        const cod = t.codigoG ?? t.codigo;
        expect(estadoApos(...prep, 'g', cod), `g ${t.id}`).toBe(estadoApos(...prep, DIRETO[t.g]));
        conferidas += 1;
      }
    }
    expect(conferidas).toBeGreaterThanOrEqual(30);
  });
  it('legendas ainda não no motor estão visíveis e marcadas (o toque não executa outra função no lugar)', () => {
    const fPend = TECLAS.filter(t => t.fEmBreve).map(t => t.f);
    const gPend = TECLAS.filter(t => t.gEmBreve).map(t => t.g);
    expect(fPend).toEqual(expect.arrayContaining(['INT', 'PRICE', 'YTM', 'P/R', 'PRGM']));
    expect(gPend).toEqual(expect.arrayContaining(['MEM', 'PSE', 'BST', 'GTO', 'x≤y', 'x=0']));
    expect(TECLAS.filter(t => t.emBreve).map(t => t.id).sort()).toEqual(['SST', 'rs']);
    const prep = ['5', 'ENTER', '3', 'ENTER', '2'];
    const base = estadoApos(...prep);
    // f+INT (tecla i): prefixo some e o estado (exceto f) não executa juros/INT inventado
    const apos = estadoApos(...prep, 'f', 'i');
    expect(apos).toBe(base); // motor só limpa o prefixo
  });
});

describe('teclado físico', () => {
  it('mapeia dígitos, operadores, Enter, Backspace/Esc, f e g', () => {
    expect(codigoDoTeclado({ key: '7' })).toBe('7');
    expect(codigoDoTeclado({ key: ',' })).toBe('.');
    expect(codigoDoTeclado({ key: '*' })).toBe('*');
    expect(codigoDoTeclado({ key: 'Enter' })).toBe('ENTER');
    expect(codigoDoTeclado({ key: 'Backspace' })).toBe('CLx');
    expect(codigoDoTeclado({ key: 'Escape' })).toBe('CLx');
    expect(codigoDoTeclado({ key: 'f' })).toBe('f');
    expect(codigoDoTeclado({ key: 'a' })).toBeNull();
    expect(codigoDoTeclado({ key: 'c', ctrlKey: true })).toBeNull();
  });
});

describe('fluxo pela UI = motor', () => {
  it('2 ENTER 3 + = 5 e TVM 100000 PV, 1 i, 360 n → PMT', () => {
    const c = new Calculadora12C();
    ['2', 'ENTER', '3', '+'].forEach(k => c.tecla(k));
    expect(c.estado().display).toBe('5.00');
    const d = new Calculadora12C();
    ['1', '0', '0', '0', '0', '0', 'PV', '1', 'i', '3', '6', '0', 'n', 'PMT'].forEach(k => d.tecla(k));
    expect(d.estado().display).toBe('-1,028.61');
  });
  it('propriedade: serializar/restaurar após qualquer sequência de teclas dá o mesmo visor (persistência local)', () => {
    const cods = TECLAS.map(t => t.codigo);
    fc.assert(fc.property(fc.array(fc.constantFrom(...cods), { maxLength: 30 }), (seq) => {
      const c = new Calculadora12C();
      for (const k of seq) c.tecla(k);
      const r = Calculadora12C.restaurar(c.serializar());
      expect(r.estado().display).toBe(c.estado().display);
      expect(r.serializar()).toBe(c.serializar());
    }), { numRuns: 200 });
  });
});

import { rotuloAria } from '@/components/hp12c/teclas';
describe('rótulos falados com f/g (Etapa 13)', () => {
  const t = (id: string) => TECLAS.find(k => k.id === id)!;
  it('PV com f vira NPV, com g vira CF0; dígito com f vira FIX', () => {
    expect(rotuloAria(t('PV'), false, false)).toBe('PV, valor presente');
    expect(rotuloAria(t('PV'), true, false)).toMatch(/^NPV/);
    expect(rotuloAria(t('PV'), false, true)).toMatch(/^CF0/);
    expect(rotuloAria(t('5'), true, false)).toMatch(/^FIX 5/);
    expect(rotuloAria(t('f'), true, false)).toBe(t('f').aria);
  });
  it('toda tecla com legenda f ou g tem nome falado próprio na camada', () => {
    for (const k of TECLAS) {
      if (k.f) expect(rotuloAria(k, true, false)).toContain(k.f);
      if (k.g) expect(rotuloAria(k, false, true)).toContain(k.g);
    }
  });
});

describe('serialização — continuação (Etapa 13)', () => {
  it('restaurar no meio da sequência e continuar = sequência sem interrupção', () => {
    const cods = ['1', '0', '0', 'ENTER', '5', '+', 'PV', '2', 'i', 'FV', 'g', 'n', 'x<>y', '3', '-', 'STO', '4', 'RCL', '4', '*'];
    fc.assert(fc.property(fc.integer({ min: 0, max: cods.length }), corte => {
      const a = new Calculadora12C();
      cods.forEach(k => a.tecla(k));
      const b = new Calculadora12C();
      cods.slice(0, corte).forEach(k => b.tecla(k));
      const r = Calculadora12C.restaurar(b.serializar());
      cods.slice(corte).forEach(k => r.tecla(k));
      expect(r.serializar()).toBe(a.serializar());
    }), { numRuns: 60 });
  });
});

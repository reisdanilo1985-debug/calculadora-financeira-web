import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { deveCalcular } from '../src/lib/enterCalcula';
import { ABA_INDICES, GRUPOS_NAV, NAV_ITEMS, PRIMARY_TABS } from '../src/lib/navItems';
import { CALCULADORES, origemPremissa } from '../src/components/tesouraria/calcConfig';
import type { PremissasSnapshot } from '../src/lib/api';

const tecla = (tagName: string, type = 'text', extra = {}) =>
  deveCalcular({ key: 'Enter', target: { tagName, type } as unknown as EventTarget, ...extra });

describe('Enter calcula', () => {
  it('em campo de texto sim; em botão, lista, caixa de seleção e composição não', () => {
    expect(tecla('INPUT')).toBe(true);
    expect(tecla('BUTTON')).toBe(false);
    expect(tecla('TEXTAREA')).toBe(false);
    expect(tecla('INPUT', 'checkbox')).toBe(false);
    expect(tecla('INPUT', 'text', { repeat: true })).toBe(false);
    expect(tecla('INPUT', 'text', { defaultPrevented: true })).toBe(false);
    expect(tecla('INPUT', 'text', { nativeEvent: { isComposing: true } })).toBe(false);
  });
});

describe('menu', () => {
  it('todas as seções estão num grupo, na mesma ordem, sem a tela de manutenção dos índices', () => {
    expect(GRUPOS_NAV.flatMap(g => g.itens)).toEqual(NAV_ITEMS);
    expect(NAV_ITEMS.some(i => i.key === ABA_INDICES)).toBe(false);
    expect(PRIMARY_TABS.every(k => NAV_ITEMS.some(i => i.key === k))).toBe(true);
  });
});

describe('selo das taxas automáticas da Tesouraria', () => {
  const s = {
    proveniencia: {
      cdiAa: { fonte: 'BCB SGS 12', ts: '', flagDesatualizado: false, dataDado: '2026-12-21' },
      diPre: { fonte: 'ANBIMA ETTJ · 22/12/2026', ts: '', flagDesatualizado: false },
      cupomUsd: { fonte: 'manual (seed)', ts: '', flagDesatualizado: true },
      sofrAa: { fonte: 'FRED SOFR (LKG)', ts: '', flagDesatualizado: true, dataDado: '2026-12-18' },
    },
  } as unknown as PremissasSnapshot;
  const campo = (fonte: string) => ({ key: 'x', label: 'x', kind: 'percent' as const, fonte });

  it('mostra a data do dado, avisa valor fixo e fonte fora do ar', () => {
    expect(origemPremissa(campo('cdiAa'), s, {})).toEqual({ fixo: false, texto: 'BCB SGS 12, dado de 21/12/2026' });
    expect(origemPremissa(campo('diPre'), s, {})?.texto).toBe('ANBIMA ETTJ, dado de 22/12/2026');
    expect(origemPremissa(campo('cupomUsd'), s, {})?.fixo).toBe(true);
    expect(origemPremissa(campo('sofrAa'), s, {})?.texto).toContain('dado de 18/12/2026. Último valor');
  });

  it('todo campo com valor automático declara a fonte', () => {
    for (const c of CALCULADORES) for (const f of c.fields) if (f.premise) expect(f.fonte, `${c.nome}.${f.key}`).toBeTruthy();
  });
});

describe('botão âmbar', () => {
  it('o hover genérico (texto claro) não alcança o botão primário nem o destrutivo', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    const regra = css.split('\n').find(l => l.includes('.botao-tatil):hover:not(:disabled)') && l.includes("[aria-pressed='true']"))!;
    expect(regra).toContain(':not(.botao-tatil--primario)');
    expect(regra).toContain(':not(.botao-tatil--destrutivo)');
  });
});

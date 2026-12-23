/**
 * Correção de valores contra a Calculadora do Cidadão (Banco Central).
 *
 * CDI e Selic: resultados da própria Calculadora, consultada em 22/12/2026,
 * R$ 100.000,00 de 02/01/2025 a 02/01/2026: índice 1,14324227 e
 * R$ 114.324,23 nos dois.
 *
 * IGP-M (impressões da Calculadora do Cidadão publicadas por
 * universidades federais, opção "IGP-M (FGV)"):
 *   09/2023 a 09/2024: fator 1,04911110; R$ 27.600,00 viram R$ 28.955,47 (Unifap)
 *   12/2019 a 12/2025: fator 1,59368600; R$ 3.000.000,00 viram R$ 4.781.058,00 (Ufes)
 *
 * Variações mensais: série 28655 do SGS (10 casas), a que a Calculadora do
 * Cidadão usa. A 189 traz os mesmos meses arredondados em 2 casas e dá
 * R$ 28.954,00 e R$ 4.782.107,17.
 */

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { http, HttpResponse } from 'msw';
import { IndexType } from '@correcao/core';
import { server } from './setup';
import { createApp } from '../src/app';
import { closeDB, saveIndexData, getIndexData, getIndexSerie } from '../src/services/DatabaseService';
import { getIndexDataWithCache } from '../src/services/BCBService';

/** [MM/AAAA, variação % da série 28655]. */
const SERIE_28655: [string, string][] = [
  ['12/2019', '2.0918341273'],
  ['01/2020', '0.4770047108'],
  ['02/2020', '-0.0406433182'],
  ['03/2020', '1.2440600559'],
  ['04/2020', '0.8022976831'],
  ['05/2020', '0.2800407659'],
  ['06/2020', '1.5570051776'],
  ['07/2020', '2.2278336608'],
  ['08/2020', '2.7441632524'],
  ['09/2020', '4.3407948692'],
  ['10/2020', '3.2314190240'],
  ['11/2020', '3.2773938796'],
  ['12/2020', '0.9581082789'],
  ['01/2021', '2.5767096938'],
  ['02/2021', '2.5258540493'],
  ['03/2021', '2.9382654011'],
  ['04/2021', '1.5082790815'],
  ['05/2021', '4.0963346382'],
  ['06/2021', '0.6026434388'],
  ['07/2021', '0.7773304342'],
  ['08/2021', '0.6636872230'],
  ['09/2021', '-0.6394267335'],
  ['10/2021', '0.6428961406'],
  ['11/2021', '0.0183270517'],
  ['12/2021', '0.8708335357'],
  ['01/2022', '1.8175493284'],
  ['02/2022', '1.8329186734'],
  ['03/2022', '1.7407971295'],
  ['04/2022', '1.4112920585'],
  ['05/2022', '0.5216465488'],
  ['06/2022', '0.5852428264'],
  ['07/2022', '0.2061497277'],
  ['08/2022', '-0.6982939438'],
  ['09/2022', '-0.9460727559'],
  ['10/2022', '-0.9713808142'],
  ['11/2022', '-0.5645260502'],
  ['12/2022', '0.4479036259'],
  ['01/2023', '0.2117990777'],
  ['02/2023', '-0.0605089109'],
  ['03/2023', '0.0514293135'],
  ['04/2023', '-0.9500076932'],
  ['05/2023', '-1.8440398262'],
  ['06/2023', '-1.9298745069'],
  ['07/2023', '-0.7235649955'],
  ['08/2023', '-0.1356696852'],
  ['09/2023', '0.3664602486'],
  ['10/2023', '0.4979433562'],
  ['11/2023', '0.5931109340'],
  ['12/2023', '0.7399972218'],
  ['01/2024', '0.0717925542'],
  ['02/2024', '-0.5172111845'],
  ['03/2024', '-0.4668199499'],
  ['04/2024', '0.3091116564'],
  ['05/2024', '0.8908241444'],
  ['06/2024', '0.8140286879'],
  ['07/2024', '0.6075277475'],
  ['08/2024', '0.2853111965'],
  ['09/2024', '0.6229858492'],
  ['10/2024', '1.5215156563'],
  ['11/2024', '1.2968806562'],
  ['12/2024', '0.9355546153'],
  ['01/2025', '0.2682950862'],
  ['02/2025', '1.0608981699'],
  ['03/2025', '-0.3363784843'],
  ['04/2025', '0.2368053764'],
  ['05/2025', '-0.4881646067'],
  ['06/2025', '-1.6677194047'],
  ['07/2025', '-0.7663587800'],
  ['08/2025', '0.3568734454'],
  ['09/2025', '0.4159580961'],
  ['10/2025', '-0.3606222124'],
  ['11/2025', '0.2681883748'],
  ['12/2025', '-0.0149345033'],
];

/**
 * Taxa anual (% a.a.) do CDI e da Selic Over por vigência, do Copom de
 * 11/12/2024 ao de 18/06/2025. As séries 11 e 12 publicam a taxa diária em
 * % com 6 casas; a 1178, a anual com 2.
 */
const TAXA_AA: [string, number][] = [
  ['2024-12-12', 12.15], ['2025-01-30', 13.15], ['2025-03-20', 14.15], ['2025-05-08', 14.65], ['2025-06-20', 14.9],
];
function serieDiaria(serie: number, di: string, df: string) {
  const data = (s: string) => { const [d, m, a] = s.split('/').map(Number); return new Date(a, m - 1, d); };
  const out: { data: string; valor: string }[] = [];
  for (const d = data(di); d <= data(df); d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const aa = TAXA_AA.filter(([desde]) => iso >= desde).at(-1)?.[1];
    if (aa === undefined) continue;
    out.push({
      data: iso.split('-').reverse().join('/'),
      valor: serie === 1178 ? aa.toFixed(2) : ((Math.pow(1 + aa / 100, 1 / 252) - 1) * 100).toFixed(6),
    });
  }
  return out;
}

let consultas: { serie: number; di: string }[] = [];

beforeEach(() => {
  process.env.DATABASE_PATH = ':memory:';
  closeDB();
  consultas = [];
  server.use(
    http.get(/https:\/\/api\.bcb\.gov\.br\/dados\/serie\/bcdata\.sgs\.(\d+)\/dados/, ({ request }) => {
      const url = new URL(request.url);
      const serie = Number(url.pathname.match(/sgs\.(\d+)/)![1]);
      consultas.push({ serie, di: url.searchParams.get('dataInicial')! });
      if ([11, 12, 1178].includes(serie)) {
        return HttpResponse.json(serieDiaria(serie, url.searchParams.get('dataInicial')!, url.searchParams.get('dataFinal')!));
      }
      return HttpResponse.json(
        SERIE_28655.map(([mes, v]) => ({ data: `01/${mes}`, valor: serie === 189 ? Number(v).toFixed(2) : v }))
      );
    })
  );
});
afterAll(() => closeDB());

const corrigir = async (startDate: string, endDate: string, initialAmount: number, indexType = 'IGPM', dayCountBasis = 365) => {
  const r = await request(createApp()).post('/api/calcular').send({
    thesisType: 'CORRECAO_SIMPLES', indexType, startDate, endDate, initialAmount, dayCountBasis,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body;
};

describe('CDI e Selic = Calculadora do Cidadão', () => {
  it.each(['CDI', 'SELIC_OVER'])('%s, 02/01/2025 a 02/01/2026: índice 1,14324227 e R$ 114.324,23', async indexType => {
    const r = await corrigir('2025-01-02', '2026-01-02', 100_000, indexType, 252);
    expect(r.accumulatedFactor.toFixed(8)).toBe('1.14324227');
    expect(r.finalAmount.toFixed(2)).toBe('114324.23');
  });
});

describe('IGP-M = Calculadora do Cidadão', () => {
  it('09/2023 a 09/2024: R$ 27.600,00 viram R$ 28.955,47', async () => {
    const r = await corrigir('2023-09-01', '2024-10-01', 27600);
    expect(r.finalAmount.toFixed(2)).toBe('28955.47');
    expect(r.accumulatedFactor.toFixed(7)).toBe('1.0491111');
  });

  it('12/2019 a 12/2025: fator 1,593686 e R$ 3 milhões a menos de R$ 0,20 do Bacen', async () => {
    const r = await corrigir('2019-12-01', '2026-01-01', 3_000_000);
    expect(r.accumulatedFactor.toFixed(7)).toBe('1.5936860');
    // O Bacen multiplica pelo fator já arredondado (1,593686): R$ 4.781.058,00.
    expect(Math.abs(r.finalAmount - 4781058)).toBeLessThan(0.2);
  });

  it('cache gravado pela série antiga (189) é recarregado por inteiro, e só uma vez', async () => {
    saveIndexData(IndexType.IGPM, [
      { date: new Date(2023, 8, 1, 12), value: 0.37 },
      { date: new Date(2025, 11, 1, 12), value: -0.01 },
    ]);
    await getIndexDataWithCache(IndexType.IGPM, new Date(2023, 8, 1), new Date(2023, 8, 2));
    expect(consultas).toEqual([{ serie: 28655, di: '01/01/2000' }]);
    expect(getIndexData(IndexType.IGPM, new Date(2023, 8, 1), new Date(2023, 8, 2))[0].value).toBe(0.3664602486);
    expect(getIndexSerie(IndexType.IGPM)).toBe(28655);

    await getIndexDataWithCache(IndexType.IGPM, new Date(2023, 8, 1), new Date(2023, 8, 2));
    expect(consultas).toHaveLength(1);
  });
});

"""Gera fixtures.json de forma INDEPENDENTE do motor TS (Python Decimal + numpy_financial + numpy).
Uso: /tmp/venvnpf/bin/python gerar_fixtures.py > fixtures.json   (numpy_financial 1.1.0, numpy 2.5.5)
"""
import json, datetime as dt
from decimal import Decimal as D, getcontext, ROUND_HALF_UP
import numpy as np, numpy_financial as npf
getcontext().prec = 50
S = lambda v: format(v, '.12g') if isinstance(v, float) else str(v)
fx = {}

# TVM (END/BEG) — numpy_financial; i em %, resultados em float de 53 bits (comparar até ~1e-9 relativo)
fx['pmt_end'] = npf.pmt(0.01, 360, 100000)
fx['pmt_beg'] = npf.pmt(0.01, 360, 100000, when='begin')
fx['fv_end'] = npf.fv(0.02, 12, -100, -1000)
fx['fv_beg'] = npf.fv(0.02, 12, -100, -1000, when='begin')
fx['pv_end'] = npf.pv(0.01, 360, -1028.61, 0)
fx['pv_beg'] = npf.pv(0.01, 360, -1028.61, 0, when='begin')
fx['rate_end'] = npf.rate(360, -1028.61, 100000, 0) * 100
fx['rate_beg'] = npf.rate(360, -1028.61, 100000, 0, when='begin') * 100
fx['nper_end'] = npf.nper(0.01, -500, 10000)          # fracionário: a 12C arredonda para cima
fx['nper_beg'] = npf.nper(0.01, -500, 10000, 0, when='begin')

# n fracionário (n=2,5; i=2%; PV=1000; PMT=0) — fórmulas em Decimal
i = D('0.02'); pv = D(1000)
fx['frac_fv_simples'] = str(-(pv * (1 + i * D('0.5')) * (1 + i) ** 2))          # flag C desligado
fx['frac_fv_composto'] = str(-(pv * (1 + i) ** D('2.5')))                        # flag C ligado

# Fluxos
f1 = [-1000, 300, 400, 500, 600]
fx['irr_basico'] = npf.irr(f1) * 100
fx['npv_10'] = npf.npv(0.10, f1)
f2 = [-1000, 400, 400, 700]
fx['irr_nj'] = npf.irr(f2) * 100
fx['npv_nj_8'] = npf.npv(0.08, f2)

# AMORT: PV 100000, i 1%, n 360, PMT arredondado a 10 dígitos como a pilha; juros arredondados a 2 casas
def amort(pv, pmt, i, q, begin=False, casas=2):
    pv, pmt, i = D(pv), D(pmt), D(i) / 100
    J = P = D(0)
    for k in range(q):
        j = D(0) if (begin and k == 0) else -(pv * i).quantize(D(10) ** -casas, ROUND_HALF_UP)
        p = pmt - j
        pv += p; J += j; P += p
    return str(J), str(P), str(pv)
pmt10 = D(format(npf.pmt(0.01, 360, 100000), '.6f'))   # -1028.612597 (10 dígitos significativos)
fx['pmt10'] = str(pmt10)
fx['amort12_end'] = amort(100000, pmt10, 1, 12)
fx['amort12_beg'] = amort(100000, pmt10, 1, 12, begin=True)

# Datas
def d360(a, b):
    d1 = min(a.day, 30); d2 = 30 if (b.day == 31 and d1 == 30) else b.day
    return 360 * (b.year - a.year) + 30 * (b.month - a.month) + d2 - d1
a, b = dt.date(2004, 4, 28), dt.date(2026, 11, 29)
fx['ddys'] = [(b - a).days, d360(a, b)]
fx['date_add'] = [str(dt.date(2026, 11, 29) + dt.timedelta(days=90)), (dt.date(2026, 11, 29) + dt.timedelta(days=90)).isoweekday()]

# Depreciação: custo 10000, residual 1000, vida 5
cust, res, N = D(10000), D(1000), 5
base = cust - res
fx['dep_sl'] = [str(base / N), str(base - base / N * 2)]                 # ano 2
soma = N * (N + 1) // 2
dsoyd = lambda j: base * (N - j + 1) / soma
fx['dep_soyd'] = [str(dsoyd(2)), str(base - dsoyd(1) - dsoyd(2))]
val = cust; dd = None
for j in range(1, 4):
    dd = min(val * D(2) / N, max(val - res, D(0))); val -= dd
fx['dep_db'] = [str(dd), str(val - res)]                                  # ano 3, fator 200%

# Estatística
xs = np.array([1, 2, 3, 4, 5.0]); ys = np.array([2.1, 3.9, 6.2, 7.8, 10.1])
fx['est'] = {'xs': xs.tolist(), 'ys': ys.tolist(), 'xm': xs.mean(), 'ym': ys.mean(), 'sx': xs.std(ddof=1), 'sy': ys.std(ddof=1),
             'r': float(np.corrcoef(xs, ys)[0, 1]), 'yhat6': float(np.polyval(np.polyfit(xs, ys, 1), 6))}
print(json.dumps(fx, indent=1, default=float))

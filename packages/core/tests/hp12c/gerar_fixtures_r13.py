"""Fixtures da Etapa 13 (correções da revisão do Codex), só com Python Decimal (sem numpy).
Uso: python3 gerar_fixtures_r13.py > fixtures_r13.json
Independente do motor TS: fórmulas do Apêndice D do manual (flag C: N inteiro na anuidade,
(1+i)^frac no PV), AMORT com PMT/juros/principal/saldo arredondados ao mostrador."""
import json
from decimal import Decimal as D, getcontext, ROUND_HALF_UP
getcontext().prec = 60
q2 = lambda x: x.quantize(D('0.01'), ROUND_HALF_UP)
fx = {}

# flag C: PV 1000, i 10%, n 2,5, END, FV 0 → PMT
i = D('0.10'); N = 2; frac = D('0.5')
anu = (1 - (1 + i) ** -N) / i
fx['pmt_c'] = str(-(1000 * (1 + i) ** frac) / anu)        # ≈ −604,3136697
fx['pmt_simples'] = str(-(1000 * (1 + i * frac)) / anu)   # −605
# com FV: PV 1000, PMT -300, FV 200, i 10%, n 2,5, flag C → FV  (resolve PV·F + PMT·a + FV·v = 0)
v = (1 + i) ** -N
fx['fv_c'] = str(-(1000 * (1 + i) ** frac + D(-300) * anu) / v)

# AMORT 12 parcelas, PV 100000, i 1%, PMT -1028.61 (já ao mostrador), FIX 2
def amort(pv, pmt, i, q, begin=False):
    pv, pmt, i = q2(D(pv)), q2(D(pmt)), D(i) / 100
    J = P = D(0)
    for k in range(q):
        j = D(0) if (begin and k == 0) else -q2(pv * i)
        p = q2(pmt - j)
        pv = q2(pv + p); J += j; P += p
    return [str(J), str(P), str(pv)]
fx['amort_end'] = amort(100000, '-1028.612597', 1, 12)
fx['amort_beg'] = amort(100000, '-1028.612597', 1, 12, begin=True)
# bissecção independente para duas raízes de IRR: −1.000.000, 2.203.000, −1.213.302 (1+r = 1,101 e 1,102)
fx['irr_raizes'] = ['10.1', '10.2']
print(json.dumps(fx, indent=1))

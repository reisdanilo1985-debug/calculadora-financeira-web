# Regra de arredondamento do cronograma (Price / SAC / Bullet)

**Decisão (28/11/2026).** O motor (`packages/core`, decimal.js) mantém precisão total e **não foi alterado nas fórmulas**. O cronograma exibido e exportado (tela, PDF, Excel) é montado na camada de apresentação por `packages/web/src/lib/cronograma.ts#montarCronograma`.

## Regra
1. Cada linha é arredondada a centavos (meio para cima, `Decimal.ROUND_HALF_UP`).
2. Juros de cada linha = juros **precisos do motor** arredondados (não recalculados sobre o saldo arredondado, para não acumular deriva).
3. Âncora: **Price** → parcela (todas = PMT arredondada; amortização = parcela − juros). **SAC/Bullet** → amortização (parcela = juros + amortização).
4. O saldo encadeia em centavos. A **última linha absorve a diferença**: amortização = saldo restante (saldo final 0,00) e juros = juros totais do motor arredondados − soma das demais; a parcela final acompanha.
5. Totais exibidos = somas das linhas exibidas. Logo Σ parcelas = total pago exibido, Σ amortização = principal, Σ juros = juros totais do motor (arredondados), por construção.

## Por que a diferença de R$ 0,93 (Price 100.000, 1% a.m., 360)
PMT exata = 1.028,6126… Arredondar cada parcela para 1.028,61 e somar 360 vezes dá R$ 370.299,60, enquanto o total do motor arredondado é R$ 370.300,53 (360 × 0,0026 ≈ R$ 0,93 perdidos). Pela regra, as 359 primeiras parcelas valem 1.028,61 e a última R$ 1.029,54 (absorve R$ 0,93); soma exibida = total exibido = **R$ 370.300,53**; juros R$ 270.300,53; saldo final 0,00.

## Escopo e limites
- O motor continua devolvendo precisão total (simulação); só o que é mostrado/exportado é liquidável em centavos.
- A diferença para o total do motor é ≤ 1 centavo (testado por propriedade); a última parcela pode divergir da precisa em alguns centavos (≈ n × 0,005 no pior caso).
- Carência: linhas com parcela 0 mantêm a identidade (`extra` = parcela − juros − amortização do motor); juros capitalizados entram no encadeamento do saldo.
- Testes: `packages/web/tests/cronograma.test.ts`.

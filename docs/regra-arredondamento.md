# Regra de arredondamento do cronograma (Price / SAC / Bullet)

**Decisão (28/11/2026).** O motor (`packages/core`, decimal.js) mantém precisão total e **não foi alterado nas fórmulas**. O cronograma exibido e exportado (tela, PDF, Excel) é montado na camada de apresentação por `packages/web/src/lib/cronograma.ts#montarCronograma`.

## Regra (revisada em 29/11/2026)
1. Juros de cada linha = **arredondamento acumulado** dos juros precisos do motor (a soma das linhas = juros totais do motor arredondados; cada linha a ≤ 1 centavo do exato). Não são recalculados sobre o saldo arredondado.
2. Âncora: **Price** → parcela (todas = PMT arredondada; amortização = parcela − juros). **SAC/Bullet** → amortização arredondada do motor.
3. O saldo encadeia em centavos. A **última linha absorve a diferença** (saldo final 0,00).
4. **Nunca negativo.** Se a âncora faria alguma amortização, parcela ou saldo negativo, ou deixaria a última parcela a mais de 1% (ou 2 centavos) das demais (ex.: R$ 100 em 600 parcelas), a amortização passa a ser o arredondamento acumulado da amortização precisa: os centavos se distribuem pelo prazo e as parcelas podem variar em 1 centavo. Resultado traz `centavosDistribuidos` e a nota é exibida.
5. Totais exibidos = somas das linhas exibidas.

## Carência (tipos A–D)
- **A/D** — juros capitalizados: coluna "Juros capitalizados" (soma ao saldo). Logo **Σ amortização = principal + juros capitalizados** (não apenas o principal).
- **B** — juros diferidos: colunas "Juros diferidos" (na carência) e "Diferidos pagos" (1ª parcela pós-carência). Os diferidos por linha usam arredondamento acumulado, então Σ diferidos exibidos = valor agregado cobrado.
- **C** — juros pagos na carência, sem colunas extras.
- Identidade de cada linha: `parcela = juros − capitalizados − diferidos + diferidos pagos + amortização`.
- Total pago exibido = principal + Σ juros arredondados; difere do total do motor (arredondado) em **no máximo 1 centavo** (testado A–D, Price/SAC/Bullet, prazos até 600).

## Por que a diferença de R$ 0,93 (Price 100.000, 1% a.m., 360)
PMT exata = 1.028,6126… Arredondar cada parcela para 1.028,61 e somar 360 vezes dá R$ 370.299,60, enquanto o total do motor arredondado é R$ 370.300,53 (360 × 0,0026 ≈ R$ 0,93 perdidos). Pela regra, as 359 primeiras parcelas valem 1.028,61 e a última R$ 1.029,54 (absorve R$ 0,93); soma exibida = total exibido = **R$ 370.300,53**; juros R$ 270.300,53; saldo final 0,00.

## Escopo e limites
- O motor continua devolvendo precisão total (simulação); só o que é mostrado/exportado é liquidável em centavos.
- Limite honesto: diferença para o total do motor ≤ 1 centavo; a última parcela pode divergir da precisa em alguns centavos (≈ n × 0,005 no pior caso, quando não há distribuição).
- Testes: `packages/web/tests/cronograma.test.ts`.

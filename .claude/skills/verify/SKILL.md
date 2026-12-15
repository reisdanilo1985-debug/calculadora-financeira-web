---
name: verify
description: Rotina de verificação do projeto (lint, build, testes unitários, e2e e auditoria de layout mobile/desktop). Use antes de declarar pronto, commitar ou abrir PR.
---

# Verificação — calculadora financeira

Rode na raiz do repo, nesta ordem (checagens baratas primeiro). Mostre a saída real; não declare
"passou" sem rodar.

1. `npm ci` (se `node_modules` estiver ausente ou desatualizado)
2. `npm run lint`
3. `npm run build` (core → api → web; inclui `tsc` do web)
4. `npm test` (vitest do core e do web + `scripts/test-api.mjs`)
5. `npm run test:e2e` — suíte Playwright completa (inclui a auditoria de layout). Usa o Chrome do
   sistema (`E2E_CHROME_PATH`, padrão `/usr/bin/google-chrome`); no CI, `E2E_BROWSER=playwright`.
6. Mudou UI/CSS? Rode também só a auditoria de layout, mais rápida:
   `npm run test:layout` (ou, com build já feito, `cd packages/web && npx playwright test --project=layout --no-deps`).
   - Screenshots de cada tela/largura: `LAYOUT_SHOTS=/tmp/shots npx playwright test --project=layout --no-deps`
   - Uma tela só: `npx playwright test --project=layout --no-deps -g "ptax-resultado"`

## Auditoria de layout (tests/e2e/layout-overflow.e2e.ts)
- Telas/estados: `packages/web/tests/e2e/layout/telas.ts` (registro único). Tela, aba, diálogo ou
  cálculo da Tesouraria novo → acrescente lá; o teste de cobertura falha se esquecer.
- Regras medidas no navegador: `layout/auditoria.js` (página larga, elemento fora da tela, filho
  excedendo o pai, texto recortado, ícone esmagado, botão com texto cortado, título espremido).
- Larguras: 360/390/412 (celular), 768 (tablet), 1280/1440 (desktop) e paisagem 740/844/915 (12C).
- Mocks determinísticos (sem rede externa): `layout/mocks.ts` + `layout/fixtures/`.
- Exceções: `ALLOWLIST` no spec, sempre com motivo.

Regras de revisão: `REVIEW.md` na raiz.

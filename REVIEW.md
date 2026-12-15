# REVIEW.md — regras de revisão

Classifique cada achado como **Importante** (bloqueia o merge), **Detalhe** (melhoria, não bloqueia)
ou **Pré-existente** (já estava no `main`; registrar, não exigir neste PR).

Rotina de verificação completa: `.claude/skills/verify/SKILL.md`.

## Layout (mobile primeiro)

**Regra: botões nunca excedem o contêiner; cabeçalhos com ações quebram no celular.**

- Título + botões/badges na mesma linha → use `<LinhaAcoes titulo={…} acoes={…} />`
  (`packages/web/src/components/ui/linha-acoes.tsx`, estilos `.linha-acoes` em `index.css`).
  Não escreva `flex items-center justify-between` com título e botão sem `flex-wrap` e `min-w-0`.
- `empilhar` (padrão) põe as ações embaixo, em largura total, abaixo de 640 px. Use
  `empilhar={false}` só para ações pequenas (ícone, badge) que cabem ao lado do título.
- Texto de botão pode quebrar; nunca use `whitespace-nowrap` em botão sem garantir que cabe em 360 px.
- Conteúdo largo de propósito (tabelas) vai dentro de contêiner rolável MARCADO: `overflow-x-auto`,
  `overflow-auto` ou `data-scroll-x`. Só essas marcas isentam a auditoria; `overflow-y-auto` sozinho
  (section, diálogos) NÃO isenta: o CSS computa overflow-x:auto, mas a auditoria continua cobrando os filhos
  e reporta `rolagem-horizontal-indevida` se o contêiner ganhar rolagem lateral.
- Recorte intencional de elemento sem texto: `data-auditoria-ignorar="motivo"` (motivo obrigatório) ou
  entrada comentada na `ALLOWLIST` (`tests/e2e/layout/auditar.ts`).

### Como rodar o teste de layout
```
npm run test:layout                                     # build + auditoria completa
cd packages/web && npx playwright test --project=layout --no-deps  # com build já feito
LAYOUT_SHOTS=/tmp/shots npx playwright test --project=layout --no-deps -g ptax   # com screenshots
```
O teste verifica todas as telas de `tests/e2e/layout/telas.ts` em 360/390/412/768/1280/1440 (e a
12C em paisagem). A mensagem de falha traz tela, largura, regra, seletor e medidas.

### Checklist de revisão (UI)
- [ ] `npm run test:layout` passou (ou a falha é Pré-existente e registrada)
- [ ] Tela/aba/diálogo novo foi incluído em `tests/e2e/layout/telas.ts` (o teste de cobertura cobra)
- [ ] Linhas título + ações usam `LinhaAcoes`; nada de `justify-between` sem quebra
- [ ] Sem `whitespace-nowrap`/largura fixa em px que estoure 360 px
- [ ] CSS novo de botão não derruba o alvo de toque de 44 px no celular (regra P1-3; `p1.e2e.ts` cobra)
- [ ] Toda entrada nova na `ALLOWLIST` do spec tem motivo e é exceção real (não esconde bug)
- [ ] Identidade visual preservada (âmbar sobre grafite, vidro, botões com relevo, 12C paisagem)
- [ ] Nenhum cálculo/regra de negócio alterado em PR de layout

### Testes da própria auditoria
`tests/e2e/layout-auditoria.e2e.ts` injeta defeitos (div/botão largo em `section.overflow-y-auto`, botão
só com ícone, input e svg recortados por `overflow-hidden`) e exige que sejam reportados; e um caso de
rolagem intencional que não pode falhar. Mexeu em `auditoria.js`? Rode esse arquivo também.

### Limitações conhecidas da auditoria
- Mede o DOM no Chromium; não captura diferenças de fonte/renderização do Safari/iOS real.
- "Título espremido" é heurística (largura < 96 px quebrando, ou 3+ linhas quando caberia em menos
  na largura da linha); pode deixar passar casos sutis.
- Estados cobertos são os de `telas.ts`, com dados sintéticos; textos reais muito mais longos
  (nomes de índices, mensagens da API) podem se comportar diferente.
- Não há tema claro no app (só o escuro e a variante "sem vidro"/alto contraste, que muda só cores).
- No `npm run test:e2e` a auditoria (projeto `layout`) roda depois dos e2e funcionais (projeto `e2e`,
  dependência): se algum e2e funcional falhar, o Playwright pula a auditoria nessa rodada — rode
  `npm run test:layout` à parte.
- Tooltips/menus que dependem de hover no desktop só são auditados quando listados em `telas.ts`.

## Regras gerais
- Regras de negócio e precisão numérica: ver `CLAUDE.md` (Decimal, bases 252/360/365 etc.).
- `packages/web/src/lib/api.ts` mantém a baseURL dinâmica via `VITE_API_URL`.
- Não alterar o teste que avalia a própria mudança para fazê-lo passar.

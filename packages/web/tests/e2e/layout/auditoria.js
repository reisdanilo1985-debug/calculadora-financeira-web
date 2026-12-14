// Auditoria de layout executada DENTRO da página (page.evaluate). Recebe a allowlist
// ([{ regra, seletor, motivo }]) e devolve a lista de problemas encontrados no estado atual.
// Regras (nomes usados nas mensagens e na allowlist):
//   pagina-larga      documentElement/body mais largo que a janela (rolagem horizontal)
//   fora-da-tela      elemento visível com right > innerWidth+1 ou left < -1
//   excede-o-pai      elemento em fluxo normal ultrapassa a caixa do pai (pai com overflow visível)
//   recortado         QUALQUER elemento visível (botão de ícone, input, svg, imagem, cartão, texto) que
//                     passa da borda de um ancestral overflow hidden/clip (texto com reticências/truncate/
//                     line-clamp é intencional), ou texto cortado pela própria caixa
//   rolagem-horizontal-indevida  contêiner (section, diálogo, cartão) com overflow-x auto/scroll NÃO
//                     marcado como rolável de propósito e com conteúdo mais largo que a caixa
//   icone-esmagado    ícone (svg.lucide) espremido por flex: largura < 60% da altura
//   botao-cortado     botão/aba cujo conteúdo é mais largo que a caixa (scrollWidth > clientWidth)
//   titulo-espremido  título (h1–h4, [role=heading]) com menos de 96 px quebrando linha, ou título de
//                     texto com 3+ linhas, mais estreito que a linha (flex/grid) onde está, e que nela
//                     caberia em menos linhas (ex.: título ao lado de botões, numa coluna estreita)
// Exceções gerais (não são allowlist; valem para tudo):
//   - descendentes de contêiner rolável na horizontal DE PROPÓSITO: [data-scroll-x], .overflow-x-auto,
//     .overflow-auto, .overflow-x-scroll/.overflow-scroll e table. Atenção: overflow-y-auto sozinho
//     computa overflow-x:auto, mas NÃO é intenção horizontal (section/diálogos): nesses vale a regra
//     rolagem-horizontal-indevida e os descendentes continuam auditados;
//   - descendentes de ancestral overflow hidden/clip (exceto html/body, cujo overflow-x:hidden
//     mascararia justamente o bug) só escapam das regras fora-da-tela/excede-o-pai: quem passa da borda
//     do recorte é reportado pela regra recortado, em qualquer tipo de elemento;
//   - [data-auditoria-ignorar="motivo"]: isenta o elemento e a subárvore (motivo obrigatório; vazio = erro);
//   - elementos fixed inteiramente fora da tela (gaveta/toast escondidos de propósito) e .sr-only.
// O arquivo é uma expressão de função lida como texto pelo spec e avaliada no navegador.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
(allowlist) => {
  const W = window.innerWidth;
  const problemas = [];
  const raiz = new Set([document.documentElement, document.body]);
  const cs = (e) => getComputedStyle(e);
  const r1 = (n) => Math.round(n * 10) / 10;

  const seletor = (e) => {
    const partes = [];
    let n = e;
    for (let i = 0; i < 4 && n && !raiz.has(n); i++) {
      let p = n.tagName.toLowerCase();
      if (n.id && !/^:r/.test(n.id)) { partes.unshift(`${p}#${n.id}`); break; }
      const tid = n.getAttribute('data-testid');
      if (tid) p += `[data-testid="${tid}"]`;
      else {
        const cls = [...n.classList].filter((c) => !/[:[\]/]/.test(c)).slice(0, 3);
        if (cls.length) p += '.' + cls.join('.');
      }
      partes.unshift(p);
      n = n.parentElement;
    }
    return partes.join(' > ');
  };
  const texto = (e) => (e.getAttribute('aria-label') || e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const ignorado = (e) => { const i = e.closest('[data-auditoria-ignorar]'); return !!i && i.getAttribute('data-auditoria-ignorar').trim() !== ''; };
  const permitido = (e, regra) => ignorado(e) || allowlist.some((a) => (a.regra === regra || a.regra === '*') && e.closest(a.seletor));
  const reportados = new Set();
  const add = (e, regra, medidas) => {
    if (permitido(e, regra)) return;
    // só o elemento mais externo com problema (os filhos dele "herdam" o mesmo defeito)
    for (let a = e.parentElement; a; a = a.parentElement) if (reportados.has(a)) return;
    reportados.add(e);
    problemas.push({ regra, seletor: seletor(e), texto: texto(e), medidas });
  };

  // scrollWidth "limpo": sem descendentes absolute/fixed (ripple do toque, badges) e sem ::before/::after
  // (a ondulação .btn-ripple::after tem 220% da largura e fica no ponto do toque, recortada de propósito)
  if (!document.getElementById('auditoria-layout-estilo')) {
    const st = document.createElement('style');
    st.id = 'auditoria-layout-estilo';
    st.textContent = '[data-auditoria-medindo]::before,[data-auditoria-medindo]::after{display:none!important}';
    document.head.appendChild(st);
  }
  const scrollLimpo = (e) => {
    const fora = [...e.querySelectorAll('*')].filter((d) => ['absolute', 'fixed'].includes(cs(d).position));
    const antes = fora.map((d) => d.style.display);
    fora.forEach((d) => { d.style.display = 'none'; });
    e.setAttribute('data-auditoria-medindo', '');
    const sw = e.scrollWidth;
    e.removeAttribute('data-auditoria-medindo');
    fora.forEach((d, i) => { d.style.display = antes[i]; });
    return sw;
  };

  const visivel = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = cs(e);
    if (s.visibility === 'hidden' || s.display === 'none' || s.display === 'contents') return false;
    if (e.closest('.sr-only')) return false;
    return true;
  };

  // Rolagem horizontal de propósito (o CSS computa overflow-x:auto também para overflow-y-auto: só a marca vale)
  const SCROLL_X = '[data-scroll-x], .overflow-x-auto, .overflow-x-scroll, .overflow-auto, .overflow-scroll, table';
  const rolavelIntencional = (a) => ['auto', 'scroll'].includes(cs(a).overflowX) && a.matches(SCROLL_X);
  const recorta = (a) => ['hidden', 'clip'].includes(cs(a).overflowX);

  // Classifica ancestrais: rolável de propósito, recortado, fixed-fora-da-tela
  const isento = (e) => {
    for (let a = e.parentElement; a && !raiz.has(a); a = a.parentElement) {
      if (rolavelIntencional(a)) return 'rolavel';
      if (recorta(a)) return 'recortado';
    }
    for (let a = e; a && !raiz.has(a); a = a.parentElement) {
      if (cs(a).position === 'fixed') {
        const r = a.getBoundingClientRect();
        if (r.right <= 0 || r.left >= W) return 'fixed-fora';
        break;
      }
    }
    return null;
  };

  // 1) página mais larga que a janela
  const de = document.documentElement;
  if (de.scrollWidth > W) problemas.push({ regra: 'pagina-larga', seletor: 'html', texto: '', medidas: `scrollWidth=${de.scrollWidth} > innerWidth=${W}` });
  if (document.body.scrollWidth > W + 1) problemas.push({ regra: 'pagina-larga', seletor: 'body', texto: '', medidas: `body.scrollWidth=${document.body.scrollWidth} > innerWidth=${W} (mascarado por overflow-x:hidden)` });

  document.querySelectorAll('[data-auditoria-ignorar]').forEach((e) => {
    if (!e.getAttribute('data-auditoria-ignorar').trim()) problemas.push({ regra: 'ignorar-sem-motivo', seletor: seletor(e), texto: texto(e), medidas: 'data-auditoria-ignorar exige o motivo como valor do atributo' });
  });

  const todos = [...document.body.querySelectorAll('*')].filter((e) => !(e instanceof SVGElement && e.ownerSVGElement) && visivel(e));
  for (const e of todos) {
    const r = e.getBoundingClientRect();
    const isen = isento(e);
    const s = cs(e);

    // 1b) contêiner que ficou com rolagem horizontal sem ser de propósito (section/diálogo/cartão)
    if (['auto', 'scroll'].includes(s.overflowX) && !e.matches(SCROLL_X) && isen !== 'fixed-fora'
      && e.scrollWidth > e.clientWidth + 1 && scrollLimpo(e) > e.clientWidth + 1) {
      add(e, 'rolagem-horizontal-indevida', `scrollWidth=${scrollLimpo(e)} > clientWidth=${e.clientWidth} (overflow-x ${s.overflowX}; marque [data-scroll-x] se a rolagem for intencional)`);
      continue;
    }

    // 2) fora da tela
    if (!isen && (r.right > W + 1 || r.left < -1)) {
      add(e, 'fora-da-tela', `left=${r1(r.left)} right=${r1(r.right)} largura=${r1(r.width)} janela=${W}`);
      continue; // um problema por elemento basta
    }

    // 3) ultrapassa o pai (só em fluxo normal; absolute/fixed têm posicionamento próprio)
    const p = e.parentElement;
    if (!isen && p && !raiz.has(p) && s.position !== 'absolute' && s.position !== 'fixed' && cs(p).overflowX === 'visible' && !(e instanceof SVGElement)) {
      const pr = p.getBoundingClientRect();
      if (pr.width > 0 && (r.right > pr.right + 1 || r.left < pr.left - 1)) {
        add(e, 'excede-o-pai', `elemento ${r1(r.left)}→${r1(r.right)} (${r1(r.width)}px) | pai ${seletor(p)} ${r1(pr.left)}→${r1(pr.right)} (${r1(pr.width)}px)`);
        continue;
      }
    }

    // 3b) QUALQUER elemento recortado por um ancestral overflow hidden/clip (botão de ícone, input, svg,
    //     imagem, cartão, texto): compara com a caixa do ancestral que recorta. Texto com reticências é intencional.
    if (isen === 'recortado') {
      let a = e.parentElement;
      while (a && !raiz.has(a) && !recorta(a)) a = a.parentElement;
      if (a && !raiz.has(a) && s.textOverflow !== 'ellipsis' && !e.closest('[class*="truncate"], [class*="line-clamp"]')) {
        const ar = a.getBoundingClientRect();
        if (r.right > ar.right + 1 || r.left < ar.left - 1) {
          add(e, 'recortado', `${e.tagName.toLowerCase()} ${r1(r.left)}→${r1(r.right)} (${r1(r.width)}px) | recorte ${seletor(a)} ${r1(ar.left)}→${r1(ar.right)}`);
          continue;
        }
      }
    }

    // 3c) texto cortado pela PRÓPRIA caixa (overflow hidden/clip sem reticências)
    if (['hidden', 'clip'].includes(s.overflowX) && s.textOverflow !== 'ellipsis' && isen !== 'fixed-fora'
      && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.matches('[class*="truncate"], [class*="line-clamp"]')
      && e.scrollWidth > e.clientWidth + 1 && scrollLimpo(e) > e.clientWidth + 1) {
      add(e, 'recortado', `texto ${scrollLimpo(e)}px numa caixa de ${e.clientWidth}px (overflow ${s.overflowX})`);
      continue;
    }

    // 3d) ícone esmagado (svg de ícone espremido por flex: largura < 60% da altura)
    if (e instanceof SVGElement && e.classList.contains('lucide') && r.height >= 8 && r.width < r.height * 0.6) {
      add(e, 'icone-esmagado', `ícone ${r1(r.width)}x${r1(r.height)}px`);
      continue;
    }

    // 4) botão com texto cortado
    if (e.matches('button, [role=button], [role=tab], a.botao-tatil') && isen !== 'fixed-fora') {
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) {
        // decoração absoluta (ripple do toque, badges, ::after) não é "texto cortado": mede sem ela
        const sw = scrollLimpo(e);
        if (sw > e.clientWidth + 1) {
          add(e, 'botao-cortado', `scrollWidth=${sw} > clientWidth=${e.clientWidth}`);
          continue;
        }
      }
    }

    // 5) título espremido
    if (e.matches('h1, h2, h3, h4, [role=heading]') && isen !== 'fixed-fora') {
      const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
      const linhas = Math.max(1, Math.round((r.height - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)) / lh));
      if (r.width < 96 && linhas > 1) {
        add(e, 'titulo-espremido', `largura=${r1(r.width)}px < 96 com ${linhas} linhas`);
        continue;
      }
      // regra de linhas só para título de TEXTO (ícone + texto); títulos que embrulham botões/blocos
      // (ex.: cabeçalho de seção sanfonada) têm várias "linhas" por desenho
      const soTexto = [...e.querySelectorAll('*')].every((d) => d instanceof SVGElement || /^(SPAN|STRONG|EM|B|I|SMALL|ABBR|CODE|BR)$/.test(d.tagName));
      if (linhas >= 3 && soTexto) {
        // largura natural numa linha só
        const ws = e.style.whiteSpace;
        e.style.whiteSpace = 'nowrap';
        const natural = e.scrollWidth;
        e.style.whiteSpace = ws;
        // largura disponível: a da 1ª linha flex/grid (com 2+ filhos visíveis) acima do título
        let disponivel = r.width;
        let a = e.parentElement;
        for (let i = 0; i < 4 && a && !raiz.has(a); i++, a = a.parentElement) {
          const sa = cs(a);
          const emLinha = (sa.display.includes('flex') && !sa.flexDirection.startsWith('column')) || (sa.display.includes('grid') && sa.gridTemplateColumns.split(' ').length > 1);
          if (emLinha && [...a.children].filter((c) => c.getBoundingClientRect().width > 0).length > 1) {
            disponivel = a.clientWidth - parseFloat(sa.paddingLeft) - parseFloat(sa.paddingRight);
            break;
          }
        }
        const possiveis = Math.max(1, Math.ceil(natural / Math.max(disponivel, 1)));
        // espremido = mais estreito que a linha onde está E quebrando mais do que precisaria nela
        if (linhas > possiveis && disponivel > r.width * 1.15) add(e, 'titulo-espremido', `${linhas} linhas em ${r1(r.width)}px; caberia em ${possiveis} na largura da linha (${r1(disponivel)}px; natural ${natural}px)`);
      }
    }
  }
  return problemas;
}

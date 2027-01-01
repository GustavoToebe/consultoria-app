import { moverPara, passoDaRolagem, type CaixaDoItem } from '../dominio/reordenar';

/**
 * A parte do arraste que só existe na web (plano `docs/planos/arrastar-com-copia-translucida.md`, D1): a cópia translúcida
 * que segue o ponteiro, o espaço tracejado na origem e a linha guia ficam numa camada no `document.body` (`position:
 * fixed`), por cima de tudo: nada as corta (rolagem, `overflow`, a coluna vizinha do Kanban). A cópia é um clone do DOM
 * do item (sem `id`, `data-testid` e fora da árvore de acessibilidade), não uma segunda renderização: não duplica campo,
 * nome acessível nem estado. Fora da web todas as funções daqui não fazem nada (o `ItemArrastavel` desenha no lugar).
 */

const naWeb = (no: unknown): no is HTMLElement => typeof HTMLElement !== 'undefined' && no instanceof HTMLElement;

/** Caixa do nó na janela agora (síncrona; na web o `measureInWindow` só responde no próximo ciclo). */
export function caixaNaWeb(no: unknown): CaixaDoItem | undefined {
  if (!naWeb(no)) return undefined;
  const r = no.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

/** O tempo de tudo que se ajeita no arraste: os irmãos cedendo o lugar e a cópia encaixando. */
export const DURACAO_DO_LUGAR = 150;

export interface LugarNaLista<K> {
  /** As caixas do começo do arraste, levadas pela rolagem: o destino é medido na ordem de antes, não na que se abriu. */
  caixas: () => ReadonlyMap<K, CaixaDoItem>;
  /** Abre o lugar em `para` (nulo: fecha). Falso quando o destino está fora do grupo do item: aí vale a linha guia. */
  abrir: (para: K | null) => boolean;
}

/**
 * O lugar que se abre durante o arraste de uma lista (22/12): os irmãos do item trocam de lugar pelo `order` do flex, então
 * quem recalcula a fileira (inclusive chips de larguras diferentes que quebram linha) é o navegador, e nada fica por cima de
 * nada. O DOM e o React não mudam: soltar aplica a ordem de verdade e o `order` sai. Os itens podem estar dentro de uma caixa
 * (a série pintada, a célula da grade); num grupo de exercícios, o membro só abre lugar dentro do grupo dele.
 */
export function abrirLugarNaWeb(nos: ReadonlyMap<number, unknown>, de: number, reduzido: boolean): (LugarNaLista<number> & { fechar: () => void }) | null {
  const els = Array.from({ length: nos.size }, (_, i) => nos.get(i)).filter(naWeb);
  if (els.length < 2 || els.length !== nos.size) return null;
  /** O ancestral comum dos itens `de..ate` e, de cada um, a caixa que é filha direta dele. */
  const familia = (inicio: number, fim: number) => {
    const membros = els.slice(inicio, fim + 1);
    let pai = membros[0].parentElement;
    while (pai && !membros.every((el) => pai!.contains(el))) pai = pai.parentElement;
    if (!pai) return null;
    const raiz = pai;
    const caixas = membros.map((el) => { let c = el; while (c.parentElement && c.parentElement !== raiz) c = c.parentElement; return c; });
    return { pai: raiz, inicio, fim, caixas };
  };
  let f = familia(0, els.length - 1);
  const grupo = f ? f.caixas.flatMap((c, i) => (c === f!.caixas[de] ? [i] : [])) : [];
  if (grupo.length > 1) f = familia(grupo[0], grupo[grupo.length - 1]);
  if (!f) return null;
  const { pai, inicio, fim, caixas } = f;
  const filhos = Array.from(pai.children).filter(naWeb);
  const daLista = new Set(caixas);
  const doComeco = els.map((el) => caixaNaWeb(el)!);
  const origem = pai.getBoundingClientRect();
  let aberto = de;
  return {
    caixas: () => {
      const agora = pai.getBoundingClientRect();
      return new Map(doComeco.map((c, i) => [i, { ...c, x: c.x + agora.left - origem.left, y: c.y + agora.top - origem.top }]));
    },
    abrir: (pedido) => {
      const fora = pedido !== null && (pedido < inicio || pedido > fim);
      const para = pedido === null || fora ? de : pedido;
      if (para !== aberto) {
        aberto = para;
        const nova = moverPara(caixas, de - inicio, para - inicio);
        // O solto que para no meio de um grupo passa por ele inteiro: subindo, o grupo fica depois; descendo, antes.
        const fila = para > de ? [...new Set(nova)] : [...new Set([...nova].reverse())].reverse();
        const antes = reduzido ? [] : filhos.map((el) => el.getBoundingClientRect());
        // Cada vaga da lista recebe o próximo da fila; o que não é item ("+ Sessão", o cabeçalho) fica onde está.
        let k = 0;
        filhos.forEach((el, i) => { (daLista.has(el) ? fila[k++] : el).style.order = String(i); });
        if (!reduzido) filhos.forEach((el, i) => {
          if (el === caixas[de - inicio]) return;
          el.getAnimations().forEach((a) => { if (a.id === ANIMACAO) a.cancel(); });
          const depois = el.getBoundingClientRect();
          const dx = antes[i].left - depois.left;
          const dy = antes[i].top - depois.top;
          if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { id: ANIMACAO, duration: DURACAO_DO_LUGAR, easing: 'ease-out' });
        });
      }
      return !fora;
    },
    fechar: () => filhos.forEach((el) => {
      el.getAnimations().forEach((a) => { if (a.id === ANIMACAO) a.cancel(); });
      el.style.order = '';
    }),
  };
}
const ANIMACAO = 'lugar-do-arraste';

/** Diz ao leitor de tela onde o item está enquanto se move pelo teclado (o react-native-web não implementa o anúncio). */
export function anunciar(texto: string) {
  if (typeof document === 'undefined') return;
  let regiao = document.getElementById(REGIAO);
  if (!regiao) {
    regiao = document.createElement('div');
    regiao.id = REGIAO;
    regiao.setAttribute('role', 'status');
    Object.assign(regiao.style, { position: 'fixed', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' });
    document.body.appendChild(regiao);
  }
  regiao.textContent = texto;
}
const REGIAO = 'anuncio-do-arraste';

export interface CoresDaCamada {
  superficie: string;
  sombra: string;
  bordaCampo: string;
  acao: string;
}

export interface CamadaDoArraste {
  /** Leva a cópia para o deslocamento do ponteiro desde o começo e redesenha o espaço da origem onde ele está agora. */
  mover: (dx: number, dy: number) => void;
  /** Linha guia de 2 px (coordenadas da janela) ou nenhuma. */
  guia: (caixa: CaixaDoItem | null) => void;
  /** O tracejado passa a marcar este nó (um destino fora da lista); nulo volta ao lugar do item. */
  sobre: (no: unknown) => void;
  /** `voar`: a cópia encaixa no lugar onde o item está agora (o novo, ou o de antes se nada mudou) e some; `sumir`: some já. */
  terminar: (fim: 'voar' | 'sumir', reduzido: boolean) => void;
}

const RAIO_DA_COPIA = 10;

function caixaFixa(estilo: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { position: 'fixed', pointerEvents: 'none', zIndex: '2147483000', boxSizing: 'border-box', ...estilo });
  document.body.appendChild(el);
  return el;
}

const posicionar = (el: HTMLElement, c: CaixaDoItem) => Object.assign(el.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` });

/**
 * Abre a camada para o item `no` (o nó do `ItemArrastavel`). Nulo fora da web. `lista` (22/12): o item sobe opaco, para os
 * nomes não se misturarem com os de baixo, e o tracejado, na cor de ação, marca onde ele vai cair (o nó acompanha o lugar que
 * se abre). `teclado`: não há ponteiro para seguir, então o próprio item anda e só o tracejado o marca.
 */
export function abrirCamada(no: unknown, cores: CoresDaCamada, { lista = false, teclado = false } = {}): CamadaDoArraste | null {
  if (!naWeb(no)) return null;
  const inicio = caixaNaWeb(no)!;
  const espaco = caixaFixa({ border: lista ? `2px dashed ${cores.acao}` : `1px dashed ${cores.bordaCampo}`, borderRadius: `${RAIO_DA_COPIA}px` });
  espaco.setAttribute('data-espaco-do-arraste', '');
  posicionar(espaco, inicio);
  let marcado: unknown = null;
  const acompanhar = () => { const agora = caixaNaWeb(marcado ?? no); if (agora) posicionar(espaco, agora); };
  const sobre = (alvo: unknown) => {
    marcado = alvo;
    acompanhar();
  };
  const linha = caixaFixa({ backgroundColor: cores.acao, borderRadius: '1px', display: 'none' });
  const guia = (c: CaixaDoItem | null) => {
    linha.style.display = c ? 'block' : 'none';
    if (c) posicionar(linha, c);
  };
  if (teclado) return { mover: acompanhar, guia, sobre, terminar: () => { espaco.remove(); linha.remove(); } };
  const copia = no.cloneNode(true);
  if (!naWeb(copia)) { espaco.remove(); linha.remove(); return null; }
  // O clone leva o atributo `value` dos campos, não o que foi digitado: copia o valor de agora.
  const campos = no.querySelectorAll('input, textarea');
  copia.querySelectorAll('input, textarea').forEach((c, i) => {
    const o = campos[i];
    if ((c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement) && (o instanceof HTMLInputElement || o instanceof HTMLTextAreaElement)) c.value = o.value;
  });
  for (const el of [copia, ...Array.from(copia.querySelectorAll('[id], [data-testid]'))]) {
    el.removeAttribute('id');
    el.removeAttribute('data-testid');
  }
  copia.setAttribute('aria-hidden', 'true');
  copia.setAttribute('inert', '');
  copia.setAttribute('data-copia-do-arraste', '');
  Object.assign(copia.style, {
    position: 'fixed', margin: '0', left: `${inicio.x}px`, top: `${inicio.y}px`, width: `${inicio.w}px`, height: `${inicio.h}px`,
    // Sem `scale` (26/11): com 1,02 em volta do centro, uma linha de 950 px saía 9,5 px para cada lado e 1 px para cima.
    opacity: lista ? '1' : '0.6', transform: 'translate(0px, 0px)', pointerEvents: 'none', zIndex: '2147483001',
    backgroundColor: cores.superficie, boxShadow: cores.sombra, borderRadius: `${RAIO_DA_COPIA}px`, overflow: 'hidden',
  });
  document.body.appendChild(copia);

  // Segurando: a mão fechada em qualquer lugar (o ponteiro fica preso ao item, que pode ter outro cursor) e sem selecionar texto.
  const cursor = document.createElement('style');
  cursor.textContent = '* { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }';
  document.head.appendChild(cursor);
  const opacidade = no.style.opacity;
  no.style.opacity = '0';

  let aberta = true;
  const fechar = () => {
    if (!aberta) return;
    aberta = false;
    espaco.remove();
    linha.remove();
    cursor.remove();
  };
  const devolver = () => {
    no.style.opacity = opacidade;
    copia.remove();
  };
  return {
    mover: (dx, dy) => {
      if (!aberta) return;
      copia.style.transform = `translate(${dx}px, ${dy}px)`;
      acompanhar();
    },
    guia: (c) => { if (aberta) guia(c); },
    sobre: (alvo) => { if (aberta) sobre(alvo); },
    terminar: (fim, reduzido) => {
      fechar();
      if (fim === 'sumir' || reduzido) return devolver();
      // Dois quadros: a lista já se redesenhou com a ordem nova quando a cópia mede o lugar de chegada.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!no.isConnected) return devolver();
        const r = no.getBoundingClientRect();
        copia.style.transition = `transform ${DURACAO_DO_LUGAR}ms ease-out, opacity ${DURACAO_DO_LUGAR}ms ease-out`;
        copia.style.transform = `translate(${r.left - inicio.x}px, ${r.top - inicio.y}px)`;
        copia.style.opacity = '1';
        setTimeout(devolver, DURACAO_DO_LUGAR + 20);
      }));
    },
  };
}

const rola = (valor: string) => valor === 'auto' || valor === 'scroll';

/** Os ancestrais que rolam na vertical, do mais próximo (o inspetor do editor tem rolagem própria) à página. */
function rolaveisDe(no: HTMLElement): HTMLElement[] {
  const todos: HTMLElement[] = [];
  for (let p = no.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    if (rola(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) todos.push(p);
  }
  return [...todos, document.documentElement];
}

/** A faixa que rola de lado (as abas e os chips no celular), se houver. */
function faixaRolavelDe(no: HTMLElement): HTMLElement | null {
  for (let p = no.parentElement; p; p = p.parentElement) {
    if (rola(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return p;
  }
  return null;
}

/**
 * Rolagem automática perto da borda de cima ou de baixo da área que rola, enquanto o ponteiro estiver lá (um laço por
 * quadro: com o mouse parado não há evento de movimento); com `deLado` (as listas), também nas pontas da faixa horizontal.
 * `aoRolar` roda a cada rolagem, também a da roda do mouse no meio do arraste, para o destino ser recalculado com as medidas novas. Nulo fora da web.
 *
 * `fora` (destinos fora da lista): quando a área de dentro já chegou ao fim, rola a de fora (a página), para alcançar a
 * aba da sessão ou a refeição que ficou acima; sobre um destino (`sobre`) ela para. A área e a fileira dos destinos (a
 * coluna das refeições, as abas no celular) também andam, com o ponteiro nelas.
 */
export function rolagemAutomatica(no: unknown, aoRolar: () => void, deLado = false, fora?: { no: unknown; sobre: () => boolean }): { ponteiro: (x: number, y: number) => void; parar: () => void } | null {
  if (!naWeb(no)) return null;
  const proprios = fora ? rolaveisDe(no) : rolaveisDe(no).slice(0, 1);
  const dosDestinos = fora && naWeb(fora.no) ? rolaveisDe(fora.no).filter((a) => !proprios.includes(a)) : [];
  const alvos = [...dosDestinos, ...proprios];
  const faixa = deLado ? faixaRolavelDe(no) : null;
  const faixaDeFora = fora && naWeb(fora.no) ? faixaRolavelDe(fora.no) : null;
  const pagina = (alvo: HTMLElement) => alvo === document.documentElement;
  const area = (alvo: HTMLElement) => {
    if (pagina(alvo)) return { topo: 0, base: window.innerHeight };
    const r = alvo.getBoundingClientRect();
    return { topo: Math.max(0, r.top), base: Math.min(window.innerHeight, r.bottom) };
  };
  const cabe = (alvo: HTMLElement, v: number) => (v < 0 ? alvo.scrollTop > 0 : alvo.scrollTop + alvo.clientHeight < alvo.scrollHeight - 1);
  let ponto: { x: number; y: number } | null = null;
  let quadro = 0;
  const passo = () => {
    quadro = 0;
    if (ponto === null) return;
    const { x, y } = ponto;
    let v = 0;
    const parado = fora?.sobre() ?? false;
    const alvo = alvos.find((a) => {
      const dele = dosDestinos.includes(a);
      const r = dele ? a.getBoundingClientRect() : null;
      if (r ? x < r.left || x > r.right : parado) return false;
      v = passoDaRolagem(y, area(a));
      // Uma área só: como sempre, mesmo no fim dela.
      return v !== 0 && (!fora || cabe(a, v));
    });
    const deLadoEm = (f: HTMLElement | null, soDentro: boolean) => {
      const r = f?.getBoundingClientRect();
      if (!f || !r || (soDentro && (y < r.top || y > r.bottom))) return false;
      const h = passoDaRolagem(x, { topo: r.left, base: r.right });
      f.scrollLeft += h;
      return h !== 0;
    };
    const andouDeLado = [deLadoEm(faixa, false), deLadoEm(faixaDeFora, true)].some(Boolean);
    if (!alvo && !andouDeLado) return;
    if (alvo && pagina(alvo)) window.scrollBy(0, v);
    else if (alvo) alvo.scrollTop += v;
    quadro = requestAnimationFrame(passo);
  };
  document.addEventListener('scroll', aoRolar, true);
  // Os itens trocam de lugar embaixo do ponteiro: a ancoragem do navegador seguia um deles e a página pulava uma altura inteira.
  alvos.forEach((a) => a.style.setProperty('overflow-anchor', 'none'));
  return {
    ponteiro: (x, y) => {
      ponto = { x, y };
      if (!quadro) quadro = requestAnimationFrame(passo);
    },
    parar: () => {
      ponto = null;
      if (quadro) cancelAnimationFrame(quadro);
      quadro = 0;
      document.removeEventListener('scroll', aoRolar, true);
      // Dois quadros, como a cópia: soltar ainda redesenha a lista na ordem nova.
      requestAnimationFrame(() => requestAnimationFrame(() => alvos.forEach((a) => a.style.removeProperty('overflow-anchor'))));
    },
  };
}

/** Esc cancela o arraste, sem chegar à folha ou ao inspetor que estiver aberto por baixo. Devolve quem para de ouvir. */
export function ouvirEsc(aoCancelar: () => void): (() => void) | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const tecla = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    aoCancelar();
  };
  window.addEventListener('keydown', tecla, true);
  return () => window.removeEventListener('keydown', tecla, true);
}

/**
 * Segurar o chip com o dedo e então arrastar (22/12): o chip deixa a faixa rolar (`touch-action: manipulation`), então, com o
 * arraste já começado, é este ouvinte que impede o navegador de tomar o gesto para a rolagem. Precisa existir desde antes do
 * toque. Devolve quem para de ouvir.
 */
export function segurarRolagem(no: unknown, arrastando: () => boolean): (() => void) | undefined {
  if (!naWeb(no)) return undefined;
  const toque = (e: TouchEvent) => { if (arrastando() && e.cancelable) e.preventDefault(); };
  no.addEventListener('touchmove', toque, { passive: false });
  return () => no.removeEventListener('touchmove', toque);
}

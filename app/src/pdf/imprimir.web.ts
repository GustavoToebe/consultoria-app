import { ehDesktop } from '../plataforma/ambiente';
import type { Documento } from './html';

const ID = 'treinos-impressao';

/** Limpeza da impressão anterior: se o navegador não avisou o fim (cancelou sem `afterprint`), ela ainda está pendente. */
let limparAnterior: (() => void) | null = null;

/**
 * Web: o documento entra num bloco só de impressão dentro da própria página e o navegador abre "Imprimir / Salvar
 * como PDF". Sem iframe (a CSP do Caddy bloqueia `frame-src`) e sem `Print.printAsync`, que imprime a tela atual.
 */
export async function imprimir(d: Documento): Promise<void> {
  // Restaura o título e tira o ouvinte da impressão anterior, senão o `afterprint` desta restauraria o título dela.
  limparAnterior?.();
  document.getElementById(ID)?.remove();
  const bloco = document.createElement('div');
  bloco.id = ID;
  const estilo = document.createElement('style');
  estilo.textContent = `${d.css}
#${ID} { display: none; color-scheme: light; }
@media print {
  html, body { background: #fff !important; color: #000 !important; color-scheme: light !important; }
  body > *:not(#${ID}) { display: none !important; }
  #${ID} { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;
  const conteudo = document.createElement('div');
  conteudo.className = 'doc';
  conteudo.append(montarCorpo(d.corpo));
  bloco.append(estilo, conteudo);
  document.body.append(bloco);

  const tituloAnterior = document.title;
  document.title = d.titulo; // vira o nome sugerido do arquivo ao salvar como PDF
  const limpar = () => {
    document.title = tituloAnterior;
    bloco.remove();
    window.removeEventListener('afterprint', limpar);
    if (limparAnterior === limpar) limparAnterior = null;
  };
  // Registrada antes de esperar as imagens: uma segunda chamada (duplo clique) já enxerga esta e a desfaz primeiro.
  limparAnterior = limpar;
  window.addEventListener('afterprint', limpar);
  let houveErro = false;
  try {
    await esperarImagens(conteudo);
    // Se outra impressão começou durante a espera, esta já foi desfeita: não imprime um bloco que não existe mais.
    if (limparAnterior !== limpar) return;
    window.print();
  } catch {
    // Falha ou cancelamento no diálogo de impressão (ex.: WebView2/WKWebView) nunca deve travar o editor.
    houveErro = true;
  } finally {
    if (ehDesktop() || houveErro) {
      limpar();
    }
  }
}

/**
 * O que um documento de impressão nunca precisa ter: o gerador não escreve nenhum destes. `svg` e `math` levam junto
 * `animate`/`set` (que trocam `href` por animação); `style` fora porque o atributo `style` basta (a faixa da marca usa).
 */
const ELEMENTOS_PROIBIDOS = 'script, style, iframe, object, embed, base, link, meta, form, svg, math, animate, set';
/** Atributos que carregam endereço. */
const ATRIBUTOS_DE_URL = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'data', 'poster', 'background', 'srcset', 'ping']);
const ESQUEMAS_PERMITIDOS = new Set(['http', 'https', 'mailto', 'blob']);

/**
 * Endereço permitido: relativo, âncora, http(s), mailto, blob ou `data:image/` raster (a logo). O navegador ignora tab e
 * quebra de linha dentro do esquema (`java&#9;script:`), então o teste olha o valor sem nenhum caractere de controle ou espaço.
 *
 * Única exceção a mais (decisão do Gustavo, 13/11, `docs/planos/avaliacao-fisica-visual.md`): o gráfico do PDF da avaliação
 * física é um SVG feito por nós e entra como `<img src="data:image/svg+xml;base64,...">`. `svgEmImg` só vale para o `src`
 * de um `<img>` e aceita exatamente esse prefixo com corpo base64, conferido no valor bruto (sem tab, quebra de linha nem espaço); SVG dentro de `<img>` não executa script nem carrega
 * recurso de fora. Em qualquer outro atributo ou elemento, e em qualquer outro `data:` (`text/html`, `svg+xml` sem base64),
 * continua bloqueado; o `<svg>` solto também continua sendo removido.
 */
const SVG_BASE64_EM_IMG = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]{1,500000}={0,2}$/;

function urlPermitida(valor: string, svgEmImg = false): boolean {
  const limpo = valor.replace(/[\x00-\x20]/g, '');
  const esquema = /^([a-z][a-z0-9+.-]*):/i.exec(limpo)?.[1].toLowerCase();
  if (!esquema) return true;
  if (esquema === 'data') return /^data:image\/(png|jpe?g|gif|webp)[;,]/i.test(limpo) || (svgEmImg && SVG_BASE64_EM_IMG.test(valor));
  return ESQUEMAS_PERMITIDOS.has(esquema);
}

/**
 * Lê o HTML do gerador num documento inerte (`DOMParser`: nada executa nem carrega) e devolve os nós já importados, sem
 * `innerHTML`. O texto do usuário já passa por `esc()` (pdf/html.ts); aqui fica a segunda barreira. Higieniza ANTES de
 * importar porque um `<script>` vindo do `DOMParser` e posto na página pode executar (o do `innerHTML` não): tira
 * elementos ativos, atributos `on*` e endereços fora da lista permitida.
 */
export function montarCorpo(html: string): DocumentFragment {
  const lido = new DOMParser().parseFromString(html, 'text/html');
  lido.querySelectorAll(ELEMENTOS_PROIBIDOS).forEach((e) => e.remove());
  for (const e of lido.body.querySelectorAll('*')) {
    for (const nome of e.getAttributeNames()) {
      const minusculo = nome.toLowerCase();
      const srcDeImg = e.localName === 'img' && minusculo === 'src';
      if (minusculo.startsWith('on') || (ATRIBUTOS_DE_URL.has(minusculo) && !urlPermitida(e.getAttribute(nome) ?? '', srcDeImg))) {
        e.removeAttribute(nome);
      }
    }
  }
  const fragmento = document.createDocumentFragment();
  for (const no of Array.from(lido.body.childNodes)) fragmento.append(document.importNode(no, true));
  return fragmento;
}

/** Prazo total para as imagens do documento; passado dele, imprime com o que carregou. */
export const LIMITE_IMAGENS_MS = 5000;

/** O que a espera usa de uma `<img>` (facilita o teste sem DOM). */
export interface ImagemParaEsperar {
  complete: boolean;
  addEventListener: (tipo: 'load' | 'error', ouvinte: () => void, opcoes: { once: true }) => void;
}

function esperarImagens(raiz: HTMLElement): Promise<void> {
  return esperarImagensTerminarem([...raiz.querySelectorAll('img')]);
}

/**
 * Espera cada imagem ainda pendente terminar: `load` ou `error` (imagem quebrada conta como terminada, senão a
 * impressão ficaria pendurada), com limite total de {@link LIMITE_IMAGENS_MS}. Imagem já `complete` é ignorada.
 */
export async function esperarImagensTerminarem(imagens: readonly ImagemParaEsperar[], limiteMs = LIMITE_IMAGENS_MS): Promise<void> {
  const pendentes = imagens.filter((i) => !i.complete);
  if (pendentes.length === 0) return;
  const terminadas = Promise.all(
    pendentes.map(
      (i) =>
        new Promise<void>((ok) => {
          i.addEventListener('load', () => ok(), { once: true });
          i.addEventListener('error', () => ok(), { once: true });
        }),
    ),
  );
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<void>((ok) => {
    relogio = setTimeout(ok, limiteMs);
  });
  try {
    await Promise.race([terminadas, prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

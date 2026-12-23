import fs from 'node:fs';
import path from 'node:path';

import type { Locator, Page } from '@playwright/test';

import { lerDimensoesPng, validarTextoMarketing, type ExcecaoTextoProduto } from '../verificador-marketing';
import { caixaParada } from '../../layoutEstavel';

/** Pixels CSS da janela. */
export interface Caixa {
  x: number;
  y: number;
  largura: number;
  altura: number;
}
export type Ponto = { x: number; y: number };
/** Locator (a caixa sai do `boundingBox()`), caixa explícita, ou vários locators (união das caixas). */
export type AlvoDeCaixa = Locator | Locator[] | Caixa;

export type Superficie = 'painel' | 'aluno' | 'publico' | 'android' | 'misto';

export interface ConfigFluxo {
  /** `P01`, `A02`, `D01`... */
  id: string;
  /** Slug da pasta: `capturas/videos/<ID>-<nome>/` (ex.: `serie-de-trabalho`). */
  nomeCurto: string;
  titulo: string;
  superficie: Superficie;
  tema?: 'escuro' | 'claro';
  /** A API simulada da sessão principal (`prepararTreinadoraAurora`/`prepararAlunoAurora` devolvem isto). */
  api?: { naoTratadas: string[]; errosDaPagina: string[] };
}

export interface OpcoesQuadro {
  /** Slug do passo (vira `NN-<passo>.png`). */
  passo: string;
  descricao: string;
  /** Região que mudou em relação ao quadro anterior (no 1º quadro, a região principal da tela). */
  foco: AlvoDeCaixa;
  /**
   * Elemento que será clicado/tocado PARA CHEGAR ao próximo quadro. Passe o locator ANTES de clicar: a caixa é medida
   * aqui, no layout deste quadro. `null`/omitido no último quadro ou quando o passo é digitar.
   */
  toque?: Locator | Caixa | null;
  /** Passo de digitar: o texto e, em `foco`, a caixa do campo. */
  digitado?: string;
  /** Outra página/contexto (ex.: janela 390 @ 3x dentro de um fluxo do painel). Padrão: a página do gravador. */
  page?: Page;
  excecoesProduto?: ExcecaoTextoProduto[];
  ignorarNaoTratadas?: boolean;
  /** Não tira o foco do elemento ativo antes do print (balões que dependem do foco). */
  manterFoco?: boolean;
  /** Seletor CSS do contêiner que rola, quando a detecção automática errar. */
  rolagemSeletor?: string;
  observacao?: string;
}

interface QuadroRegistrado {
  arquivo: string;
  descricao: string;
  rolagem_y: number;
  toque: Ponto | null;
  foco: Caixa;
  digitado?: string;
  /** Só quando a janela do quadro difere da do fluxo. */
  viewport?: { largura: number; altura: number; escala: number };
}

export function pastaVideos(): string {
  return path.resolve(__dirname, '../../../../capturas/videos');
}

/** Esconde barra de rolagem e cursor de texto. Chame ANTES do primeiro `goto` de cada página. */
export async function prepararPaginaParaVideo(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const css =
      '*{scrollbar-width:none!important;caret-color:transparent!important}*::-webkit-scrollbar{display:none!important}';
    const aplicar = () => {
      const pai = document.head ?? document.documentElement;
      if (!pai || document.getElementById('estilo-video')) return;
      const el = document.createElement('style');
      el.id = 'estilo-video';
      el.textContent = css;
      pai.appendChild(el);
    };
    aplicar();
    document.addEventListener('DOMContentLoaded', aplicar);
  });
}

async function caixaDe(alvo: AlvoDeCaixa | Locator | Caixa): Promise<Caixa> {
  if ('x' in alvo && 'largura' in alvo) return alvo;
  const lista = Array.isArray(alvo) ? alvo : [alvo as Locator];
  const caixas: Caixa[] = [];
  for (const loc of lista) {
    const b = await caixaParada(loc.first());
    if (!b) throw new Error(`Alvo sem caixa visível: ${String(loc)}`);
    caixas.push({ x: b.x, y: b.y, largura: b.width, altura: b.height });
  }
  const x = Math.min(...caixas.map((c) => c.x));
  const y = Math.min(...caixas.map((c) => c.y));
  const x2 = Math.max(...caixas.map((c) => c.x + c.largura));
  const y2 = Math.max(...caixas.map((c) => c.y + c.altura));
  return arredondar({ x, y, largura: x2 - x, altura: y2 - y });
}

function arredondar(c: Caixa): Caixa {
  const r = (n: number) => Math.round(n * 10) / 10;
  return { x: r(c.x), y: r(c.y), largura: r(c.largura), altura: r(c.altura) };
}

/** `scrollTop` do contêiner que rola de verdade (no RN-web quase nunca é o `window`). */
async function lerRolagem(page: Page, seletor?: string): Promise<number> {
  return page.evaluate((sel) => {
    const el = sel ? document.querySelector(sel) : null;
    if (el) return Math.round(el.scrollTop);
    let melhor: Element | null = null;
    let maior = 0;
    for (const e of Array.from(document.querySelectorAll('*'))) {
      const estilo = getComputedStyle(e);
      if (!/(auto|scroll)/.test(estilo.overflowY)) continue;
      const excesso = e.scrollHeight - e.clientHeight;
      if (excesso > 1 && e.scrollHeight > maior) {
        melhor = e;
        maior = e.scrollHeight;
      }
    }
    return Math.round(melhor ? melhor.scrollTop : window.scrollY);
  }, seletor);
}

/**
 * Grava os quadros de UM fluxo em `capturas/videos/<ID>-<nome>/` e, em `finalizar()`, o `fluxo.json`.
 * Uso: `const g = new GravadorFluxo(page, {...}); await g.quadro({...}); ...; await g.finalizar();`
 */
export class GravadorFluxo {
  private readonly pasta: string;
  private readonly quadros: QuadroRegistrado[] = [];
  private viewportDoFluxo: { largura: number; altura: number; escala: number } | null = null;

  constructor(
    private readonly page: Page,
    private readonly cfg: ConfigFluxo,
  ) {
    this.pasta = path.join(pastaVideos(), `${cfg.id}-${cfg.nomeCurto}`);
    fs.rmSync(this.pasta, { recursive: true, force: true });
    fs.mkdirSync(this.pasta, { recursive: true });
  }

  private async janela(page: Page) {
    return page.evaluate(() => ({
      largura: window.innerWidth,
      altura: window.innerHeight,
      escala: window.devicePixelRatio,
    }));
  }

  /** Estabiliza a página (fontes, imagens, aria-busy, foco, mouse fora da janela) como o gravador da rodada 1. */
  private async estabilizar(page: Page, o: OpcoesQuadro): Promise<void> {
    // mouse fora da janela: sem hover residual do clique anterior
    await page.mouse.move(-20, -20);
    if (!o.manterFoco) {
      await page.evaluate(() => {
        const ativo = document.activeElement;
        if (ativo instanceof HTMLElement) ativo.blur();
      });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('img')).every((img) => {
          const r = img.getBoundingClientRect();
          const visivel = r.width > 0 && r.height > 0 && getComputedStyle(img).visibility !== 'hidden';
          return !visivel || (img.complete && img.naturalWidth > 0);
        }),
      undefined,
      { timeout: 10_000 },
    );
    await page.waitForFunction(() => document.querySelectorAll('[aria-busy="true"]').length === 0, undefined, {
      timeout: 10_000,
    });
    await page.waitForTimeout(350);
    const texto = await page.evaluate(() => document.body.innerText || '');
    validarTextoMarketing(texto, {
      arquivo: `${this.cfg.id}/${o.passo}`,
      ordem: String(this.quadros.length + 1),
      tela: this.cfg.titulo,
      rota: page.url(),
      estado: o.descricao,
      excecoesProduto: o.excecoesProduto,
    });
    const api = this.cfg.api;
    if (api) {
      if (api.errosDaPagina.length > 0) {
        throw new Error(`Quadro ${this.cfg.id}/${o.passo} teve exceções na página:\n- ${api.errosDaPagina.join('\n- ')}`);
      }
      if (!o.ignorarNaoTratadas && api.naoTratadas.length > 0) {
        throw new Error(`Quadro ${this.cfg.id}/${o.passo} teve rotas de API não simuladas:\n- ${api.naoTratadas.join('\n- ')}`);
      }
    }
  }

  async quadro(o: OpcoesQuadro): Promise<void> {
    const page = o.page ?? this.page;
    await this.estabilizar(page, o);

    const numero = String(this.quadros.length + 1).padStart(2, '0');
    const arquivo = `${numero}-${o.passo}.png`;
    // Caixas medidas depois de estabilizar, no layout exato do PNG.
    const foco = await caixaDe(o.foco);
    let toque: Ponto | null = null;
    if (o.toque) {
      const c = await caixaDe(o.toque);
      toque = { x: Math.round(c.x + c.largura / 2), y: Math.round(c.y + c.altura / 2) };
    }
    const rolagem = await lerRolagem(page, o.rolagemSeletor);
    const janela = await this.janela(page);
    // O alvo do toque precisa estar visível neste quadro (role até ele ANTES de gravar); o foco, ao menos em parte.
    if (toque && (toque.x < 0 || toque.y < 0 || toque.x > janela.largura || toque.y > janela.altura)) {
      throw new Error(`${arquivo}: o alvo do toque (${toque.x},${toque.y}) está fora da janela ${janela.largura}x${janela.altura}; role até ele antes do quadro`);
    }
    if (foco.x + foco.largura <= 0 || foco.y + foco.altura <= 0 || foco.x >= janela.largura || foco.y >= janela.altura) {
      throw new Error(`${arquivo}: o foco está inteiro fora da janela ${janela.largura}x${janela.altura}`);
    }

    await page.screenshot({ path: path.join(this.pasta, arquivo), animations: 'disabled' });

    const dim = lerDimensoesPng(path.join(this.pasta, arquivo));
    const esperadaL = Math.round(janela.largura * janela.escala);
    const esperadaA = Math.round(janela.altura * janela.escala);
    if (dim.largura !== esperadaL || dim.altura !== esperadaA) {
      throw new Error(`${arquivo}: PNG ${dim.largura}x${dim.altura}, esperado ${esperadaL}x${esperadaA}`);
    }

    this.viewportDoFluxo ??= janela;
    const q: QuadroRegistrado = {
      arquivo,
      descricao: o.descricao,
      rolagem_y: rolagem,
      toque,
      foco,
      ...(o.digitado !== undefined ? { digitado: o.digitado } : {}),
    };
    const base = this.viewportDoFluxo;
    if (janela.largura !== base.largura || janela.altura !== base.altura || janela.escala !== base.escala) {
      q.viewport = janela;
    }
    this.quadros.push(q);
  }

  /**
   * `pagina-inteira.png`: a tela do topo ao fim. Chame DEPOIS dos quadros (altera a janela e restaura).
   * shortcut: cresce a janela até a altura do contêiner que rola, no máximo 16000 px de PNG; acima disso o PNG sai cortado, trocar por emendar faixas.
   */
  async paginaInteira(o: { page?: Page; rolagemSeletor?: string; nome?: string } = {}): Promise<void> {
    const page = o.page ?? this.page;
    const original = page.viewportSize();
    if (!original) throw new Error('paginaInteira: página sem viewport');
    const escala = (await this.janela(page)).escala;
    const altura = await page.evaluate((sel) => {
      const candidatos = sel
        ? [document.querySelector(sel)].filter(Boolean)
        : Array.from(document.querySelectorAll('*')).filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      let maior = 0;
      for (const e of candidatos as Element[]) maior = Math.max(maior, e.scrollHeight - e.clientHeight);
      return window.innerHeight + maior;
    }, o.rolagemSeletor);
    const alvo = Math.min(altura, Math.floor(16_000 / escala));
    await page.setViewportSize({ width: original.width, height: alvo });
    await page.waitForTimeout(500);
    await page.mouse.move(-20, -20);
    await page.screenshot({ path: path.join(this.pasta, o.nome ?? 'pagina-inteira.png'), animations: 'disabled' });
    await page.setViewportSize(original);
    await page.waitForTimeout(300);
  }

  async finalizar(): Promise<void> {
    if (this.quadros.length === 0) throw new Error(`${this.cfg.id}: nenhum quadro gravado`);
    const v = this.viewportDoFluxo!;
    const fluxo = {
      id: this.cfg.id,
      titulo: this.cfg.titulo,
      superficie: this.cfg.superficie,
      viewport: v,
      tema: this.cfg.tema ?? 'escuro',
      quadros: this.quadros,
    };
    // `viewport` do fluxo na ordem do roteiro: largura, altura, escala.
    fs.writeFileSync(path.join(this.pasta, 'fluxo.json'), `${JSON.stringify(fluxo, null, 2)}\n`, 'utf8');
  }
}

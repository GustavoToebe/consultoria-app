/* eslint-disable @typescript-eslint/no-require-imports */
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { numerosDoCartao, type ExercicioDaLista, type ModeloDoCartao, type Proporcao } from '../dominio/cartaoDoTreino';
import { CartaoDoTreino, rotuloDoCartao, type DadosDoCartao } from './CartaoDoTreino';

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type No = import('react-test-renderer').ReactTestRendererJSON;

/**
 * O cartão do treino desenhado (rodada 2 do APK, item 3): a lista mostra o nome do exercício e, embaixo, as séries feitas
 * por tipo com a bolinha; o rótulo acessível diz o mesmo. Com `CARTAO_SVG=<pasta>` grava o SVG de cada caso para conferir
 * a imagem (o PNG de verdade sai do e2e `capturas-cartao-do-treino-01-12`). Só dados fictícios.
 */
const t = (codigo: string, nome: string, cor: 'CIANO' | 'AZUL' | 'INDIGO' | 'MAGENTA' | 'VIOLETA' | null, quantidade: number) => ({ codigo, nome, cor, quantidade });
const CADEIRA: ExercicioDaLista = { nome: 'Cadeira flexora', tipos: [t('WARM_UP', 'Aquecimento', 'CIANO', 1), t('FEEDER', 'FS', 'AZUL', 2), t('WORKING', 'WS', 'INDIGO', 3)] };
const OUTROS: ExercicioDaLista[] = [
  { nome: 'Mesa flexora', tipos: [t('FEEDER', 'FS', 'AZUL', 1), t('WORKING', 'WS', 'INDIGO', 2), t('BACK_OFF', 'Back off', 'MAGENTA', 1)] },
  { nome: 'Stiff com halteres', tipos: [t('WORKING', 'WS', 'INDIGO', 1)] },
  { nome: 'Elevação pélvica na máquina com pausa no topo e banda nos joelhos', tipos: [t('WARM_UP', 'Aquecimento', 'CIANO', 1), t('WORKING', 'WS', 'INDIGO', 1)] },
  { nome: 'Agachamento livre', tipos: [t('WARM_UP', 'Aquecimento', 'CIANO', 2), t('FEEDER', 'FS', 'AZUL', 1), t('TOP_SET', 'Top set', 'VIOLETA', 1), t('WORKING', 'WS', 'INDIGO', 2), t('BACK_OFF', 'Back off', 'MAGENTA', 1), t('X', 'Tipo da casa', null, 1)] },
  { nome: 'Leg press 45°', tipos: [t('FEEDER', 'FS', 'AZUL', 1), t('WORKING', 'WS', 'INDIGO', 3)] },
  { nome: 'Cadeira extensora', tipos: [t('WORKING', 'WS', 'INDIGO', 2), t('BACK_OFF', 'Back off', 'MAGENTA', 2)] },
  { nome: 'Panturrilha em pé', tipos: [t('WORKING', 'WS', 'INDIGO', 3)] },
];

function dados(exercicios: ExercicioDaLista[]): DadosDoCartao {
  return {
    nomeDaConsultoria: 'Equipe Teste', corPrimaria: '#C62828', logo: null, foto: null, titulo: '12º treino', subtitulo: 'Posterior e pernas · 19/10',
    numeros: numerosDoCartao({ duracaoSegundos: 3900, volume: { valor: 5200, completo: true }, series: 13, unidade: 'kg' }), exercicios, via: true,
  };
}

function montar(d: DadosDoCartao, modelo: ModeloDoCartao, proporcao: Proporcao): No {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<CartaoDoTreino dados={d} modelo={modelo} proporcao={proporcao} largura={1080} />);
  });
  return raiz.toJSON() as No;
}

/** O texto de um nó `TSpan` (o react-native-svg o guarda em `content`). */
const conteudo = (no: No) => (no.type === 'RNSVGTSpan' && typeof no.props.content === 'string' ? no.props.content : null);

/** Os textos do desenho, na ordem. */
function textos(no: No | string): string[] {
  if (typeof no === 'string') return [no];
  const c = conteudo(no);
  return c != null ? [c] : (no.children ?? []).flatMap((f) => textos(f));
}

/** O SVG do desenho (os nós do react-native-svg viram as tags do SVG), para abrir no navegador. */
function paraSvg(no: No | string): string {
  if (typeof no === 'string') return no.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const c = conteudo(no);
  if (c != null) return paraSvg(c);
  const filhos = (no.children ?? []).map(paraSvg).join('');
  const tag = ({ RNSVGSvgView: 'svg', RNSVGRect: 'rect', RNSVGCircle: 'circle', RNSVGText: 'text' } as Record<string, string>)[no.type];
  if (!tag) return filhos;
  const p = no.props as Record<string, unknown>;
  const cor = (v: unknown) => (typeof v === 'number' ? `#${(v >>> 0).toString(16).padStart(8, '0').slice(2)}` : String(v));
  const atributos = Object.entries({
    viewBox: p.vbWidth ? `0 0 ${String(p.vbWidth)} ${String(p.vbHeight)}` : undefined, xmlns: tag === 'svg' ? 'http://www.w3.org/2000/svg' : undefined,
    width: tag === 'svg' ? 540 : p.width, height: tag === 'svg' ? undefined : p.height, x: Array.isArray(p.x) ? p.x[0] : p.x, y: Array.isArray(p.y) ? p.y[0] : p.y,
    cx: p.cx, cy: p.cy, r: p.r, rx: p.rx, fill: p.fill && typeof p.fill === 'object' ? cor((p.fill as { payload?: unknown }).payload) : undefined,
    'font-size': (p.font as { fontSize?: unknown } | undefined)?.fontSize, 'font-weight': (p.font as { fontWeight?: unknown } | undefined)?.fontWeight,
    'font-family': (p.font as { fontFamily?: unknown } | undefined)?.fontFamily, 'text-anchor': (p.font as { textAnchor?: unknown } | undefined)?.textAnchor,
  }).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}="${String(v)}"`).join(' ');
  return `<${tag} ${atributos}>${filhos}</${tag}>`;
}

function gravar(nome: string, no: No) {
  const pasta = process.env.CARTAO_SVG;
  if (pasta) writeFileSync(path.join(pasta, `${nome}.svg`), paraSvg(no));
}

describe('cartão do treino: lista com as séries feitas por tipo', () => {
  it('cada exercício com o nome e, embaixo, "Aquec. 1×", "FS 2×", "WS 3×"; com mais do que cabe, "+ N exercícios"', () => {
    for (const proporcao of ['9:16', '4:5'] as const) {
      for (const lista of [[CADEIRA, ...OUTROS.slice(0, 3)], [CADEIRA, ...OUTROS]]) {
        const no = montar(dados(lista), 'lista', proporcao);
        gravar(`lista-${lista.length}-${proporcao === '9:16' ? '9x16' : '4x5'}`, no);
        const ts = textos(no);
        expect(ts.slice(ts.indexOf('Cadeira flexora'), ts.indexOf('Cadeira flexora') + 4)).toEqual(['Cadeira flexora', 'Aquec. 1×', 'FS 2×', 'WS 3×']);
        expect(ts.some((x) => x.includes('6×'))).toBe(false);
      }
    }
    const feed = textos(montar(dados([CADEIRA, ...OUTROS.slice(0, 3)]), 'lista', '4:5'));
    expect(feed).toContain('+ 2 exercícios');
    // O agachamento tem seis tipos e quebra em duas linhas: no Stories cabem seis dos oito.
    const stories = textos(montar(dados([CADEIRA, ...OUTROS]), 'lista', '9:16'));
    expect(stories).toContain('Leg press 45°');
    expect(stories).toContain('+ 2 exercícios');
    expect(stories).toEqual(expect.arrayContaining(['Back off 1×', 'Tipo da casa 1×']));
  });

  it('"Foto com exercícios": a foto, os exercícios que cabem e os números; o leitor ouve os mesmos exercícios', () => {
    const d = { ...dados([CADEIRA, ...OUTROS]), foto: 'data:image/jpeg;base64,QUJD' };
    const ts = textos(montar(d, 'fotoLista', '9:16'));
    expect(ts).toEqual(expect.arrayContaining(['Equipe Teste', 'Cadeira flexora', 'WS 3×', 'Treino concluído', '12º treino', '65 min', '5.200 kg', '13', 'via Overtraining']));
    const mostrados = [CADEIRA, ...OUTROS].filter((e) => ts.some((x) => x === e.nome)).length;
    expect(mostrados).toBeGreaterThanOrEqual(3);
    expect(rotuloDoCartao(d, 'fotoLista', '9:16')).toMatch(/modelo Foto com exercícios, Stories 9:16.*Exercícios: Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS;.*e mais \d+ exercícios?\./);
  });

  it('rótulo acessível do "Lista": os exercícios mostrados com os tipos e "e mais N"; os outros modelos não listam', () => {
    const d = dados([CADEIRA, ...OUTROS.slice(0, 3)]);
    expect(rotuloDoCartao(d, 'lista', '4:5')).toBe(
      'Cartão do treino, modelo Lista de exercícios, Feed 4:5: 12º treino, Posterior e pernas · 19/10. Duração 1 hora e 5 minutos, volume 5.200 kg, 13 séries. '
        + 'Exercícios: Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS; Mesa flexora: 1 FS, 2 WS, 1 Back off; e mais 2 exercícios. Equipe Teste.',
    );
    expect(rotuloDoCartao(d, 'escuro', '4:5')).not.toMatch(/Exercícios:/);
    for (const modelo of ['marca', 'escuro', 'claro'] as const) gravar(`${modelo}-9x16`, montar(d, modelo, '9:16'));
  });
});

/** O nó `RNSVGText` que contém o texto (o `y` e a fonte ficam nele). */
function noDoTexto(no: No, alvo: string): No | null {
  if ((no.children ?? []).some((f) => typeof f !== 'string' && conteudo(f) === alvo)) return no;
  for (const f of no.children ?? []) {
    if (typeof f === 'string') continue;
    const achou = noDoTexto(f, alvo);
    if (achou) return achou;
  }
  return null;
}
const yDe = (no: No, alvo: string) => {
  const y = (noDoTexto(no, alvo)!.props as { y?: unknown }).y;
  return Number(Array.isArray(y) ? y[0] : y);
};
const fonteDe = (no: No, alvo: string) => Number(((noDoTexto(no, alvo)!.props as { font?: { fontSize?: unknown } }).font)?.fontSize);

describe('cartão do treino: só os números que existem (D3, 21/12)', () => {
  it('sem duração, sem volume e sem séries: nenhum "—" nem "0" no desenho nem no leitor de tela', () => {
    const d = { ...dados([]), numeros: numerosDoCartao({ duracaoSegundos: null, volume: null, series: 0, unidade: 'kg' }) };
    for (const modelo of ['marca', 'escuro', 'claro', 'lista'] as const) {
      for (const proporcao of ['9:16', '4:5'] as const) {
        const ts = textos(montar(d, modelo, proporcao));
        expect(ts).not.toContain('—');
        expect(ts).not.toContain('0');
        expect(ts.filter((x) => ['Duração', 'Volume', 'Séries'].includes(x))).toEqual([]);
      }
    }
    expect(rotuloDoCartao(d, 'marca', '9:16')).toBe('Cartão do treino, modelo Cor da marca, Stories 9:16: 12º treino, Posterior e pernas · 19/10. Equipe Teste.');
  });

  it('um número só fica maior que cada um dos três', () => {
    const tres = montar(dados([]), 'marca', '9:16');
    const so = montar({ ...dados([]), numeros: numerosDoCartao({ duracaoSegundos: 2400, volume: null, series: 0, unidade: 'kg' }) }, 'marca', '9:16');
    expect(textos(so)).toEqual(expect.arrayContaining(['40 min', 'Duração']));
    expect(textos(so)).not.toContain('Volume');
    expect(fonteDe(so, '40 min')).toBeGreaterThan(fonteDe(tres, '65 min'));
  });

  it('Stories e Feed sem o meio vazio: marca em cima, "Nº treino" no centro, números embaixo, "via Overtraining" no rodapé', () => {
    for (const [proporcao, altura] of [['9:16', 1920], ['4:5', 1350]] as const) {
      for (const modelo of ['marca', 'escuro', 'claro'] as const) {
        const no = montar(dados([]), modelo, proporcao);
        const marca = yDe(no, 'Equipe Teste');
        const titulo = yDe(no, '12º treino');
        const numero = yDe(no, '65 min');
        const via = yDe(no, 'via Overtraining');
        expect(marca).toBeLessThan(altura * 0.2);
        // O título fica no meio do cartão (±10% da altura), entre a marca e os números.
        expect(Math.abs(titulo - altura / 2)).toBeLessThan(altura * 0.1);
        expect(numero).toBeGreaterThan(altura * 0.8);
        expect(via).toBeGreaterThan(numero);
        // O vão acima do título e o vão abaixo do subtítulo são parecidos: nada espremido num lado.
        const acima = yDe(no, 'Treino concluído') - marca;
        const abaixo = numero - yDe(no, 'Posterior e pernas · 19/10');
        expect(Math.abs(acima - abaixo)).toBeLessThan(altura * 0.12);
      }
    }
  });

});

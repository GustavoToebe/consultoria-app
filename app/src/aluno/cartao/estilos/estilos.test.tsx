/* eslint-disable @typescript-eslint/no-require-imports */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { Emblema, FamiliaDoEmblema } from '../../../api/gamificacaoTipos';
import { conteudoDoCartao, type FontesDoConteudo } from '../../../dominio/conteudoDoCartao';
import { ESTILOS_DO_CARTAO, type EstiloComArte } from '../../../dominio/estilosDoCartao';
import { LAYOUTS_DO_CARTAO, ultimosSeteDias, type LayoutDoCartao } from '../../../dominio/layoutsDoCartao';
import type { Alfabeto } from '../../../dominio/letreiro';
import { ARTES, FONTES } from './artes';
import { CartaoEstilizado, pedidoDoEstilo } from './CartaoEstilizado';
import { TRACO_DO_EMBLEMA } from './EmblemaNoSvg';
import letras from './letras.json';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('uniwind', () => ({ Uniwind: { setTheme: jest.fn(), updateCSSVariables: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type No = import('react-test-renderer').ReactTestRendererJSON;

const ALFABETO = letras as Alfabeto;
const COM_ARTE = ESTILOS_DO_CARTAO.map((e) => e.id).filter((id): id is EstiloComArte => id !== 'padrao');

/** Os 57 emblemas como a API os escreve: um título novo lá entra aqui sozinho. */
const EMBLEMAS = [...readFileSync(path.resolve(__dirname, '../../../../../api/src/main/java/br/com/treinos/api/gamificacao/regras/Emblema.java'), 'utf8')
  .matchAll(/^\s+([A-Z_0-9]+)\((?:Familia\.)?([A-Z_]+), [\w.]+, \d+, (\d+), (\w+), "([^"]+)", "([^"]+)"\)/gm)]
  .map(([, tipo, familia, grau, raridade, titulo, descricao]) => ({ tipo, familia, grau: Number(grau), raridade, titulo, descricao }) as unknown as Emblema);

const FONTE: FontesDoConteudo = {
  nomeDaConsultoria: 'Equipe Teste', via: true, data: '2026-12-30',
  treino: {
    nome: 'Costas', titulo: '38º treino', sequencia: '2 semanas seguidas', dias: ultimosSeteDias('2026-12-30', new Map([['2026-12-30', []]])),
    numeros: [{ rotulo: 'Duração', valor: '52 min', falado: '52 minutos' }, { rotulo: 'Volume', valor: '8.240 kg', falado: '8.240 kg' }, { rotulo: 'Séries', valor: '18', falado: '18 séries' }] as never,
    exercicios: Array.from({ length: 8 }, (_, i) => ({ nome: `Exercício ${i + 1}`, tipos: [{ codigo: 'WORKING', nome: 'WS', cor: 'INDIGO' as const, quantidade: 3 }] })),
    melhores: [{ nome: 'Remada', recorde: true, serie: '60 kg × 8', aMais: '+2,5' }],
  },
  emblemas: EMBLEMAS.slice(0, 5), elo: { patente: { codigo: 'OURO', divisao: 2 } as never, nome: 'Ouro II', xp: '+55 XP hoje' },
};

function desenhar(estilo: EstiloComArte, fontes: FontesDoConteudo, layout: LayoutDoCartao, proporcao: '9:16' | '4:5', comFoto: boolean, emblema = true) {
  const pedido = { estilo, conteudo: conteudoDoCartao(fontes, layout, emblema), proporcao, comFoto };
  const { artes, familias } = pedidoDoEstilo(pedido);
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<CartaoEstilizado id="c" largura={360} {...pedido} foto="data:image/jpeg;base64,QUJD" carregado={{ imagens: Object.fromEntries(artes.map((a) => [a, 1])), letras: ALFABETO }} />);
  });
  const textos: string[] = [];
  const familiasUsadas = new Set<string>();
  /** O alto de cada letra do título (as dos letreiros são caminhos movidos por `translate`). */
  const altos: number[] = [];
  let imagens = 0;
  const visitar = (no: No | string | null) => {
    if (!no || typeof no === 'string') return;
    if (no.type === 'RNSVGTSpan' && typeof no.props.content === 'string') textos.push(no.props.content);
    if (no.type === 'RNSVGImage') imagens += 1;
    if (no.type === 'RNSVGPath' && Object.values(ALFABETO).some((serie) => Object.values(serie).some((l) => l.d === no.props.d))) altos.push((no.props.matrix as number[])[5]!);
    const familia = (no.props.font as { fontFamily?: string } | undefined)?.fontFamily;
    if (familia) familiasUsadas.add(familia);
    (no.children ?? []).forEach(visitar);
  };
  const json = raiz.toJSON() as No;
  visitar(json);
  return { textos, altos, imagens, artes, familias, familiasUsadas, rotulo: String(json.props.accessibilityLabel) };
}

describe('os seis estilos com arte', () => {
  it('cada opção, formato e fundo desenha com a arte e as fontes que pediu', () => {
    for (const estilo of COM_ARTE) {
      for (const { id } of LAYOUTS_DO_CARTAO) {
        for (const proporcao of ['9:16', '4:5'] as const) {
          for (const comFoto of [false, true]) {
            const d = desenhar(estilo, FONTE, id, proporcao, comFoto);
            for (const a of d.artes) expect(ARTES).toHaveProperty([a]);
            expect(d.imagens).toBe(comFoto ? 2 : 1);
            for (const f of d.familiasUsadas) {
              expect(FONTES).toHaveProperty([f]);
              expect(d.familias).toContain(f);
            }
            expect(d.rotulo).toContain(ESTILOS_DO_CARTAO.find((e) => e.id === estilo)!.rotulo);
            expect(d.rotulo.includes('com a sua foto')).toBe(comFoto);
          }
        }
      }
    }
  });

  it('enfeite fixo não afirma nada sobre o treino, e número que não existe não aparece', () => {
    const semNada: FontesDoConteudo = { ...FONTE, treino: { ...FONTE.treino!, titulo: 'Treino concluído', numeros: [] } };
    for (const estilo of COM_ARTE) {
      const fixos = desenhar(estilo, semNada, 'classico', '9:16', false).textos.join(' ');
      expect(fixos).not.toMatch(/ATENÇÃO|CARGA ALTA|PESADO|LENDÁRIO|—|\bkg\b|\bmin\b/i);
      const conquista = desenhar(estilo, { ...FONTE, treino: null, elo: null, emblemas: [EMBLEMAS[0]!] }, 'conquistas', '9:16', false).textos.join(' ');
      expect(conquista).not.toMatch(/80% DAS SEMANAS|6 PLANOS|Nº 06|ATENÇÃO|CARGA ALTA/i);
    }
  });

  it('Death metal com foto: o título fica embaixo, longe do rosto; no Feed, número e palavra na mesma linha', () => {
    for (const layout of ['classico', 'conquistas', 'elo'] as const) {
      const stories = desenhar('death-metal', FONTE, layout, '9:16', true).altos;
      expect(Math.min(...stories)).toBeGreaterThan(640 * 0.62);
      const feed = desenhar('death-metal', FONTE, layout, '4:5', true).altos;
      expect(feed.length).toBeGreaterThan(5);
      expect(Math.min(...feed)).toBeGreaterThan(450 * 0.66);
      // Uma linha: o alto das letras só varia o do arco.
      expect(Math.max(...feed) - Math.min(...feed)).toBeLessThan(6);
    }
    // O título comprido quebra em duas, sem subir.
    for (const e of EMBLEMAS) {
      const { altos } = desenhar('death-metal', { ...FONTE, treino: null, elo: null, emblemas: [e] }, 'conquistas', '4:5', true);
      expect(Math.min(...altos)).toBeGreaterThan(450 * 0.66);
    }
  });

  it('os 57 títulos: nenhum cortado, e o letreiro tem todas as letras', () => {
    expect(EMBLEMAS).toHaveLength(57);
    for (const e of EMBLEMAS) {
      for (const letra of e.titulo.toLocaleUpperCase('pt-BR').replace(/ /g, '')) expect(`${letra}: ${letra in ALFABETO.limpa}`).toBe(`${letra}: true`);
      for (const estilo of COM_ARTE) {
        for (const comFoto of [false, true]) {
          expect(desenhar(estilo, { ...FONTE, treino: null, elo: null, emblemas: [e] }, 'conquistas', '4:5', comFoto).textos.filter((t) => t.includes('…'))).toEqual([]);
        }
      }
    }
  });
});

it('os ícones dos emblemas são os do Lucide que `ui/Emblema` usa', () => {
  const ICONES: Record<FamiliaDoEmblema, string> = {
    PRESENCA: 'calendar-check', SEQUENCIA: 'flame', SEMANA: 'calendar-days', RECORDE: 'trophy', SERIES: 'dumbbell', MOBILIDADE: 'person-standing', CARDIO: 'footprints',
    CICLO: 'refresh-cw', ACOMPANHAMENTO: 'clipboard-check', TEMPO_DE_CASA: 'house', TURMA: 'messages-square', DIARIO: 'droplet', SECRETO: 'sparkles',
  };
  for (const [familia, nome] of Object.entries(ICONES)) {
    const fonte = readFileSync(path.resolve(__dirname, `../../../../node_modules/lucide-react-native/dist/esm/icons/${nome}.mjs`), 'utf8');
    const caminhos = [...fonte.matchAll(/["']?d["']?:\s*["']([^"']+)["']/g)].map(([, d]) => d!.replace(/^m(-?[\d.]+ -?[\d.]+) /, 'M$1l'));
    expect(caminhos.length + (/circle|rect/.test(fonte) ? 1 : 0)).toBeGreaterThan(0);
    for (const d of caminhos) expect(TRACO_DO_EMBLEMA[familia as FamiliaDoEmblema]).toContain(d);
  }
});

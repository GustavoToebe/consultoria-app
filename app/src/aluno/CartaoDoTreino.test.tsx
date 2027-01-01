/* eslint-disable @typescript-eslint/no-require-imports */
import type { EmblemaDoCartao } from '../dominio/conquistasDoCartao';
import { conteudoDoCartao } from '../dominio/conteudoDoCartao';
import { fundosDisponiveis, numerosDoCartao, type ExercicioDaLista, type FundoDoCartao, type Proporcao } from '../dominio/cartaoDoTreino';
import { LAYOUTS_DO_CARTAO, ultimosSeteDias, type LayoutDoCartao } from '../dominio/layoutsDoCartao';
import { CartaoDoTreino, inicioDosTextosNaFoto, rotuloDoCartao, type DadosDoCartao } from './CartaoDoTreino';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('uniwind', () => ({ Uniwind: { setTheme: jest.fn(), updateCSSVariables: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type No = import('react-test-renderer').ReactTestRendererJSON;

/** Os quatro layouts do cartão do treino (21/12) desenhados, nos dois formatos e em cada fundo. Só dados fictícios. */
const t = (codigo: string, nome: string, cor: 'CIANO' | 'AZUL' | 'INDIGO' | 'MAGENTA' | null, quantidade: number) => ({ codigo, nome, cor, quantidade });
const TIPOS = [t('WARM_UP', 'Aquecimento', 'CIANO', 1), t('FEEDER', 'FS', 'AZUL', 2), t('WORKING', 'WS', 'INDIGO', 3)];
const exercicios = (n: number, nome = 'Cadeira'): ExercicioDaLista[] => Array.from({ length: n }, (_, i) => ({ nome: `${nome} ${i + 1}`, tipos: TIPOS }));
const HOJE = '2026-12-21';
const semana = (...datas: string[]) => ultimosSeteDias(HOJE, new Map(datas.map((d) => [d, []])));

const BASE: DadosDoCartao = {
  nomeDaConsultoria: 'Equipe Teste', corPrimaria: '#C62828', logo: null, foto: 'data:image/jpeg;base64,QUJD', titulo: '4º treino',
  linhaDoTreino: 'Segunda · Costas · 21/12', resumo: 'Costas · 21/12 · 52 min', resumoComVolume: 'Costas · 21/12 · 52 min · 8.240 kg',
  numeros: numerosDoCartao({ duracaoSegundos: 3120, volume: { valor: 8240, completo: true }, series: 18, unidade: 'kg' }),
  exercicios: exercicios(4),
  melhores: [
    { nome: 'Remada na máquina', recorde: true, serie: '60 kg × 8', aMais: '+2,5' },
    { nome: 'Puxada alta', recorde: false, serie: '70 kg × 10', aMais: null },
  ],
  dias: semana('2026-12-17', HOJE), sequencia: '2 semanas seguidas', via: true,
};
const ALTURA: Record<Proporcao, number> = { '9:16': 640, '4:5': 450 };
const PROPORCOES = ['9:16', '4:5'] as const;
const OS_QUATRO = LAYOUTS_DO_CARTAO.filter((l) => l.id !== 'conquistas' && l.id !== 'elo');

interface Escrito { texto: string; x: number; y: number; tamanho: number }

/** Os textos do desenho, na ordem (sem os contornos da sombra), com a posição. */
function escritos(d: DadosDoCartao, layout: LayoutDoCartao, fundo: FundoDoCartao, proporcao: Proporcao): Escrito[] {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<CartaoDoTreino dados={d} layout={layout} fundo={fundo} proporcao={proporcao} largura={360} />); });
  const um = (v: unknown) => Number(Array.isArray(v) ? v[0] : v);
  const visitar = (no: No | string, pai: No | null): Escrito[] => {
    if (typeof no === 'string') return [];
    if (no.type === 'RNSVGTSpan' && typeof no.props.content === 'string') {
      const p = pai!.props as { x: unknown; y: unknown; stroke?: unknown; font: { fontSize: unknown } };
      return p.stroke ? [] : [{ texto: no.props.content, x: um(p.x), y: um(p.y), tamanho: Number(p.font.fontSize) }];
    }
    return (no.children ?? []).flatMap((f) => visitar(f, no));
  };
  return visitar(raiz.toJSON() as No, null);
}
const textos = (...a: Parameters<typeof escritos>) => escritos(...a).map((e) => e.texto);

describe('cartão do treino: os quatro layouts', () => {
  it('em cada fundo e formato: consultoria em cima, "Overtraining" embaixo, nada fora da margem nem "—", "0" ou "…"', () => {
    for (const { id } of OS_QUATRO) {
      for (const proporcao of PROPORCOES) {
        for (const fundo of fundosDisponiveis(true)) {
          const es = escritos(BASE, id, fundo, proporcao);
          const H = ALTURA[proporcao];
          expect(es.find((e) => e.texto === 'EQUIPE TESTE')!.y).toBeLessThan(60);
          expect(es.find((e) => e.texto === 'Overtraining')!.y).toBeGreaterThan(H - 40);
          expect(es.some((e) => e.texto === '4º treino')).toBe(true);
          for (const e of es) {
            expect(e.y - e.tamanho).toBeGreaterThanOrEqual(20);
            expect(e.y).toBeLessThanOrEqual(H - 24);
            expect(e.x).toBeGreaterThanOrEqual(24);
            expect(e.x).toBeLessThanOrEqual(336);
            expect(e.texto).not.toMatch(/^—$|^0$|…/);
          }
        }
      }
    }
  });

  it('transparente: nada atrás, e todo texto, ícone, bolinha e dia com contorno', () => {
    const contornados = (layout: LayoutDoCartao, fundo: FundoDoCartao) => {
      let raiz!: import('react-test-renderer').ReactTestRenderer;
      Renderer.act(() => { raiz = Renderer.create(<CartaoDoTreino dados={BASE} layout={layout} fundo={fundo} proporcao="9:16" largura={360} />); });
      const nos: No[] = [];
      const visitar = (no: No | string) => {
        if (typeof no === 'string') return;
        nos.push(no);
        for (const f of no.children ?? []) visitar(f);
      };
      visitar(raiz.toJSON() as No);
      return {
        cheio: nos.some((n) => n.type === 'RNSVGRect' && Number(n.props.width) === 360 && Number(n.props.height) === 640),
        textos: nos.filter((n) => n.type === 'RNSVGText'),
        // Bolinhas, ícones (troféu e raio) e dias: o que leva traço.
        formas: nos.filter((n) => (n.type === 'RNSVGCircle' || n.type === 'RNSVGPath') && n.props.stroke).length,
      };
    };
    for (const { id } of OS_QUATRO) {
      const t = contornados(id, 'transparente');
      const escuro = contornados(id, 'escuro');
      expect(t.cheio).toBe(false);
      expect(escuro.cheio).toBe(true);
      // Cada texto vai duas vezes (o traço por baixo), menos as iniciais sobre a placa branca da logo.
      expect(t.textos.filter((n) => n.props.stroke).length).toBe(escuro.textos.length - 1);
      if (id !== 'classico') expect(t.formas).toBeGreaterThan(escuro.formas);
    }
  });

  it('sem duração, volume nem séries: nenhum número no desenho nem no leitor de tela; sem "Overtraining" quando desligado', () => {
    const d = { ...BASE, numeros: [], resumo: 'Costas · 21/12', resumoComVolume: 'Costas · 21/12', via: false };
    for (const { id } of OS_QUATRO) {
      const ts = textos(d, id, 'marca', '9:16');
      for (const x of ['Duração', 'Volume', 'Séries', '—', 'Overtraining']) expect(ts).not.toContain(x);
    }
    expect(rotuloDoCartao(d, 'classico', 'marca', '9:16')).toBe('Cartão do treino, layout Clássico, fundo Cor da marca, Stories 9:16: 4º treino, Segunda · Costas · 21/12. Equipe Teste.');
  });

  it('Clássico: um número só fica maior; sem foto o título vai ao centro, sem o meio vazio', () => {
    const fonte = (d: DadosDoCartao) => escritos(d, 'classico', 'marca', '9:16').find((e) => e.texto === '52 min')!.tamanho;
    expect(fonte({ ...BASE, numeros: BASE.numeros.slice(0, 1) })).toBeGreaterThan(fonte(BASE));
    for (const proporcao of PROPORCOES) {
      const y = (fundo: FundoDoCartao) => escritos(BASE, 'classico', fundo, proporcao).find((e) => e.texto === '4º treino')!.y / ALTURA[proporcao];
      expect(Math.abs(y('escuro') - 0.5)).toBeLessThan(0.1);
      expect(y('foto')).toBeGreaterThan(0.6);
    }
  });

  it('título e nomes compridos aparecem inteiros', () => {
    const longo = 'Elevação pélvica na máquina com pausa no topo e banda elástica nos joelhos';
    const d = {
      ...BASE, titulo: '128 treinos concluídos', nomeDaConsultoria: 'Consultoria Esportiva de Nome Bem Comprido',
      exercicios: [{ nome: longo, tipos: TIPOS }], melhores: [{ nome: longo, recorde: true, serie: '122,5 kg × 12', aMais: '+2,5' }],
    };
    for (const { id } of OS_QUATRO) {
      const tudo = textos(d, id, 'foto', '4:5').join(' ');
      expect(tudo).toContain('128 treinos concluídos');
      expect(tudo).toContain('CONSULTORIA ESPORTIVA DE NOME BEM COMPRIDO');
      if (id === 'lista' || id === 'melhores') expect(tudo).toContain(longo);
    }
  });
});

describe('Lista do treino', () => {
  it('2, 6 e 8 exercícios nos dois formatos, sem encostar no título; o que não cabe vira "+ N exercícios"', () => {
    for (const proporcao of PROPORCOES) {
      const casos: [number, number, string | null][] = [[2, 2, null], [6, 6, null], proporcao === '9:16' ? [8, 6, '+ 2 exercícios'] : [8, 5, '+ 3 exercícios']];
      for (const [n, aparecem, resto] of casos) {
        const es = escritos({ ...BASE, exercicios: exercicios(n) }, 'lista', 'foto', proporcao);
        expect(es.filter((e) => e.texto.startsWith('Cadeira'))).toHaveLength(aparecem);
        expect(es.filter((e) => e.texto === 'Aquec. 1×')).toHaveLength(aparecem);
        expect(es.find((e) => e.texto.startsWith('+ '))?.texto ?? null).toBe(resto);
        const fimDaLista = Math.max(...es.filter((e) => /^Cadeira|×$|^\+ /.test(e.texto)).map((e) => e.y));
        const titulo = es.find((e) => e.texto === '4º treino')!;
        expect(titulo.y - titulo.tamanho).toBeGreaterThan(fimDaLista);
        // No Stories cabe tudo da referência; no Feed cheio, Duração e Volume vão para a linha do resumo.
        expect(es.some((e) => e.texto === 'Séries')).toBe(proporcao === '9:16' || n === 2);
      }
    }
  });

  it('nomes de duas linhas e muitos tipos: entra o que cabe e o resto é contado; o leitor de tela ouve o mesmo', () => {
    const longos = exercicios(6, 'Elevação pélvica na máquina com pausa no topo e banda nos joelhos').map((e) => ({
      ...e, tipos: [...TIPOS, t('BACK_OFF', 'Back off', 'MAGENTA', 2), t('X', 'Tipo da casa', null, 1), t('Y', 'Outro tipo', null, 1)],
    }));
    const d = { ...BASE, exercicios: longos };
    const es = escritos(d, 'lista', 'foto', '4:5');
    const mostrados = es.filter((e) => e.texto === 'Aquec. 1×').length;
    expect(mostrados).toBeGreaterThanOrEqual(1);
    expect(es.map((e) => e.texto)).toContain(`+ ${6 - mostrados} exercícios`);
    expect(rotuloDoCartao(d, 'lista', 'foto', '4:5')).toContain(`e mais ${6 - mostrados} exercícios`);
  });

  it('rótulo acessível: os exercícios com os tipos pelo nome inteiro', () => {
    expect(rotuloDoCartao({ ...BASE, exercicios: exercicios(1) }, 'lista', 'escuro', '4:5')).toBe(
      'Cartão do treino, layout Lista do treino, fundo Escuro, Feed 4:5: 4º treino, Segunda · Costas · 21/12. Duração 52 minutos, volume 8.240 kg, 18 séries. '
        + 'Exercícios: Cadeira 1: 1 Aquecimento, 2 FS, 3 WS. Equipe Teste.',
    );
  });
});

it('Melhores séries: a série de cada exercício; "+2,5" só no recorde', () => {
  expect(textos(BASE, 'melhores', 'foto', '9:16')).toEqual(expect.arrayContaining(['Remada na máquina', '60 kg × 8', '+2,5', 'Puxada alta', '70 kg × 10', 'Costas · 21/12 · 52 min']));
  expect(textos({ ...BASE, melhores: BASE.melhores.slice(1) }, 'melhores', 'foto', '9:16').some((x) => x.startsWith('+'))).toBe(false);
  expect(rotuloDoCartao(BASE, 'melhores', 'foto', '9:16')).toContain('Duração 52 minutos. Melhores séries: Remada na máquina 60 kg × 8 (recorde); Puxada alta 70 kg × 10.');
});

it('Semana: os 7 dias até hoje, com e sem sequência', () => {
  const dias = ['2026-12-15', '2026-12-17', '2026-12-19', HOJE];
  for (const n of [0, 2, 4]) {
    const d = { ...BASE, dias: semana(...dias.slice(4 - n)), sequencia: n ? `${n} semanas seguidas` : null };
    const ts = textos(d, 'semana', 'foto', '9:16');
    expect(ts).toEqual(expect.arrayContaining(['ÚLTIMOS 7 DIAS', '15', '16', '17', '18', '19', '20', '21', 'Hoje']));
    expect(ts.some((x) => x.includes('seguidas'))).toBe(n > 0);
    expect(rotuloDoCartao(d, 'semana', 'foto', '9:16')).toContain(`Treinos em ${n} dos últimos 7 dias${n ? `, ${n} semanas seguidas` : ''}.`);
  }
});

it('"Ajustar foto" sabe onde os textos começam em cada layout', () => {
  for (const { id } of OS_QUATRO) {
    for (const proporcao of PROPORCOES) {
      const inicio = inicioDosTextosNaFoto(BASE, id, proporcao);
      expect(inicio).toBeGreaterThan(0.5);
      expect(inicio).toBeLessThan(0.85);
    }
  }
});

describe('Conquistas e Elo no Padrão', () => {
  const emblema = (titulo: string): EmblemaDoCartao => ({ tipo: titulo, titulo, familia: 'RECORDE', grau: 4, raridade: 'EPICO', descricao: 'Recorde de carga em 50 dias.' });
  const com = (layout: 'conquistas' | 'elo', nomes: string[], mostrar = true): DadosDoCartao => ({
    ...BASE,
    conteudo: conteudoDoCartao({
      nomeDaConsultoria: BASE.nomeDaConsultoria, via: true, data: HOJE, treino: { ...BASE, nome: 'Costas' }, emblemas: nomes.map(emblema),
      elo: { patente: { codigo: 'OURO', divisao: 2 } as never, nome: 'Ouro II', xp: '+55 XP hoje' },
    }, layout, mostrar),
  });

  it('em cada fundo e formato: nada fora da margem nem em cima do vizinho, consultoria em cima e "Overtraining" embaixo', () => {
    for (const d of [com('conquistas', ['Sem teto']), com('conquistas', ['Sem teto', 'Três semanas fortes', 'Casa cheia', 'Primeiro treino', 'Volta'])]) {
      for (const proporcao of PROPORCOES) {
        for (const fundo of fundosDisponiveis(true)) {
          const es = escritos(d, 'conquistas', fundo, proporcao).filter((e) => !/^[IVX]+$/.test(e.texto));
          expect(es.find((e) => e.texto === 'EQUIPE TESTE')!.y).toBeLessThan(60);
          expect(es.find((e) => e.texto === 'Overtraining')!.y).toBeGreaterThan(ALTURA[proporcao] - 40);
          for (const e of es) {
            expect(e.y - e.tamanho).toBeGreaterThanOrEqual(20);
            expect(e.y).toBeLessThanOrEqual(ALTURA[proporcao] - 24);
            expect(e.texto).not.toMatch(/…/);
          }
        }
      }
    }
  });

  it('um emblema: raridade, título e descrição dele; vários: os nomes e "+ N"; desligado, sem desenho', () => {
    expect(textos(com('conquistas', ['Sem teto']), 'conquistas', 'marca', '9:16')).toEqual(expect.arrayContaining(['IV', 'EMBLEMA · ÉPICO', 'Sem teto', 'Recorde de carga em 50 dias', '4º treino · Ouro II']));
    expect(textos(com('conquistas', ['A', 'B', 'C', 'D', 'E']), 'conquistas', 'marca', '9:16')).toEqual(expect.arrayContaining(['5 conquistas', 'A', 'B', 'C', '+ 2']));
    expect(textos(com('conquistas', ['Sem teto'], false), 'conquistas', 'marca', '9:16')).not.toContain('IV');
  });

  it('elo: o nome e o XP do dia', () => {
    expect(textos(com('elo', []), 'elo', 'escuro', '9:16')).toEqual(expect.arrayContaining(['ELO ATUAL', 'Ouro II', '+55 XP hoje', '4º treino · 21/12']));
    expect(rotuloDoCartao(com('elo', []), 'elo', 'escuro', '9:16')).toBe('Cartão do treino, layout Elo, fundo Escuro, Stories 9:16: Ouro II. +55 XP hoje. Desenho do elo. 4º treino · 21/12. Equipe Teste.');
  });
});

/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { ConteudoDieta, ExibicaoValores, ItemDieta, MarcacaoDoDia, Refeicao, RefeicaoDoDiaMarcado, RefeicaoMarcada, SubstitutoDieta, VersaoDetalhe } from '../../api/tipos';
import { msAteAProximaVirada } from './useAgoraDaMarcacao';

/**
 * Marcação por refeição na Dieta do aluno (18/12; o item a item saiu, decisão do Gustavo): monta o `DietaDoAluno` de verdade com o `AlunoProvider` falso (uma loja
 * em memória com `useSyncExternalStore`) e confere o que se vê e o que se grava. Só dados fictícios. Mesmo harness de mocks
 * do `ExercicioAluno.previa.test.tsx` (primitivos, `Botao`, `Folha`, tema escuro).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_a, nome) => (nome === '__esModule' ? true : () => null) }));
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
const mockSetParams = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), setParams: (...a: unknown[]) => mockSetParams(...a) }, usePathname: () => '/aluno/dieta', useLocalSearchParams: () => mockParams }));
const mockRolarAte = jest.fn();
jest.mock('../../ui/RolagemComTopo', () => ({ useRolagem: () => ({ registrar: () => undefined, rolarAte: mockRolarAte, rolarAoInicio: () => undefined, posicao: () => 0, rolarPara: () => undefined }) }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));
jest.mock('../../ui/Tela', () => ({ useFaixaDaTela: () => 'compacta' }));
jest.mock('../../ui/FolhaPdfDieta', () => ({ FolhaPdfDieta: () => null }));
jest.mock('../../ui/NoPlano', () => ({ NoPlano: ({ children }: { children: unknown }) => children }));
jest.mock('../../ui/Escolha', () => ({
  Escolha: ({ opcoes, aoMudar }: { opcoes: { valor: string; rotulo: string }[]; aoMudar: (v: string) => void }) =>
    opcoes.map((o) => require('react').createElement(require('react-native').Pressable, { key: o.valor, accessibilityLabel: o.rotulo, accessibilityRole: 'radio', onPress: () => aoMudar(o.valor) })),
}));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/tabs', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/toggle-group', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/alert-dialog', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
const botao = ({ rotuloAcessivel, rotulo, aoTocar, desabilitado }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void; desabilitado?: boolean }) =>
  require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, accessibilityRole: 'button', accessibilityState: { disabled: !!desabilitado }, disabled: !!desabilitado, onPress: aoTocar },
    require('react').createElement(require('react-native').Text, null, rotulo));
jest.mock('../../ui/Botao', () => ({ Botao: botao }));
jest.mock('../../ui/BotaoMarcar', () => ({
  BotaoMarcar: ({ rotulo, feito, agora, aoTocar, desabilitado }: { rotulo: string; feito: boolean; agora?: boolean; aoTocar: () => void; desabilitado?: boolean }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityRole: 'checkbox', accessibilityState: { checked: feito, disabled: !!desabilitado }, agora: !!agora, disabled: !!desabilitado, onPress: aoTocar }),
}));
jest.mock('../../ui/ItemDeLista', () => ({
  ItemDeLista: ({ titulo, aoTocar }: { titulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: titulo, accessibilityRole: 'button', onPress: aoTocar }),
}));
jest.mock('../../ui/MarcadorDeOpcao', () => ({
  AbasDasOpcoes: ({ abas, aoAbrir }: { abas: { valor: string; rotuloAcessivel: string }[]; aoAbrir: (v: string) => void }) =>
    abas.map((a) => require('react').createElement(require('react-native').Pressable, { key: a.valor, accessibilityLabel: a.rotuloAcessivel, accessibilityRole: 'tab', onPress: () => aoAbrir(a.valor) })),
}));
jest.mock('../../ui/Folha', () => ({ Folha: ({ visivel, children }: { visivel: boolean; children: unknown }) => (visivel ? children : null) }));
jest.mock('../../tema/TemaProvider', () => {
  const t = require('../../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, variante: 'escuro', identificacao: { ...t.coresDeIdentificacao(t.ESCURO, 'escuro'), AGUA: t.corDaAgua(t.ESCURO, 'escuro') }, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false, contraste: false } }) };
});
type Aviso = { mensagem: string; acao?: { rotulo: string; aoTocar: () => void } };
const mockAvisos: Aviso[] = [];
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: (mensagem: string, _t: string, acao?: Aviso['acao']) => { mockAvisos.push({ mensagem, acao }); } }) }));

// A aba Dieta inteira (`app/aluno/dieta`), para o seletor de dia: a moldura, o PDF e a busca são falsos.
let mockDieta: unknown = null;
jest.mock('../useDietaDoAluno', () => ({ useDietaDoAluno: () => ({ dados: { dieta: mockDieta, salva: false }, erro: null, carregando: false, recarregar: () => undefined }) }));
jest.mock('../TelaDoAluno', () => ({ TelaDoAluno: ({ children }: { children: unknown }) => children }));
jest.mock('../SeletorPlano', () => ({ SeletorPlano: () => null }));
jest.mock('../useContatoDoPdf', () => ({ useContatoDoPdf: () => null }));
jest.mock('../../ui/Cabecalho', () => ({ Cabecalho: () => null }));
jest.mock('../../ui/LinkTexto', () => ({ LinkTexto: () => null }));
jest.mock('../../pdf/imprimir', () => ({ imprimir: () => undefined }));
jest.mock('../../pdf/logo', () => ({ logoComoDataUri: () => null }));

// O `AlunoProvider` falso: os dias marcados numa loja, relida pela tela a cada gravação.
const mockLoja = {
  ativa: true,
  escolhida: null as unknown,
  dias: new Map<string, MarcacaoDoDia>(),
  gravacoes: [] as { data: string; refeicoesMarcadas: RefeicaoMarcada[]; refeicoes: RefeicaoDoDiaMarcado[] }[],
  ouvintes: new Set<() => void>(),
  valor: null as unknown,
  avisar() { this.valor = null; this.ouvintes.forEach((o) => o()); },
  ler() {
    if (!mockLoja.valor) {
      mockLoja.valor = {
        escolhida: mockLoja.escolhida,
        aguaPorDia: new Map(), marcarAgua: () => Promise.resolve(),
        preferenciaDeAgua: { recipientes: [{ id: 'copo', nome: 'Copo', ml: 250 }], metaMl: null, metaDoTreinadorMl: null },
        marcacaoDaDieta: {
          ativa: mockLoja.ativa, definirAtiva: () => undefined,
          diaDaMarcacao: (data: string) => mockLoja.dias.get(data) ?? { data, refeicoesMarcadas: [], refeicoes: [] },
          gravarDia: (data: string, refeicoesMarcadas: RefeicaoMarcada[], refeicoes: RefeicaoDoDiaMarcado[]) => {
            mockLoja.gravacoes.push({ data, refeicoesMarcadas, refeicoes });
            mockLoja.dias.set(data, { data, refeicoesMarcadas, refeicoes });
            mockLoja.avisar();
          },
        },
      };
    }
    return mockLoja.valor;
  },
};
jest.mock('../../offline/AlunoProvider', () => ({
  useAluno: () => require('react').useSyncExternalStore((o: () => void) => { mockLoja.ouvintes.add(o); return () => mockLoja.ouvintes.delete(o); }, mockLoja.ler),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const { act } = Renderer;
const { DietaDoAluno } = require('../DietaDoAluno') as typeof import('../DietaDoAluno');
const { LembreteDaDietaNoInicio } = require('../inicio/LembreteDaDietaNoInicio') as typeof import('../inicio/LembreteDaDietaNoInicio');
const { ProvedorDaPrevia } = require('../../ui/emPrevia') as typeof import('../../ui/emPrevia');
const React = require('react') as typeof import('react');

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  jest.useFakeTimers();
  // Segunda, 19/10/2026, 12:00 em Brasília: o café (07:00) já passou; o almoço (12:30) e o jantar (20:00) ainda não.
  jest.setSystemTime(new Date('2026-10-19T12:00:00-03:00'));
  mockLoja.ativa = true; mockLoja.escolhida = null; mockLoja.dias.clear(); mockLoja.gravacoes.length = 0; mockLoja.valor = null; mockAvisos.length = 0;
  mockParams = {}; mockSetParams.mockReset(); mockPush.mockReset(); mockRolarAte.mockReset();
});
// Cada teste desmonta o que montou: a loja falsa é uma só e uma tela esquecida reagiria às gravações do teste seguinte.
const montadas: ReactTestRenderer[] = [];
afterEach(() => { act(() => { montadas.splice(0).forEach((m) => m.unmount()); }); jest.useRealTimers(); });


const item = (uid: string, nome: string, kcal: number, proteina: number, extra: Pick<ItemDieta, 'substitutos'> = {}): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina, carboidrato: 10, gordura: 2, fibra: null, manual: true, ...extra,
});
const PEIXE: SubstitutoDieta = { alimentoId: null, nome: 'Peixe fictício', quantidade: 120, unidade: 'g', kcal: 180, proteina: 35, carboidrato: 0, gordura: 4 };
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[], outras: ItemDieta[][] = []): Refeicao => ({
  uid, nome, horario, observacao: null,
  opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }, ...outras.map((its, i) => ({ uid: `${uid}-${i + 1}`, rotulo: String.fromCharCode(66 + i), itens: its }))],
});
const IOGURTE = 'Iogurte natural desnatado fictício com granola e mel';
const REFEICOES: Refeicao[] = [
  refeicao('cafe', 'Café fictício', '07:00', [item('banana', 'Banana fictícia', 100, 1), item('aveia', IOGURTE, 120, 4)]),
  refeicao('almoco', 'Almoço fictício', '12:30', [item('arroz', 'Arroz fictício', 200, 4), item('frango', 'Frango fictício', 250, 40, { substitutos: [PEIXE] })], [[item('macarrao', 'Macarrão fictício', 300, 10)]]),
  refeicao('jantar', 'Jantar fictício', '20:00', [item('ovo', 'Ovo fictício', 150, 12)]),
];

function versao(exibicaoValores: ExibicaoValores = 'COMPLETO', refeicoes = REFEICOES): VersaoDetalhe<ConteudoDieta> {
  return {
    id: 'v1', planoId: 'p1', numero: 1, titulo: 'Dieta fictícia', inicio: null, fim: null, publicadoEm: '2026-10-01T12:00:00Z',
    conteudo: { objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: [], refeicoes, exibicaoValores },
  };
}

function montar(v = versao(), previa = false): ReactTestRenderer {
  let r!: ReactTestRenderer;
  const el = React.createElement(DietaDoAluno, { versao: v, salva: false, previa });
  act(() => { r = Renderer.create(previa ? React.createElement(ProvedorDaPrevia, { value: true }, el) : el); });
  montadas.push(r);
  return r;
}

/** Todo texto da árvore (filhos e rótulos para o leitor), para conferir o que se vê e o que se ouve. */
function textos(r: ReactTestRenderer): string[] {
  const saida: string[] = [];
  const andar = (n: ReturnType<ReactTestRenderer['toJSON']>): void => {
    if (!n) return;
    if (Array.isArray(n)) { n.forEach(andar); return; }
    if (typeof n === 'string') { saida.push(n); return; }
    for (const p of ['accessibilityLabel', 'aria-label', 'aria-valuetext']) if (typeof n.props[p] === 'string') saida.push(n.props[p] as string);
    (n.children ?? []).forEach((c) => andar(c as never));
  };
  andar(r.toJSON());
  return saida;
}
const tudo = (r: ReactTestRenderer) => textos(r).join(' | ');
/** Texto de um nó com os pedaços aninhados juntos (o `Texto` numérico divide os números em `Text` filhos). */
const juntar = (n: ReactTestInstance): string => n.children.map((c) => (typeof c === 'string' ? c : juntar(c))).join('');
const temTexto = (r: ReactTestRenderer, alvo: string | RegExp) =>
  r.root.findAll((n) => (n.type as unknown) === 'Text').some((n) => (typeof alvo === 'string' ? juntar(n) === alvo : alvo.test(juntar(n))));
const dentroDoLembrete = (n: ReactTestInstance | null): boolean => !!n && (n.props.testID === 'lembrete-do-que-faltou' || dentroDoLembrete(n.parent));
/** Os controles com o rótulo e o papel; `onde` separa o check do cabeçalho da refeição do check do lembrete. */
const controles = (r: ReactTestRenderer, rotulo: string, papel: string, onde: 'cartao' | 'lembrete' | 'todos' = 'todos') =>
  r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === rotulo && n.props.accessibilityRole === papel && typeof n.props.onPress === 'function')
    .filter((n) => onde === 'todos' || dentroDoLembrete(n) === (onde === 'lembrete'));
const um = (lista: ReactTestInstance[], o: string) => { expect(lista.map(() => o)).toEqual([o]); return lista[0]; };
const checkDaRefeicao = (r: ReactTestRenderer, nome: string, onde: 'cartao' | 'lembrete' = 'cartao') => um(controles(r, `Refeição feita: ${nome}`, 'checkbox', onde), `${onde}: ${nome}`);
const marcar = (r: ReactTestRenderer, nome: string, onde: 'cartao' | 'lembrete' = 'cartao') => act(() => { checkDaRefeicao(r, nome, onde).props.onPress(); });
const marcadaNaTela = (r: ReactTestRenderer, nome: string) => checkDaRefeicao(r, nome).props.accessibilityState.checked as boolean;
const tocar = (r: ReactTestRenderer, rotulo: string, papel = 'button') => act(() => { um(controles(r, rotulo, papel), rotulo).props.onPress(); });
const lembretes = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.testID === 'lembrete-do-que-faltou' && typeof n.type !== 'string');
const hoje = '2026-10-19';
const ultima = () => mockLoja.gravacoes[mockLoja.gravacoes.length - 1];

it('o check no cabeçalho marca a refeição (os valores da opção A) e o mesmo toque desmarca, sem aviso nem desfazer', () => {
  const r = montar();
  expect(marcadaNaTela(r, 'Almoço fictício')).toBe(false);
  marcar(r, 'Almoço fictício');
  expect(ultima().data).toBe(hoje);
  expect(ultima().refeicoesMarcadas).toEqual([{ refeicaoUid: 'almoco', kcal: 450, proteina: 44, carboidrato: 20, gordura: 4 }]);
  // As refeições como a dieta pedia (para a adesão da semana).
  expect(ultima().refeicoes).toEqual([{ uid: 'cafe', nome: 'Café fictício', itens: 2 }, { uid: 'almoco', nome: 'Almoço fictício', itens: 2 }, { uid: 'jantar', nome: 'Jantar fictício', itens: 1 }]);
  expect(marcadaNaTela(r, 'Almoço fictício')).toBe(true);
  expect(temTexto(r, 'feita · 450 kcal')).toBe(true);

  marcar(r, 'Almoço fictício');
  expect(ultima().refeicoesMarcadas).toEqual([]);
  expect(marcadaNaTela(r, 'Almoço fictício')).toBe(false);
  expect(temTexto(r, /feita/)).toBe(false);
  expect(mockAvisos).toEqual([]);
  expect(tudo(r)).not.toMatch(/Desfazer|Desmarcar refeição|Marcar refeição inteira/);
});

it('nenhum check em alimento, nada de "em parte" nem "Comi o substituto"; os substitutos ficam como informação', () => {
  const r = montar();
  const checks = r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'checkbox' && typeof n.props.onPress === 'function' && !dentroDoLembrete(n));
  expect(checks.map((n) => n.props.accessibilityLabel)).toEqual(['Refeição feita: Café fictício', 'Refeição feita: Almoço fictício', 'Refeição feita: Jantar fictício']);
  expect(tudo(r)).not.toMatch(/Marcar Banana|Comi o substituto|em parte/);
  expect(controles(r, 'Pode trocar Frango fictício por 1 alimento', 'button')).toHaveLength(1);
});

it('o nome do alimento vem inteiro, sem limite de linhas', () => {
  const r = montar();
  const nomes = r.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.testID === 'nome-do-alimento');
  expect(nomes.map(juntar)).toContain(IOGURTE);
  for (const n of nomes) expect(n.props.numberOfLines).toBeUndefined();
});

it('a barra soma as refeições marcadas: um bloco por refeição, "faltam" e, passando da meta, o excedente em âmbar', () => {
  const r = montar();
  // Meta = a opção A de cada refeição: 220 + 450 + 150 = 820 kcal; proteína 5 + 44 + 12 = 61 g.
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(temTexto(r, 'faltam 820 kcal')).toBe(true);
  marcar(r, 'Café fictício');
  marcar(r, 'Almoço fictício');
  expect(temTexto(r, '670 / 820 kcal')).toBe(true);
  expect(temTexto(r, 'faltam 150 kcal')).toBe(true);
  expect(r.root.findAll((n) => (n.type as unknown) === 'View' && typeof n.props.testID === 'string' && n.props.testID.startsWith('bloco-')).map((n) => n.props.testID)).toEqual(['bloco-cafe', 'bloco-almoco']);
  tocar(r, 'Ver macros');
  expect(temTexto(r, 'Proteína 49 / 61 g · faltam 12 g')).toBe(true);
  expect(textos(r)).toContain('Café fictício: 220 kcal');

  // A kcal é a gravada na marcação (aqui, o almoço gravado com 750 kcal e 56,4 g de proteína): 1.120 kcal, 300 além.
  const { ESCURO } = require('../../tema/tokens') as typeof import('../../tema/tokens');
  const { marcacaoDaDieta } = mockLoja.ler() as { marcacaoDaDieta: { gravarDia: (d: string, m: RefeicaoMarcada[], r: RefeicaoDoDiaMarcado[]) => void } };
  act(() => {
    marcacaoDaDieta.gravarDia(hoje, [
      { refeicaoUid: 'cafe', kcal: 220, proteina: 5, carboidrato: 20, gordura: 4 }, { refeicaoUid: 'almoco', kcal: 750, proteina: 56.4, carboidrato: 20, gordura: 4 },
      { refeicaoUid: 'jantar', kcal: 150, proteina: 12, carboidrato: 10, gordura: 2 },
    ], ultima().refeicoes);
  });
  expect(temTexto(r, '1.120 / 820 kcal')).toBe(true);
  expect(temTexto(r, '+300 kcal além do planejado')).toBe(true);
  expect(temTexto(r, 'feita · 750 kcal')).toBe(true);
  const excedente = r.root.find((n) => (n.type as unknown) === 'View' && n.props.testID === 'bloco-excedente');
  const estilo = require('react-native').StyleSheet.flatten(excedente.props.style);
  expect(estilo.backgroundColor).toBe(ESCURO.atencaoSuave);
  expect(estilo.backgroundColor).not.toBe(ESCURO.perigo);
  expect(r.root.findAll((n) => (n.type as unknown) === 'View' && n.props.testID === 'restante-da-barra')).toHaveLength(0);
  // Passou da meta no macro (73,4 g de 61, em inteiros): "passou 12 g" numa pílula âmbar suave, nunca vermelha.
  expect(temTexto(r, 'Proteína 73 / 61 g')).toBe(true);
  const passou = r.root.find((n) => (n.type as unknown) === 'View' && n.props.testID === 'passou-Proteína');
  expect(passou.findAll((n) => (n.type as unknown) === 'Text').map(juntar)).toEqual(['passou 12 g']);
  const pilula = require('react-native').StyleSheet.flatten(passou.props.style);
  expect(pilula.backgroundColor).toBe(ESCURO.atencaoSuave);
  const textoDoPassou = require('react-native').StyleSheet.flatten(passou.findAll((n) => (n.type as unknown) === 'Text')[0].props.style);
  expect(textoDoPassou.color).toBe(ESCURO.atencao);
  expect([pilula.backgroundColor, textoDoPassou.color]).not.toContain(ESCURO.perigo);
  expect(r.root.findAll((n) => (n.type as unknown) === 'View' && n.props.testID === 'passou-Carboidrato')).toHaveLength(0);
});

it('"Ver macros" fica recolhido; aberto, mostra Proteína, Carboidrato e Gordura, nessa ordem, em inteiros', () => {
  const r = montar();
  // Sem a linha solta da proteína fora do "Ver macros".
  const LINHA_DA_PROTEINA = /^Proteína \d+ \/ \d+ g/;
  expect(temTexto(r, LINHA_DA_PROTEINA)).toBe(false);
  expect(tudo(r)).not.toMatch(/Ver carboidrato e gordura/);
  tocar(r, 'Ver macros');
  const linhas = r.root.findAll((n) => (n.type as unknown) === 'Text').map(juntar).filter((t) => /^(Proteína|Carboidrato|Gordura) \d+ \/ /.test(t));
  expect(linhas).toEqual(['Proteína 0 / 61 g · faltam 61 g', 'Carboidrato 0 / 50 g · faltam 50 g', 'Gordura 0 / 10 g · faltam 10 g']);
  tocar(r, 'Ver macros');
  expect(temTexto(r, LINHA_DA_PROTEINA)).toBe(false);
});

it('os números do "Marcado hoje" ficam na fonte do app com algarismos tabulares (não mono)', () => {
  const { fontes } = require('../../tema/tokens') as typeof import('../../tema/tokens');
  const r = montar();
  tocar(r, 'Ver macros');
  for (const alvo of ['0 / 820 kcal', 'faltam 820 kcal', 'Proteína 0 / 61 g · faltam 61 g']) {
    const n = r.root.find((x) => (x.type as unknown) === 'Text' && juntar(x) === alvo);
    const estilo = require('react-native').StyleSheet.flatten(n.props.style);
    expect(estilo.fontVariant).toContain('tabular-nums');
    expect([fontes.mono, fontes.monoSemi]).not.toContain(estilo.fontFamily);
    // Um `Text` só, sem os pedaços em mono que o `Texto numerico` cria.
    expect(n.findAll((x) => (x.type as unknown) === 'Text' && x !== n)).toHaveLength(0);
  }
});

it('"Sem kcal": nada de kcal em lugar nenhum (nem no lembrete), só a proteína em gramas e "feita"', () => {
  const r = montar(versao('SEM_KCAL'));
  marcar(r, 'Almoço fictício');
  expect(tudo(r)).not.toMatch(/kcal/i);
  expect(temTexto(r, '44 / 61 g de proteína')).toBe(true);
  expect(temTexto(r, 'feita')).toBe(true);
  expect(temTexto(r, '07:00')).toBe(true);
});

it('"Só quantidades": sem barra, sem kcal e sem macros; diz "3 de 5 refeições"', () => {
  const cinco = ['r1', 'r2', 'r3', 'r4', 'r5'].map((u, i) => refeicao(u, `Refeição fictícia ${i + 1}`, `2${i}:00`, [item(`${u}i`, `Alimento fictício ${i + 1}`, 100, 5)]));
  const r = montar(versao('SO_QUANTIDADES', cinco));
  for (const n of [1, 2, 3]) marcar(r, `Refeição fictícia ${n}`);
  expect(temTexto(r, '3 de 5 refeições')).toBe(true);
  expect(tudo(r)).not.toMatch(/kcal|Proteína|proteína/);
  expect(r.root.findAll((n) => n.props.testID === 'barra-de-calorias')).toHaveLength(0);
});

it('na prévia do treinador o check aparece desabilitado, nada grava e não há lembrete', () => {
  const r = montar(versao(), true);
  const check = checkDaRefeicao(r, 'Almoço fictício');
  expect(check.props.disabled).toBe(true);
  act(() => { check.props.onPress(); });
  expect(mockLoja.gravacoes).toEqual([]);
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(lembretes(r)).toHaveLength(0);
  // O motivo aparece uma vez só, no resumo, e não embaixo de cada check.
  expect(textos(r).filter((t) => t.startsWith('Na prévia nada é marcado'))).toHaveLength(1);
});

it('marcação desligada: a tela de hoje, sem check, sem resumo e sem lembrete', () => {
  mockLoja.ativa = false;
  const r = montar();
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
  expect(tudo(r)).not.toMatch(/Marcado hoje|Faltou/);
  expect(temTexto(r, 'Banana fictícia')).toBe(true);
});

it('uma falta: "Faltou: <refeição>" com horário e kcal; marcar pelo check do cartão marca a refeição, atualiza a barra e o cartão some', () => {
  const r = montar();
  expect(lembretes(r)).toHaveLength(1);
  expect(temTexto(r, 'Faltou: Café fictício')).toBe(true);
  expect(temTexto(r, '07:00 · 220 kcal')).toBe(true);
  // Sem a lista de alimentos no lembrete.
  expect(tudo(r)).not.toMatch(/Faltou da refeição|Marcar agora/);
  marcar(r, 'Café fictício', 'lembrete');
  expect(ultima().refeicoesMarcadas.map((m) => m.refeicaoUid)).toEqual(['cafe']);
  expect(lembretes(r)).toHaveLength(0);
  expect(temTexto(r, '220 / 820 kcal')).toBe(true);
  expect(marcadaNaTela(r, 'Café fictício')).toBe(true);
});

it('sem falta (antes da primeira refeição), não há lembrete', () => {
  jest.setSystemTime(new Date('2026-10-19T06:00:00-03:00'));
  const r = montar();
  expect(lembretes(r)).toHaveLength(0);
});

it('quatro faltas: um cartão só, três linhas (cada uma com o seu check) e "e mais 1"; sem nome, "Refeição N"', () => {
  const longo = 'Lanche fictício da manhã antes do treino de pernas com um nome bem comprido';
  const quatro = [
    refeicao('r1', 'Desjejum fictício', '06:00', [item('a', 'A fictício', 100, 1)]), refeicao('r2', longo, '08:00', [item('b', 'B fictício', 100, 1)]),
    refeicao('r3', '', '09:00', [item('c', 'C fictício', 100, 1)]), refeicao('r4', 'Pré-treino fictício', '10:00', [item('d', 'D fictício', 466, 1)]),
  ];
  const r = montar(versao('COMPLETO', quatro));
  expect(lembretes(r)).toHaveLength(1);
  const linhas = r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('falta-'));
  expect(linhas.map((n) => n.props.testID)).toEqual(['falta-r1', 'falta-r2', 'falta-r3']);
  expect(controles(r, 'Refeição feita: Refeição 3', 'checkbox', 'lembrete')).toHaveLength(1);
  expect(temTexto(r, 'Faltou: Refeição 3')).toBe(true);
  expect(temTexto(r, 'e mais 1')).toBe(true);
  // O nome longo quebra em no máximo duas linhas, sem empurrar o check.
  const titulo = r.root.findAll((n) => (n.type as unknown) === 'Text' && juntar(n) === `Faltou: ${longo}`);
  expect(titulo.map((n) => n.props.numberOfLines)).toEqual([2]);

  marcar(r, 'Desjejum fictício', 'lembrete');
  expect(r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('falta-')).map((n) => n.props.testID)).toEqual(['falta-r2', 'falta-r3', 'falta-r4']);
  expect(temTexto(r, 'e mais 1')).toBe(false);
  expect(temTexto(r, '10:00 · 466 kcal')).toBe(true);
});

it('tocar no nome no lembrete rola até a refeição na lista', () => {
  const r = montar();
  tocar(r, 'Faltou: Café fictício, 07:00 · 220 kcal');
  expect(mockRolarAte).toHaveBeenCalledWith(['refeicao-cafe']);
});

it('vindo do Início (?refeicao=), a Dieta rola até a refeição pedida uma vez', () => {
  mockParams = { refeicao: 'jantar' };
  const r = montar();
  expect(mockRolarAte).toHaveBeenCalledWith(['refeicao-jantar']);
  marcar(r, 'Almoço fictício');
  expect(mockRolarAte).toHaveBeenCalledTimes(1);
});

it('o lembrete chega sozinho quando passa o horário da refeição', () => {
  const r = montar();
  marcar(r, 'Café fictício');
  expect(lembretes(r)).toHaveLength(0);
  act(() => { jest.advanceTimersByTime(32 * 60_000); });
  expect(temTexto(r, 'Faltou: Almoço fictício')).toBe(true);
});

it('na virada da meia-noite de Brasília a barra zera e a marca nova vai para o dia novo', () => {
  jest.setSystemTime(new Date('2026-10-19T23:59:30-03:00'));
  const r = montar();
  marcar(r, 'Jantar fictício');
  expect(temTexto(r, '150 / 820 kcal')).toBe(true);
  act(() => { jest.advanceTimersByTime(60_000); });
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(marcadaNaTela(r, 'Jantar fictício')).toBe(false);
  marcar(r, 'Jantar fictício');
  expect(ultima().data).toBe('2026-10-20');
});

it('toda refeição marcada (do aparelho, do servidor ou do toque) tem a caixa verde, igual ao cabeçalho; desmarcar apaga as duas', () => {
  const r = montar();
  act(() => { mockLoja.dias.set(hoje, { data: hoje, refeicoesMarcadas: [{ refeicaoUid: 'cafe', kcal: 220, proteina: 5, carboidrato: 20, gordura: 4 }], refeicoes: [] }); mockLoja.avisar(); });
  expect(marcadaNaTela(r, 'Café fictício')).toBe(true);
  expect(checkDaRefeicao(r, 'Café fictício').props.agora).toBe(true);
  marcar(r, 'Almoço fictício');
  expect(checkDaRefeicao(r, 'Almoço fictício').props.agora).toBe(true);
  expect(marcadaNaTela(r, 'Almoço fictício')).toBe(true);
  marcar(r, 'Almoço fictício');
  expect(checkDaRefeicao(r, 'Almoço fictício').props.agora).toBe(false);
  expect(marcadaNaTela(r, 'Almoço fictício')).toBe(false);
});

it('numa pasta escolhida só para consulta não há marcação', () => {
  mockLoja.escolhida = { planos: {} };
  const r = montar();
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
  expect(tudo(r)).not.toMatch(/Marcado hoje/);
});

it('vendo a variação de outro dia, sem marcação (gravaria as refeições dela no dia de hoje); a de hoje marca', () => {
  // 19/10/2026 é segunda (1).
  const v = versao();
  v.conteudo = { ...v.conteudo, refeicoes: [], variacoes: [
    { uid: 'seg', rotulo: 'Dia de treino', dias: [1], refeicoes: REFEICOES },
    { uid: 'ter', rotulo: 'Dia de descanso', dias: [2], refeicoes: [REFEICOES[2]] },
  ] };
  const r = montar(v);
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox').length).toBeGreaterThan(0);
  tocar(r, 'Dia de descanso', 'radio');
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
  expect(tudo(r)).not.toMatch(/Marcado hoje/);
});

describe('lembrete no Início', () => {
  const montarNoInicio = (refeicoes = REFEICOES) => {
    let r!: ReactTestRenderer;
    act(() => { r = Renderer.create(React.createElement(LembreteDaDietaNoInicio, { conteudo: versao('COMPLETO', refeicoes).conteudo, dia: 1 })); });
    montadas.push(r);
    return r;
  };
  it('mostra a mesma regra da Dieta; tocar no nome abre a Dieta na refeição e o check marca', () => {
    jest.setSystemTime(new Date('2026-10-19T21:00:00-03:00'));
    const r = montarNoInicio();
    expect(r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('falta-')).map((n) => n.props.testID)).toEqual(['falta-cafe', 'falta-almoco', 'falta-jantar']);
    tocar(r, 'Faltou: Almoço fictício, 12:30 · 450 kcal');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/aluno/dieta', params: { refeicao: 'almoco' } });
    marcar(r, 'Almoço fictício', 'lembrete');
    expect(ultima().refeicoesMarcadas.map((m) => m.refeicaoUid)).toEqual(['almoco']);
    expect(temTexto(r, 'Faltou: Almoço fictício')).toBe(false);
  });
  it('sem falta não aparece nada', () => {
    jest.setSystemTime(new Date('2026-10-19T06:00:00-03:00'));
    expect(montarNoInicio().toJSON()).toBeNull();
  });
});

describe('msAteAProximaVirada', () => {
  const as = (hora: string) => new Date(`2026-10-19T${hora}-03:00`);
  it('vai até o minuto depois do próximo horário de refeição', () => {
    expect(msAteAProximaVirada(as('12:00:00'), ['07:00', '12:30', '20:00'])).toBe(31 * 60_000);
  });
  it('sem refeição pela frente, vai até a meia-noite de Brasília', () => {
    expect(msAteAProximaVirada(as('23:59:30'), ['07:00'])).toBe(30_000);
    expect(msAteAProximaVirada(as('21:00:00'), [])).toBe(3 * 3600_000);
  });
  it('ignora horário que não é HH:MM', () => {
    expect(msAteAProximaVirada(as('23:00:00'), ['depois do treino'])).toBe(3600_000);
  });
});

describe('um dia só na aba Dieta: o escolhido vale para as refeições também', () => {
  const Aba = require('../../app/aluno/dieta').default as typeof import('../../app/aluno/dieta').default;
  const abrirAba = (v = versao()) => {
    mockDieta = v;
    let r!: ReactTestRenderer;
    act(() => { r = Renderer.create(React.createElement(Aba)); });
    montadas.push(r);
    return r;
  };
  /** O chip de um dia, pelo dd/mm no rótulo (os chips são os únicos rádios com data). */
  const escolherDia = (r: ReactTestRenderer, ddmm: string) => act(() => {
    um(r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function'
      && String(n.props.accessibilityLabel).includes(`, ${ddmm}`)), `chip ${ddmm}`).props.onPress();
  });

  const titulos = (r: ReactTestRenderer) => tudo(r);
  const marcaDoCafe = { refeicaoUid: 'cafe', kcal: 220, proteina: 5, carboidrato: 20, gordura: 4 };

  it('marcar em 18/10 grava em 18/10, e hoje continua sem a marca', () => {
    const r = abrirAba();
    escolherDia(r, '18/10');
    marcar(r, 'Almoço fictício');
    expect(ultima().data).toBe('2026-10-18');
    expect(mockLoja.dias.has(hoje)).toBe(false);
  });

  it('fora de hoje diz o dia, não lembra o que faltou, marca no chip e volta por "Voltar para hoje"', () => {
    const r = abrirAba();
    escolherDia(r, '18/10');
    expect(temTexto(r, 'Marcado em 18/10')).toBe(true);
    expect(temTexto(r, 'Marcado hoje')).toBe(false);
    expect(lembretes(r)).toHaveLength(0);
    marcar(r, 'Almoço fictício');
    expect(titulos(r)).toContain('Dieta, 18/10, com registro');
    expect(titulos(r)).not.toContain('Dieta, 19/10, hoje, com registro');
    tocar(r, 'Voltar para hoje');
    expect(marcadaNaTela(r, 'Almoço fictício')).toBe(false);
    expect(lembretes(r)).toHaveLength(1);
    escolherDia(r, '18/10');
    expect(marcadaNaTela(r, 'Almoço fictício')).toBe(true);
    // Desmarcar em 18/10 não mexe em hoje; sem marca e sem água, o ✓ sai.
    marcar(r, 'Almoço fictício');
    expect(ultima().data).toBe('2026-10-18');
    expect(mockLoja.dias.has(hoje)).toBe(false);
    expect(titulos(r)).not.toContain('com registro');
  });

  it('virou a meia-noite com um dia passado aberto: volta para hoje', () => {
    jest.setSystemTime(new Date('2026-10-19T23:59:30-03:00'));
    const r = abrirAba();
    escolherDia(r, '18/10');
    act(() => { jest.advanceTimersByTime(60_000); });
    expect(temTexto(r, 'Marcado hoje')).toBe(true);
    marcar(r, 'Jantar fictício');
    expect(ultima().data).toBe('2026-10-20');
  });

  it('na meia-noite, na hora, a tela inteira já é do dia novo (não espera o relógio de minuto)', () => {
    jest.setSystemTime(new Date('2026-10-19T23:59:30-03:00'));
    const r = abrirAba();
    act(() => { jest.advanceTimersByTime(31_000); });
    marcar(r, 'Jantar fictício');
    expect(ultima().data).toBe('2026-10-20');
  });

  it('vindo do lembrete do Início (?refeicao=) é hoje; escolher um dia tira o pedido do endereço', () => {
    mockParams = { refeicao: 'almoco' };
    const r = abrirAba();
    expect(temTexto(r, 'Marcado hoje')).toBe(true);
    escolherDia(r, '18/10');
    expect(mockSetParams).toHaveBeenCalledWith({ refeicao: undefined });
  });

  it('antes do início da dieta não marca e diz desde quando ela vale; hoje marca', () => {
    const r = abrirAba({ ...versao(), inicio: '2026-10-18' });
    escolherDia(r, '17/10');
    expect(temTexto(r, 'Esta dieta vale desde 18/10. Antes disso não dá para marcar as refeições.')).toBe(true);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
    escolherDia(r, '18/10');
    for (const nome of ['Café fictício', 'Almoço fictício', 'Jantar fictício']) expect(checkDaRefeicao(r, nome).props.accessibilityState.disabled).toBeFalsy();
  });

  it('dia já marcado com outra versão da dieta só mostra o que foi marcado', () => {
    mockLoja.dias.set('2026-10-18', { data: '2026-10-18', refeicoesMarcadas: [{ ...marcaDoCafe, refeicaoUid: 'velha' }], refeicoes: [{ uid: 'velha', nome: 'Refeição antiga fictícia', itens: 1 }] });
    const r = abrirAba();
    escolherDia(r, '18/10');
    expect(temTexto(r, 'Marcado em 18/10')).toBe(true);
    expect(temTexto(r, 'Refeição antiga fictícia · 220 kcal')).toBe(true);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
    expect(mockLoja.gravacoes).toEqual([]);
  });

  it('dieta por dia da semana: o dia escolhido mostra a variação dele e a marca vai nela', () => {
    const v = versao();
    // 19/10/2026 é segunda (1); 18/10, domingo (7).
    v.conteudo = { ...v.conteudo, refeicoes: [], variacoes: [
      { uid: 'seg', rotulo: 'Dia de treino', dias: [1], refeicoes: REFEICOES },
      { uid: 'dom', rotulo: 'Dia de descanso', dias: [7], refeicoes: [REFEICOES[2]] },
    ] };
    const r = abrirAba(v);
    escolherDia(r, '18/10');
    expect(titulos(r)).toContain('Em 18/10: Dia de descanso');
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox' && typeof n.type !== 'string')).not.toHaveLength(0);
    marcar(r, 'Jantar fictício');
    expect(ultima()).toMatchObject({ data: '2026-10-18', refeicoes: [{ uid: 'jantar', nome: 'Jantar fictício', itens: 1 }] });
    // A de outro dia da semana, escolhida à mão, não marca.
    tocar(r, 'Dia de treino', 'radio');
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
  });
});

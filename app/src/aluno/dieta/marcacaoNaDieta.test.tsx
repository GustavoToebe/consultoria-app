/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { AlimentoMarcado, ConteudoDieta, ExibicaoValores, ItemDieta, MarcacaoDoDia, Refeicao, RefeicaoDoDiaMarcado, SubstitutoDieta, VersaoDetalhe } from '../../api/tipos';
import { msAteAProximaVirada } from './useAgoraDaMarcacao';

/**
 * Marcação de alimentos na Dieta do aluno (18/12): monta o `DietaDoAluno` de verdade com o `AlunoProvider` falso (uma loja
 * em memória com `useSyncExternalStore`) e confere o que se vê e o que se grava. Só dados fictícios. Mesmo harness de mocks
 * do `ExercicioAluno.previa.test.tsx` (primitivos, `Botao`, `Folha`, tema escuro).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_a, nome) => (nome === '__esModule' ? true : () => null) }));
jest.mock('expo-router', () => ({ router: { push: () => undefined }, usePathname: () => '/aluno/dieta' }));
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
  return { useTema: () => ({ cores: t.ESCURO, variante: 'escuro', identificacao: t.coresDeIdentificacao(t.ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false, contraste: false } }) };
});
type Aviso = { mensagem: string; acao?: { rotulo: string; aoTocar: () => void } };
const mockAvisos: Aviso[] = [];
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: (mensagem: string, _t: string, acao?: Aviso['acao']) => { mockAvisos.push({ mensagem, acao }); } }) }));

// O `AlunoProvider` falso: os dias marcados numa loja, relida pela tela a cada gravação.
const mockLoja = {
  ativa: true,
  escolhida: null as unknown,
  dias: new Map<string, MarcacaoDoDia>(),
  gravacoes: [] as { data: string; marcados: AlimentoMarcado[]; refeicoes: RefeicaoDoDiaMarcado[] }[],
  ouvintes: new Set<() => void>(),
  valor: null as unknown,
  avisar() { this.valor = null; this.ouvintes.forEach((o) => o()); },
  ler() {
    if (!mockLoja.valor) {
      mockLoja.valor = {
        escolhida: mockLoja.escolhida,
        marcacaoDaDieta: {
          ativa: mockLoja.ativa, definirAtiva: () => undefined,
          diaDaMarcacao: (data: string) => mockLoja.dias.get(data) ?? { data, marcados: [], refeicoes: [] },
          gravarDia: (data: string, marcados: AlimentoMarcado[], refeicoes: RefeicaoDoDiaMarcado[]) => {
            mockLoja.gravacoes.push({ data, marcados, refeicoes });
            mockLoja.dias.set(data, { data, marcados, refeicoes });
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
const { ProvedorDaPrevia } = require('../../ui/emPrevia') as typeof import('../../ui/emPrevia');
const React = require('react') as typeof import('react');

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  jest.useFakeTimers();
  // Segunda, 19/10/2026, 12:00 em Brasília: o café (07:00) já passou; o almoço (12:30) e o jantar (20:00) ainda não.
  jest.setSystemTime(new Date('2026-10-19T12:00:00-03:00'));
  mockLoja.ativa = true; mockLoja.escolhida = null; mockLoja.dias.clear(); mockLoja.gravacoes.length = 0; mockLoja.valor = null; mockAvisos.length = 0;
});
afterEach(() => { jest.useRealTimers(); });

const item = (uid: string, nome: string, kcal: number, proteina: number, extra: Pick<ItemDieta, 'substitutos'> = {}): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina, carboidrato: 10, gordura: 2, fibra: null, manual: true, ...extra,
});
const PEIXE: SubstitutoDieta = { alimentoId: null, nome: 'Peixe fictício', quantidade: 120, unidade: 'g', kcal: 180, proteina: 35, carboidrato: 0, gordura: 4 };
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[], outras: ItemDieta[][] = []): Refeicao => ({
  uid, nome, horario, observacao: null,
  opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }, ...outras.map((its, i) => ({ uid: `${uid}-${i + 1}`, rotulo: String.fromCharCode(66 + i), itens: its }))],
});
const REFEICOES: Refeicao[] = [
  refeicao('cafe', 'Café fictício', '07:00', [item('banana', 'Banana fictícia', 100, 1), item('aveia', 'Aveia fictícia', 120, 4)]),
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
const porRotulo = (r: ReactTestRenderer, rotulo: string, papel = 'button') =>
  r.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === rotulo && n.props.accessibilityRole === papel && typeof n.props.onPress === 'function');
const tocar = (r: ReactTestRenderer, rotulo: string, papel = 'button') => act(() => { porRotulo(r, rotulo, papel).props.onPress(); });
const checar = (r: ReactTestRenderer, nome: string) => tocar(r, `Marcar ${nome}`, 'checkbox');
const marcadoNaTela = (r: ReactTestRenderer, nome: string) => porRotulo(r, `Marcar ${nome}`, 'checkbox').props.accessibilityState.checked as boolean;
const hoje = '2026-10-19';
const ultima = () => mockLoja.gravacoes[mockLoja.gravacoes.length - 1];

it('marcar um item grava o dia de hoje (Brasília), mostra o aviso com Desfazer e desmarcar tira a marca', () => {
  const r = montar();
  checar(r, 'Banana fictícia');
  expect(ultima().data).toBe(hoje);
  expect(ultima().marcados).toEqual([expect.objectContaining({ refeicaoUid: 'cafe', opcaoUid: 'cafe-a', itemUid: 'banana', kcal: 100, substituto: null })]);
  // As refeições como a dieta pedia (para a adesão da semana).
  expect(ultima().refeicoes).toEqual([{ uid: 'cafe', nome: 'Café fictício', itens: 2 }, { uid: 'almoco', nome: 'Almoço fictício', itens: 2 }, { uid: 'jantar', nome: 'Jantar fictício', itens: 1 }]);
  expect(marcadoNaTela(r, 'Banana fictícia')).toBe(true);
  expect(mockAvisos.at(-1)).toMatchObject({ mensagem: 'Marcado: Banana fictícia', acao: { rotulo: 'Desfazer' } });

  checar(r, 'Banana fictícia');
  expect(ultima().marcados).toEqual([]);
  expect(marcadoNaTela(r, 'Banana fictícia')).toBe(false);
  expect(mockAvisos.at(-1)?.mensagem).toBe('Desmarcado: Banana fictícia');
});

it('Desfazer regrava o dia como estava antes do toque', () => {
  const r = montar();
  checar(r, 'Banana fictícia');
  checar(r, 'Aveia fictícia');
  act(() => { mockAvisos.at(-1)!.acao!.aoTocar(); });
  expect(ultima().marcados.map((m) => m.itemUid)).toEqual(['banana']);
  expect(marcadoNaTela(r, 'Aveia fictícia')).toBe(false);
  expect(marcadoNaTela(r, 'Banana fictícia')).toBe(true);
});

it('em parte mostra "em parte · 1 de 2" (âmbar) e a refeição inteira vira "feita"; o mesmo botão desmarca', () => {
  const r = montar();
  checar(r, 'Arroz fictício');
  expect(temTexto(r, 'em parte · 1 de 2 · 200 kcal')).toBe(true);
  tocar(r, 'Marcar refeição inteira: Almoço fictício');
  expect(ultima().marcados.map((m) => m.itemUid).sort()).toEqual(['arroz', 'frango']);
  expect(temTexto(r, 'feita · 450 kcal')).toBe(true);
  tocar(r, 'Desmarcar refeição: Almoço fictício');
  expect(ultima().marcados).toEqual([]);
  expect(temTexto(r, /em parte|feita/)).toBe(false);
});

it('"Comi o substituto" marca o item com o substituto e os valores dele; o item mostra "com <substituto>"', () => {
  const r = montar();
  tocar(r, 'Comi o substituto de Frango fictício');
  tocar(r, 'Peixe fictício · 120 g · 180 kcal');
  expect(ultima().marcados).toEqual([expect.objectContaining({ itemUid: 'frango', kcal: 180, proteina: 35, substituto: expect.objectContaining({ nome: 'Peixe fictício' }) })]);
  expect(marcadoNaTela(r, 'Frango fictício')).toBe(true);
  expect(temTexto(r, 'com Peixe fictício · 120 g · 180 kcal')).toBe(true);
  // Desmarcar volta ao normal.
  checar(r, 'Frango fictício');
  expect(ultima().marcados).toEqual([]);
  expect(temTexto(r, /^com Peixe/)).toBe(false);
});

it('a barra do dia: um bloco por refeição marcada, "faltam" e, passando da meta, o excedente em âmbar', () => {
  const r = montar();
  // Meta = a opção A de cada refeição: 100 + 120 + 200 + 250 + 150 = 820 kcal; proteína 61 g.
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(temTexto(r, 'faltam 820 kcal')).toBe(true);
  checar(r, 'Banana fictícia');
  tocar(r, 'Marcar refeição inteira: Almoço fictício');
  expect(temTexto(r, '550 / 820 kcal')).toBe(true);
  expect(temTexto(r, 'faltam 270 kcal')).toBe(true);
  expect(r.root.findAll((n) => (n.type as unknown) === 'View' && typeof n.props.testID === 'string' && n.props.testID.startsWith('bloco-')).map((n) => n.props.testID)).toEqual(['bloco-cafe', 'bloco-almoco']);
  expect(temTexto(r, 'Proteína 45 / 61 g · faltam 16 g')).toBe(true);

  // Almoço pela opção B (300) junto com a A e tudo o mais: 1.120 kcal, 300 além.
  tocar(r, 'Marcar refeição inteira: Café fictício');
  tocar(r, 'Marcar refeição inteira: Jantar fictício');
  const { ESCURO } = require('../../tema/tokens') as typeof import('../../tema/tokens');
  const dia = mockLoja.dias.get(hoje)!;
  const { marcacaoDaDieta } = mockLoja.ler() as { marcacaoDaDieta: { gravarDia: (d: string, m: AlimentoMarcado[], r: RefeicaoDoDiaMarcado[]) => void } };
  act(() => { marcacaoDaDieta.gravarDia(hoje, [...dia.marcados, { refeicaoUid: 'almoco', opcaoUid: 'almoco-1', itemUid: 'macarrao', kcal: 300, proteina: 10, carboidrato: 10, gordura: 2, substituto: null }], dia.refeicoes); });
  expect(temTexto(r, '1.120 / 820 kcal')).toBe(true);
  expect(temTexto(r, '+300 kcal além do planejado')).toBe(true);
  const excedente = r.root.find((n) => (n.type as unknown) === 'View' && n.props.testID === 'bloco-excedente');
  const estilo = require('react-native').StyleSheet.flatten(excedente.props.style);
  expect(estilo.backgroundColor).toBe(ESCURO.atencaoSuave);
  expect(estilo.backgroundColor).not.toBe(ESCURO.perigo);
  expect(r.root.findAll((n) => (n.type as unknown) === 'View' && n.props.testID === 'restante-da-barra')).toHaveLength(0);
});

it('carboidrato e gordura ficam recolhidos em "Ver carboidrato e gordura"', () => {
  const r = montar();
  expect(temTexto(r, /^Carboidrato [\d,]+ \/ /)).toBe(false);
  tocar(r, 'Ver carboidrato e gordura');
  expect(temTexto(r, 'Carboidrato 0 / 50 g · faltam 50 g')).toBe(true);
  expect(temTexto(r, 'Gordura 0 / 10 g · faltam 10 g')).toBe(true);
});

it('"Sem kcal": nada de kcal em lugar nenhum, só a proteína em gramas', () => {
  const r = montar(versao('SEM_KCAL'));
  tocar(r, 'Marcar refeição inteira: Almoço fictício');
  tocar(r, 'Comi o substituto de Frango fictício');
  tocar(r, 'Peixe fictício · 120 g');
  expect(tudo(r)).not.toMatch(/kcal/i);
  expect(temTexto(r, '39 / 61 g de proteína')).toBe(true);
  expect(temTexto(r, 'feita')).toBe(true);
});

it('"Só quantidades": sem barra, sem kcal e sem macros; diz "3 de 5 refeições"', () => {
  const cinco = ['r1', 'r2', 'r3', 'r4', 'r5'].map((u, i) => refeicao(u, `Refeição fictícia ${i + 1}`, `2${i}:00`, [item(`${u}i`, `Alimento fictício ${i + 1}`, 100, 5)]));
  const r = montar(versao('SO_QUANTIDADES', cinco));
  for (const n of [1, 2, 3]) checar(r, `Alimento fictício ${n}`);
  expect(temTexto(r, '3 de 5 refeições')).toBe(true);
  expect(tudo(r)).not.toMatch(/kcal|Proteína|proteína/);
  expect(r.root.findAll((n) => n.props.testID === 'barra-de-calorias')).toHaveLength(0);
});

it('na prévia do treinador tudo aparece desabilitado, nada grava e não há lembrete', () => {
  const r = montar(versao(), true);
  expect(porRotulo(r, 'Marcar Banana fictícia', 'checkbox').props.disabled).toBe(true);
  expect(porRotulo(r, 'Marcar refeição inteira: Almoço fictício').props.disabled).toBe(true);
  act(() => { porRotulo(r, 'Marcar Banana fictícia', 'checkbox').props.onPress(); porRotulo(r, 'Marcar refeição inteira: Almoço fictício').props.onPress(); });
  expect(mockLoja.gravacoes).toEqual([]);
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(r.root.findAll((n) => n.props.testID === 'lembrete-do-que-faltou')).toHaveLength(0);
  // O motivo aparece uma vez só, no resumo, e não embaixo de cada botão.
  expect(textos(r).filter((t) => t.startsWith('Na prévia nada é marcado'))).toHaveLength(1);
});

it('marcação desligada: a tela de hoje, sem ✓, sem resumo e sem lembrete', () => {
  mockLoja.ativa = false;
  const r = montar();
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'checkbox')).toHaveLength(0);
  expect(tudo(r)).not.toMatch(/Marcado hoje|Marcar refeição|Comi o substituto|Faltou/);
  expect(temTexto(r, 'Banana fictícia')).toBe(true);
});

it('o lembrete diz o que faltou da refeição que já passou; "Marcar agora" marca e ele some', () => {
  const r = montar();
  expect(temTexto(r, 'Faltou da refeição 1: Banana fictícia · 100 g; Aveia fictícia · 100 g')).toBe(true);
  tocar(r, 'Marcar agora: Banana fictícia, Aveia fictícia');
  expect(ultima().marcados.map((m) => m.itemUid)).toEqual(['banana', 'aveia']);
  expect(r.root.findAll((n) => n.props.testID === 'lembrete-do-que-faltou')).toHaveLength(0);
});

it('o lembrete chega sozinho quando passa o horário da refeição', () => {
  const r = montar();
  tocar(r, 'Marcar refeição inteira: Café fictício');
  expect(r.root.findAll((n) => n.props.testID === 'lembrete-do-que-faltou')).toHaveLength(0);
  act(() => { jest.advanceTimersByTime(32 * 60_000); });
  expect(temTexto(r, /^Faltou da refeição 2: Arroz fictício/)).toBe(true);
});

it('na virada da meia-noite de Brasília a barra zera e a marca nova vai para o dia novo', () => {
  jest.setSystemTime(new Date('2026-10-19T23:59:30-03:00'));
  const r = montar();
  checar(r, 'Ovo fictício');
  expect(temTexto(r, '150 / 820 kcal')).toBe(true);
  act(() => { jest.advanceTimersByTime(60_000); });
  expect(temTexto(r, '0 / 820 kcal')).toBe(true);
  expect(marcadoNaTela(r, 'Ovo fictício')).toBe(false);
  checar(r, 'Ovo fictício');
  expect(ultima().data).toBe('2026-10-20');
});

it('o ✓ verde é só do que se marcou com a tela aberta; o que chega do aparelho ou do servidor fica neutro', () => {
  const r = montar();
  act(() => { mockLoja.dias.set(hoje, { data: hoje, marcados: [{ refeicaoUid: 'cafe', opcaoUid: 'cafe-a', itemUid: 'banana', kcal: 100, proteina: 1, carboidrato: 10, gordura: 2, substituto: null }], refeicoes: [] }); mockLoja.avisar(); });
  expect(marcadoNaTela(r, 'Banana fictícia')).toBe(true);
  expect(porRotulo(r, 'Marcar Banana fictícia', 'checkbox').props.agora).toBe(false);
  checar(r, 'Aveia fictícia');
  expect(porRotulo(r, 'Marcar Aveia fictícia', 'checkbox').props.agora).toBe(true);
  expect(porRotulo(r, 'Marcar Banana fictícia', 'checkbox').props.agora).toBe(false);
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

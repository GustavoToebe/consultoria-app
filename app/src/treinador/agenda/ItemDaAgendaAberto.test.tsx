/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { Compromisso } from '../../api/agendaTipos';
import type { RetornoPendente } from '../../api/inscricoesTipos';
import { itemDeAtualizacao, itemDeCompromisso, itemDeEvento, itemDeRetorno } from '../../dominio/agendaCalendario';
import { fundoDoBloco } from '../../dominio/agendaItem';
import { ESCURO, PALETA_DA_AGENDA } from '../../tema/tokens';
import { BlocoDaAgenda, itemDeAniversario } from './itemDaAgenda';
import { ItemDaAgendaAberto } from './ItemDaAgendaAberto';

const mockPermissoes = new Set<string>();
const mockConcluir = jest.fn();
const mockAvisar = jest.fn();
const elemento = (tipo: 'View' | 'Text' | 'Pressable', props: object, filhos?: ReactNode) =>
  require('react').createElement(require('react-native')[tipo], props, filhos);

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, fatorTexto: 1, variante: 'escuro', preferencias: { animacoes: false } }),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (p: string) => mockPermissoes.has(p) }) }));
jest.mock('../../api/rotas', () => ({
  detalheDoEvento: jest.fn(() => new Promise(() => undefined)),
  listarAgendasPessoais: jest.fn(() => new Promise(() => undefined)),
  concluirRetorno: (...a: unknown[]) => mockConcluir(...a),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Texto', () => ({ Texto: ({ children }: { children?: ReactNode }) => elemento('Text', {}, children) }));
jest.mock('../../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => elemento('Text', { testID: 'selo' }, texto) }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => elemento('Pressable', { accessibilityRole: 'button', accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => elemento('Pressable', { accessibilityRole: 'button', accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ titulo, children, acaoNoTopo }: { titulo: string; children?: ReactNode; acaoNoTopo?: ReactNode }) =>
    elemento('View', { testID: 'folha', accessibilityLabel: titulo }, [acaoNoTopo, children]),
}));
jest.mock('../../ui/Escolha', () => ({ Escolha: ({ rotulo }: { rotulo?: string }) => elemento('View', { testID: `escolha-${rotulo}` }) }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: ({ texto }: { texto: string }) => elemento('Text', {}, texto) }));
jest.mock('../../ui/LinhaDeAcoes', () => ({
  RodapeDeAcoes: ({ children }: { children?: ReactNode }) => elemento('View', {}, children),
  LinhaDeAcoes: ({ children }: { children?: ReactNode }) => elemento('View', {}, children),
}));
jest.mock('../../ui/LinhaDaLista', () => ({ LinhaDaLista: () => null, ListaDeLinhas: () => null }));
jest.mock('@rn-primitives/portal', () => ({ PortalHost: () => null }));
jest.mock('../../ui/historicoDasFolhas', () => ({ depoisDeFecharAsFolhas: (f: () => void) => f() }));
jest.mock('../../ui/FotoDePerfil', () => ({ IniciaisDePerfil: () => null }));
jest.mock('../../ui/LinkTexto', () => ({ LinkTexto: ({ texto }: { texto: string }) => elemento('Text', { testID: 'link' }, texto) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const HOJE = '2026-10-19';
const COMPROMISSO: Compromisso = {
  id: 'k1', responsavelId: 'r1', responsavelNome: 'Treinadora Fictícia', inicio: '2026-10-19T12:00:00.000Z', fim: '2026-10-19T13:00:00.000Z',
  data: HOJE, hora: '09:00', horaFim: '10:00', duracaoMinutos: 60, local: null, observacao: null, cancelado: false,
  participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'AGENDADO' }], versao: 0, serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null,
  lembretesMinutos: [30],
};

function montar(no: ReactNode) {
  let r!: ReactTestRenderer;
  Renderer.act(() => { r = Renderer.create(<>{no}</>); });
  return r;
}
const rotulos = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button').map((n) => String(n.props.accessibilityLabel));
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => String(n.props.children));
const presenca = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'radiogroup' && n.props.accessibilityLabel === 'Presença');
const opcoesDaPresenca = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'radio')
  .map((n) => [String(n.props.accessibilityLabel), !!n.props.accessibilityState?.checked]);
const abrir = (item: Parameters<typeof ItemDaAgendaAberto>[0]['item']) =>
  montar(<ItemDaAgendaAberto item={item} hoje={HOJE} aoFechar={jest.fn()} aoEditar={jest.fn()} aoAlterado={jest.fn()} />);

describe('ItemDaAgendaAberto (balão)', () => {
  beforeEach(() => {
    mockPermissoes.clear();
    jest.useFakeTimers({ now: new Date('2026-10-19T15:00:00Z') });
  });
  afterEach(() => jest.useRealTimers());

  it('compromisso que começou, com permissão: ícones no topo, presença e nenhum campo vazio', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    const r = abrir(itemDeCompromisso(COMPROMISSO));
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Resumo do compromisso');
    expect(rotulos(r)).toEqual(expect.arrayContaining(['Editar', 'Abrir detalhes', 'Cancelar compromisso']));
    expect(presenca(r)).toHaveLength(1);
    expect(opcoesDaPresenca(r)).toEqual([['Realizado', false], ['Falta', false]]);
    const t = textos(r);
    expect(t).toEqual(expect.arrayContaining(['Hoje, 19/10 · 09:00 – 10:00', 'Compromissos com alunos', 'Treinadora Fictícia', '30 min antes', 'Agendado']));
    expect(t.some((x) => x === '—' || x.startsWith('Local'))).toBe(false);
    // O aluno aparece uma vez só (o título); o responsável e o lembrete levam o rótulo pequeno.
    expect(t.filter((x) => x === 'Ana Fictícia')).toHaveLength(1);
    expect(t).toEqual(expect.arrayContaining(['Responsável · ', 'Lembrete · ']));
  });

  it('presença escolhida chega marcada para o leitor de tela', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    const r = abrir(itemDeCompromisso({ ...COMPROMISSO, participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'FALTOU' }] }));
    expect(opcoesDaPresenca(r)).toEqual([['Realizado', false], ['Falta', true]]);
  });

  it('sem AGENDA_ALTERAR: sem editar, sem cancelar e sem presença', () => {
    mockPermissoes.add('AGENDA_LER');
    const r = abrir(itemDeCompromisso(COMPROMISSO));
    expect(rotulos(r)).toEqual(['Abrir detalhes']);
    expect(presenca(r)).toHaveLength(0);
  });

  it('antes do início não há presença no balão', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    jest.setSystemTime(new Date('2026-10-19T11:00:00Z'));
    const r = abrir(itemDeCompromisso(COMPROMISSO));
    expect(presenca(r)).toHaveLength(0);
  });

  it('cancelado: só ele se exclui, e o avulso sem outro aluno também duplica', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    const cancelado: Compromisso = { ...COMPROMISSO, cancelado: true, participantes: [{ id: 'a1', nome: 'Ana Fictícia', situacao: 'CANCELADO' }] };
    const com = (c: Compromisso) => rotulos(montar(<ItemDaAgendaAberto item={itemDeCompromisso(c)} hoje={HOJE} aoFechar={jest.fn()} aoEditar={jest.fn()} aoDuplicar={jest.fn()} aoAlterado={jest.fn()} />));
    expect(com(cancelado)).toEqual(expect.arrayContaining(['Excluir compromisso', 'Duplicar']));
    expect(com(COMPROMISSO)).not.toContain('Excluir compromisso');
  });

  it('atualização: abre o balão com a ficha e a atualização, sem editar, cancelar nem duplicar', () => {
    ['ATUALIZACAO_LER', 'ALUNO_LER', 'AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    const item = itemDeAtualizacao({ id: 'x1', pastaId: 'p1', alunoId: 'a1', nomeAluno: 'Ana Fictícia', dataAtualizacao: HOJE, fase: 'ABERTA', diasParaData: 0, diasDeAtraso: 0, atrasoAte: null });
    const r = montar(<ItemDaAgendaAberto item={item} hoje={HOJE} aoFechar={jest.fn()} aoEditar={jest.fn()} aoDuplicar={jest.fn()} aoAlterado={jest.fn()} />);
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Resumo da atualização');
    expect(rotulos(r)).toEqual(['Abrir atualização', 'Abrir ficha']);
  });

  it('evento: o mesmo balão, com "Excluir evento" (habilita quando o detalhe chega)', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    const item = itemDeEvento({
      eventoId: 'e1', agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora: '14:00', horaFim: '15:00', inicio: '2026-10-19T17:00:00.000Z',
      fim: '2026-10-19T18:00:00.000Z', diaInteiro: false, titulo: 'Reunião', local: null, descricao: null, recorrente: false, lembretesMinutos: [],
    }, [{ id: 'g1', cor: 'AZUL' }]);
    const r = montar(<ItemDaAgendaAberto item={item} hoje={HOJE} agendas={[{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }]}
      aoFechar={jest.fn()} aoEditar={jest.fn()} aoAlterado={jest.fn()} />);
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Resumo do evento');
    expect(rotulos(r)).toEqual(expect.arrayContaining(['Editar', 'Abrir detalhes', 'Excluir evento']));
    expect(textos(r)).toEqual(expect.arrayContaining(['Pessoal', 'Hoje, 19/10 · 14:00 – 15:00']));
  });

  const RETORNO: RetornoPendente = { id: 't1', descricao: 'Ligar para fechar o plano', data: '2026-10-17', responsavelId: null, responsavelNome: null,
    concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-10T13:00:00Z', versao: 3, inscricaoId: 'i1', inscricaoNome: 'Célia Fictícia', situacao: 'EM_CONTATO', atrasado: true };

  it('retorno de interessado: nome, descrição, data e os dois botões; concluir recarrega e fecha', async () => {
    ['INSCRICAO_LER', 'INSCRICAO_ALTERAR'].forEach((p) => mockPermissoes.add(p));
    mockConcluir.mockResolvedValueOnce({});
    const [aoFechar, aoAlterado] = [jest.fn(), jest.fn()];
    const r = montar(<ItemDaAgendaAberto item={itemDeRetorno(RETORNO)} hoje={HOJE} aoFechar={aoFechar} aoEditar={jest.fn()} aoDuplicar={jest.fn()} aoAlterado={aoAlterado} />);
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Retorno de interessado');
    expect(textos(r)).toEqual(expect.arrayContaining(['Célia Fictícia', 'Ligar para fechar o plano', 'Atrasado', 'Sem responsável']));
    expect(rotulos(r)).toEqual(['Concluir retorno', 'Abrir em Interessados']);
    const tocar = (nome: string) => r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === nome && !!n.props.onPress)[0].props.onPress();
    await Renderer.act(async () => { tocar('Concluir retorno'); });
    expect(mockConcluir).toHaveBeenCalledWith('t1', 3);
    expect(mockAvisar).toHaveBeenCalledWith('Retorno de Célia Fictícia concluído.', 'sucesso');
    expect(aoAlterado).toHaveBeenCalledTimes(1);
    expect(aoFechar).toHaveBeenCalledTimes(1);
    Renderer.act(() => tocar('Abrir em Interessados'));
    expect(require('expo-router').router.push).toHaveBeenCalledWith('/treinador/interessados?abrir=i1');
  });

  it('retorno sem INSCRICAO_ALTERAR: só abre em Interessados', () => {
    mockPermissoes.add('INSCRICAO_LER');
    expect(rotulos(abrir(itemDeRetorno(RETORNO)))).toEqual(['Abrir em Interessados']);
  });

  it('aniversário só informa: sem editar, sem detalhes, sem excluir', () => {
    ['AGENDA_LER', 'AGENDA_ALTERAR', 'ALUNO_LER'].forEach((p) => mockPermissoes.add(p));
    const r = abrir(itemDeAniversario({ alunoId: 'a1', nome: 'Ana Fictícia', dia: 21, mes: 10, diasAte: 2 }, HOJE));
    expect(r.root.findByProps({ testID: 'folha' }).props.accessibilityLabel).toBe('Aniversário');
    // Só o botão da ficha; o chip "Aniversário" diz o tipo e a categoria uma vez só (sem a linha "Aniversários").
    expect(rotulos(r)).toEqual(['Abrir ficha']);
    const t = textos(r);
    expect(t).toEqual(expect.arrayContaining(['Aniversário', 'Ana Fictícia']));
    expect(t).not.toContain('Aniversários');
  });
});

describe('BlocoDaAgenda', () => {
  it('fundo tonal e faixa na cor da agenda, o mesmo para evento e compromisso', () => {
    const evento = itemDeEvento({
      eventoId: 'e1', agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora: '14:00', horaFim: '15:00', inicio: '2026-10-19T17:00:00.000Z',
      fim: '2026-10-19T18:00:00.000Z', diaInteiro: false, titulo: 'Reunião', local: null, descricao: null, recorrente: false, lembretesMinutos: [],
    }, [{ id: 'g1', cor: 'AZUL' }]);
    for (const [item, cor] of [[evento, PALETA_DA_AGENDA.escuro.AZUL], [itemDeCompromisso(COMPROMISSO), PALETA_DA_AGENDA.escuro.INDIGO]] as const) {
      const r = montar(<BlocoDaAgenda item={item} hoje={HOJE} aoAbrir={jest.fn()} altura={48} />);
      const botao = r.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button');
      const estilo = StyleSheet.flatten(typeof botao.props.style === 'function' ? botao.props.style({ pressed: false, hovered: false }) : botao.props.style);
      expect(estilo.borderLeftColor).toBe(cor);
      expect(estilo.backgroundColor).toBe(fundoDoBloco(cor, ESCURO.superficie, false));
      expect(estilo.backgroundColor).not.toBe(ESCURO.superficie2);
    }
  });
});

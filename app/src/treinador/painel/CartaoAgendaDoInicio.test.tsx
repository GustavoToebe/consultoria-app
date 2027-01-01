/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { Compromisso } from '../../api/agendaTipos';
import { agendasDoFiltroDoInicio, itensDaAgendaDoInicio } from '../../dominio/agendaDoInicio';
import { instanteDeBrasilia } from '../../dominio/agendaPresencial';
import { somarDias } from '../../dominio/formatos';
import { AcoesDaAgenda, CartaoAgendaDoInicio } from './CartaoAgendaDoInicio';
import type { AgendaDoInicio } from './useAgendaDoInicio';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) =>
    require('react').createElement(require('react-native').Text, { accessibilityLabel }, children),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityRole: 'button', accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar },
      require('react').createElement(require('react-native').Text, null, rotulo)),
}));
jest.mock('../../ui/Estados', () => ({
  Alerta: ({ texto, children }: { texto: string; children?: ReactNode }) =>
    require('react').createElement(require('react-native').View, { testID: 'alerta' }, require('react').createElement(require('react-native').Text, null, texto), children),
}));
// O bloco unificado é do calendário (G2): aqui só importa o que o cartão entrega a ele.
jest.mock('../agenda/itemDaAgenda', () => ({
  BlocoDaAgenda: ({ item, aoAbrir }: { item: { chave: string; titulo: string; origem: string }; aoAbrir: (i: unknown, o: null) => void }) =>
    require('react').createElement(require('react-native').Pressable, { testID: `bloco-${item.origem}`, accessibilityLabel: item.titulo, onPress: () => aoAbrir(item, null) }),
  MarcadorDaAgenda: () => null,
  useCorDaAgenda: () => () => 'transparent',
  itemDeAniversario: (a: { alunoId: string; nome: string }) => ({ chave: `aniversario:${a.alunoId}`, origem: 'ANIVERSARIO', titulo: a.nome }),
}));
jest.mock('../agenda/PainelDeAgendas', () => ({ PainelDeAgendas: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/Folha', () => ({ Folha: () => null }));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, dica, aoTocar }: { rotulo: string; dica?: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityRole: 'button', accessibilityLabel: rotulo, dica, onPress: aoTocar }),
}));
// A grade é da peça (`ui/MesEmGrade`): aqui importam os dias que o cartão entrega e o toque neles.
jest.mock('../../ui/MesEmGrade', () => ({
  MesEmGrade: ({ titulo, semanas, desenharDia, aoAnterior, aoProximo, aoAndar }: { titulo: string; semanas: ({ data: string } | null)[][]; desenharDia: (d: unknown) => ReactNode; aoAnterior: () => void; aoProximo: () => void; aoAndar: (n: number) => void }) =>
    require('react').createElement(require('react-native').View, { testID: 'mes', titulo, aoAnterior, aoProximo, aoAndar },
      semanas.flat().filter(Boolean).map((d) => require('react').createElement(require('react').Fragment, { key: d?.data }, desenharDia(d)))),
  DiaDaGrade: ({ rotulo, selecionado, sinal, aoTocar }: { rotulo: string; selecionado: boolean; sinal?: ReactNode; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityRole: 'button', accessibilityLabel: rotulo, accessibilityState: { selected: selecionado }, onPress: aoTocar }, sinal),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const HOJE = '2026-11-30';

function compromisso(id: string, data: string, hora: string, nomes: string[]): Compromisso {
  const h = Number(hora.slice(0, 2));
  return {
    id, responsavelId: null, responsavelNome: null, inicio: instanteDeBrasilia(data, hora), fim: instanteDeBrasilia(data, `${String(h + 1).padStart(2, '0')}:00`),
    data, hora, horaFim: `${String(h + 1).padStart(2, '0')}:00`, duracaoMinutos: 60, local: null, observacao: null, cancelado: false, versao: 0,
    serieId: null, tipo: 'OUTRO', ocorrenciaDaSerie: null, totalDaSerie: null, lembretesMinutos: [],
    participantes: nomes.map((nome, i) => ({ id: `al${i}`, nome, situacao: 'AGENDADO' as const })),
  };
}

const ENDERECO = '/treinador/agenda?visao=semana';
const SEM_RESUMO = { linhas: [], falhou: false };
const itensDe = (compromissos: Compromisso[]) => itensDaAgendaDoInicio({ hoje: HOJE, compromissos, aniversariantes: [{ alunoId: 'a1', nome: 'Zeca', dia: 6, mes: 12 }] });

function agendaCom(itens: AgendaDoInicio['itens'], extra: Partial<AgendaDoInicio> = {}): AgendaDoInicio {
  return {
    situacao: 'pronta', itens, mes: HOJE.slice(0, 7), irParaMes: jest.fn(), itensDoMes: itens, situacaoDoMes: 'pronta', aviso: null,
    filtro: agendasDoFiltroDoInicio([], [], true), ...extra,
  } as AgendaDoInicio;
}

function montar(agenda: AgendaDoInicio, extra: Partial<Parameters<typeof CartaoAgendaDoInicio>[0]> = {}) {
  let r!: ReactTestRenderer;
  Renderer.act(() => {
    r = Renderer.create(
      <CartaoAgendaDoInicio agenda={agenda} resumo={SEM_RESUMO} podeCriar meus={false} hoje={HOJE}
        aoCriar={() => undefined} aoAbrirItem={() => undefined} aoTentarDeNovo={() => undefined} {...extra} />,
    );
  });
  return r;
}

const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').flatMap((n) => n.children.filter((c): c is string => typeof c === 'string'));
const comNome = (r: ReactTestRenderer, nome: string) => r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === nome);
const botao = (r: ReactTestRenderer, nome: string): ReactTestInstance => comNome(r, nome)[0];
const tocar = (r: ReactTestRenderer, nome: string) => Renderer.act(() => botao(r, nome).props.onPress());
const blocos = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('bloco-') && n.props.onPress);
const push = () => require('expo-router').router.push as jest.Mock;

describe('CartaoAgendaDoInicio', () => {
  it('carregando: nada (o bloco mostra o esqueleto)', () => {
    expect(montar(agendaCom([], { situacao: 'carregando' })).toJSON()).toBeNull();
  });

  it('falha total: alerta com "Tentar de novo", e o resumo continua', () => {
    const tentar = jest.fn();
    const r = montar(agendaCom([], { situacao: 'falhou' }), { aoTentarDeNovo: tentar, resumo: { linhas: [{ tipo: 'cobrancas', texto: '4 cobranças', href: '/x' }], falhou: false } });
    expect(textos(r)).toEqual(expect.arrayContaining(['A agenda não carregou.', '4 cobranças']));
    tocar(r, 'Tentar carregar a agenda de novo');
    expect(tentar).toHaveBeenCalled();
  });

  it('vazio: uma frase só, com o calendário; nenhum botão de criar no corpo', () => {
    const r = montar(agendaCom([]));
    expect(textos(r).filter((t) => t.startsWith('Nada'))).toEqual(['Nada marcado nos próximos 30 dias']);
    expect(r.root.findAll((n) => n.props.testID === 'mes').length).toBeGreaterThan(0);
    expect(r.root.findAll((n) => /^Marcar/.test(String(n.props.accessibilityLabel)))).toHaveLength(0);
    expect(textos(r)).toContain('Próximos 30 dias');
    expect(textos(r)).not.toContain('Nenhum compromisso marcado');
  });

  it('Próximos: por dia, "3 alunos" e o aniversário no bloco unificado; tocar abre o item original', () => {
    const abrir = jest.fn();
    const r = montar(agendaCom(itensDe([compromisso('c1', HOJE, '17:00', ['Maria']), compromisso('c2', '2026-12-06', '09:00', ['Ana', 'Bia', 'Cris'])])), { aoAbrirItem: abrir });
    expect(textos(r)).toEqual(expect.arrayContaining(['Próximos 30 dias', 'Hoje', 'dom. 06/12']));
    // Há compromisso: sem a frase. E o link para a Agenda é só o ícone da faixa.
    expect(textos(r)).not.toContain('Nenhum compromisso marcado');
    expect(r.root.findAll((n) => /^Ver agenda completa/.test(String(n.props.accessibilityLabel)))).toHaveLength(0);
    const rotulos = r.root.findAll((n) => typeof n.type === 'string' && n.props.role === 'list').map((n) => n.props['aria-label']);
    expect(rotulos).toEqual(['segunda-feira, 30 de novembro, hoje', 'domingo, 6 de dezembro']);
    expect(blocos(r).map((b) => b.props.accessibilityLabel)).toEqual(['Maria', 'Zeca', '3 alunos']);
    Renderer.act(() => blocos(r)[1].props.onPress());
    expect(abrir).toHaveBeenCalledWith(expect.objectContaining({ origem: 'ANIVERSARIO', titulo: 'Zeca' }), null);
    // O balão recebe o compromisso original (com os nomes), não a cópia com "3 alunos".
    Renderer.act(() => blocos(r)[2].props.onPress());
    expect(abrir).toHaveBeenLastCalledWith(expect.objectContaining({ chave: 'compromisso:c2', titulo: 'Ana, Bia +1' }), null);
  });

  it('só aniversários: "Nenhum compromisso marcado" vem antes deles; com uma fonte falhando, não afirma', () => {
    const r = montar(agendaCom(itensDe([])));
    const t = textos(r);
    expect(t.indexOf('Nenhum compromisso marcado')).toBeGreaterThan(t.indexOf('Próximos 30 dias'));
    expect(blocos(r).map((b) => b.props.accessibilityLabel)).toEqual(['Zeca']);
    expect(textos(montar(agendaCom(itensDe([]), { aviso: 'Não carregaram os compromissos com alunos.' })))).not.toContain('Nenhum compromisso marcado');
  });

  it('com 12 itens mostra 5', () => {
    const r = montar(agendaCom(itensDaAgendaDoInicio({ hoje: HOJE, compromissos: Array.from({ length: 12 }, (_, i) => compromisso(`c${i}`, somarDias(HOJE, i), '10:00', ['Maria'])) })));
    expect(blocos(r)).toHaveLength(5);
  });

  it('dia vazio tocado: "Marcar neste dia" cria nele; tocar de novo volta aos Próximos', () => {
    const criar = jest.fn();
    const r = montar(agendaCom([], { mes: '2026-12' }), { aoCriar: criar });
    tocar(r, 'sexta-feira, 25 de dezembro');
    expect(textos(r)).toEqual(expect.arrayContaining(['sex. 25/12', 'Nada marcado neste dia']));
    tocar(r, 'Marcar neste dia: sexta-feira, 25 de dezembro');
    expect(criar).toHaveBeenCalledWith('2026-12-25');
    tocar(r, 'sexta-feira, 25 de dezembro');
    expect(textos(r)).toContain('Próximos 30 dias');
  });

  it('sem permissão de criar, ou em dia que já passou, não oferece "Marcar neste dia"', () => {
    const semCriar = montar(agendaCom([], { mes: '2026-12' }), { podeCriar: false });
    tocar(semCriar, 'sexta-feira, 25 de dezembro');
    expect(textos(semCriar)).not.toContain('Marcar neste dia');
    const passado = montar(agendaCom([]));
    tocar(passado, 'terça-feira, 10 de novembro');
    expect(textos(passado)).toContain('Nada marcado neste dia');
    expect(textos(passado)).not.toContain('Marcar neste dia');
  });

  it('dia com mais de 5: mostra 5 e leva ao dia na Agenda, no mesmo Meus', () => {
    const r = montar(agendaCom(itensDaAgendaDoInicio({ hoje: HOJE, compromissos: Array.from({ length: 7 }, (_, i) => compromisso(`c${i}`, HOJE, `${String(8 + i).padStart(2, '0')}:00`, ['Maria'])) })), { meus: true });
    tocar(r, 'segunda-feira, 30 de novembro, 7 itens, hoje');
    expect(blocos(r)).toHaveLength(5);
    tocar(r, 'Ver mais 2 na agenda');
    expect(push()).toHaveBeenLastCalledWith('/treinador/agenda?visao=dia&data=2026-11-30&meus=true');
  });

  it('o mês anda pelas setas e pelo teclado; a legenda só tem as agendas com ponto', () => {
    const agenda = agendaCom(itensDe([]), { mes: '2026-12' });
    const r = montar(agenda);
    expect(textos(r)).toContain('Aniversários');
    expect(textos(r)).not.toContain('Compromissos com alunos');
    const mes = r.root.findAll((n) => n.props.testID === 'mes')[0];
    Renderer.act(() => mes.props.aoProximo());
    expect(agenda.irParaMes).toHaveBeenLastCalledWith('2027-01');
    Renderer.act(() => mes.props.aoAndar(-1));
    expect(agenda.irParaMes).toHaveBeenLastCalledWith('2026-11');
  });

  it('resumo: cada linha é link; falha de uma fonte avisa com "Tentar de novo"', () => {
    const tentar = jest.fn();
    const r = montar(agendaCom([], { aviso: 'Não carregaram os eventos pessoais.' }), {
      aoTentarDeNovo: tentar, resumo: { linhas: [{ tipo: 'contratos', texto: '1 contrato termina este mês', href: '/treinador/contratos' }], falhou: true },
    });
    const link = r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'link')[0];
    Renderer.act(() => link.props.onPress());
    expect(push()).toHaveBeenLastCalledWith('/treinador/contratos');
    expect(textos(r)).toEqual(expect.arrayContaining(['1 contrato termina este mês', 'Não carregaram os eventos pessoais.', 'Parte dos prazos não carregou.']));
    tocar(r, 'Tentar de novo');
    expect(tentar).toHaveBeenCalled();
  });
});

describe('AcoesDaAgenda', () => {
  const acoes = (extra: Partial<Parameters<typeof AcoesDaAgenda>[0]> = {}) => {
    let r!: ReactTestRenderer;
    Renderer.act(() => {
      r = Renderer.create(<AcoesDaAgenda podeCriar abrir={ENDERECO} rotuloDoFiltro="Filtrar a agenda: compromissos de todos" filtrosAtivos={0} aoCriar={() => undefined} aoFiltrar={() => undefined} {...extra} />);
    });
    return r;
  };

  it('"Marcar" com texto, abrir e filtrar com dica e nome; sem "Atualizar"', () => {
    const criar = jest.fn();
    const r = acoes({ aoCriar: criar });
    expect(textos(r)).toEqual(['Marcar']);
    tocar(r, 'Marcar na agenda');
    expect(criar).toHaveBeenCalled();
    expect(botao(r, 'Abrir agenda').props.dica).toBe('Abrir agenda');
    expect(botao(r, 'Filtrar a agenda: compromissos de todos').props.dica).toBe('Filtrar a agenda');
    expect(r.root.findAll((n) => /^Atualizar/.test(String(n.props.accessibilityLabel)))).toHaveLength(0);
  });

  it('conta os filtros valendo; sem permissão não há "Marcar"', () => {
    expect(textos(acoes({ filtrosAtivos: 3, podeCriar: false }))).toEqual(['3']);
  });
});

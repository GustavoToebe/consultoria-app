/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import type { Compromisso } from '../../api/agendaTipos';
import { montarAgendaDoInicio, type AgendaDoInicio } from '../../dominio/agendaDoInicio';
import { instanteDeBrasilia } from '../../dominio/agendaPresencial';
import { CartaoAgendaDoInicio } from './CartaoAgendaDoInicio';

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
  itemDeAniversario: (a: { alunoId: string; nome: string }) => ({ chave: `aniversario:${a.alunoId}`, origem: 'ANIVERSARIO', titulo: a.nome }),
}));
jest.mock('../agenda/PainelDeAgendas', () => ({ PainelDeAgendas: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/Folha', () => ({ Folha: () => null }));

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

function montar(agenda: AgendaDoInicio, extra: Partial<Parameters<typeof CartaoAgendaDoInicio>[0]> = {}) {
  let r!: ReactTestRenderer;
  Renderer.act(() => {
    r = Renderer.create(
      <CartaoAgendaDoInicio situacao="pronta" agenda={agenda} aviso={null} escondidas={0} podeCriar hoje={HOJE} enderecoCompleto="/treinador/agenda?visao=semana"
        aoCriar={() => undefined} aoAbrirItem={() => undefined} aoTentarDeNovo={() => undefined} {...extra} />,
    );
  });
  return r;
}

const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').flatMap((n) => n.children.filter((c): c is string => typeof c === 'string'));
const botao = (r: ReactTestRenderer, nome: string): ReactTestInstance => r.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === nome);
const VAZIA = montarAgendaDoInicio({ hoje: HOJE });

describe('CartaoAgendaDoInicio', () => {
  it('carregando: nada (o bloco mostra o esqueleto)', () => {
    expect(montar(VAZIA, { situacao: 'carregando' }).toJSON()).toBeNull();
  });

  it('falha total: alerta com "Tentar de novo"', () => {
    const tentar = jest.fn();
    const r = montar(VAZIA, { situacao: 'falhou', aoTentarDeNovo: tentar });
    expect(textos(r)).toContain('A agenda não carregou.');
    Renderer.act(() => botao(r, 'Tentar carregar a agenda de novo').props.onPress());
    expect(tentar).toHaveBeenCalled();
  });

  it('vazio: a frase e o "+" (só com permissão de criar); diz quando o filtro esconde agendas', () => {
    const criar = jest.fn();
    const r = montar(VAZIA, { aoCriar: criar, escondidas: 2 });
    expect(textos(r)).toEqual(expect.arrayContaining(['Novembro', 'Nada agendado', 'Nada mais até 31 de dezembro', '2 agendas estão escondidas pelo filtro.']));
    Renderer.act(() => botao(r, 'Marcar na agenda').props.onPress());
    expect(criar).toHaveBeenCalled();
    // No vazio com o "Marcar na agenda", uma ação só; sem permissão de criar, o "Ver agenda completa" no lugar.
    expect(r.root.findAll((n) => n.props.accessibilityLabel?.startsWith?.('Ver agenda completa'))).toHaveLength(0);
    const semCriar = montar(VAZIA, { podeCriar: false });
    expect(semCriar.root.findAll((n) => n.props.accessibilityLabel === 'Marcar na agenda')).toHaveLength(0);
    expect(botao(semCriar, 'Ver agenda completa')).toBeTruthy();
  });

  it('hoje sem nada e itens depois: "Nada agendado" em hoje, com o dia por extenso', () => {
    const r = montar(montarAgendaDoInicio({ hoje: HOJE, compromissos: [compromisso('c1', '2026-12-03', '10:00', ['Maria'])] }));
    expect(textos(r)).toEqual(expect.arrayContaining(['Novembro', 'Dezembro', 'Nada agendado']));
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'segunda-feira, 30 de novembro, hoje: Nada agendado').length).toBeGreaterThan(0);
    // Com itens na janela, sem a frase do vazio nem o "Marcar na agenda" do vazio.
    expect(textos(r)).not.toContain('Nada mais até 31 de dezembro');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Marcar na agenda')).toHaveLength(0);
  });

  it('lista por mês e dia, hoje marcado no rótulo, "3 alunos" e o aniversário no bloco unificado; tocar abre o item', () => {
    const agenda = montarAgendaDoInicio({
      hoje: HOJE,
      compromissos: [compromisso('c1', HOJE, '17:00', ['Maria']), compromisso('c2', '2026-12-06', '09:00', ['Ana', 'Bia', 'Cris'])],
      aniversariantes: [{ alunoId: 'a1', nome: 'Zeca', dia: 6, mes: 12 }],
    });
    const abrir = jest.fn();
    const r = montar(agenda, { aoAbrirItem: abrir });
    expect(textos(r)).toEqual(expect.arrayContaining(['Novembro', 'Dezembro', 'seg.', 'dom.']));
    const rotulos = r.root.findAll((n) => typeof n.type === 'string' && n.props.role === 'list' && typeof n.props['aria-label'] === 'string').map((n) => n.props['aria-label']);
    expect(rotulos).toEqual(expect.arrayContaining(['segunda-feira, 30 de novembro, hoje', 'domingo, 6 de dezembro']));
    const blocos = r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('bloco-') && n.props.onPress);
    expect(blocos.map((b) => b.props.accessibilityLabel)).toEqual(['Maria', 'Zeca', '3 alunos']);
    Renderer.act(() => blocos[1].props.onPress());
    expect(abrir).toHaveBeenCalledWith(expect.objectContaining({ origem: 'ANIVERSARIO', titulo: 'Zeca' }), null);
    // O balão recebe o compromisso original (com os nomes), não a cópia com "3 alunos".
    Renderer.act(() => blocos[2].props.onPress());
    expect(abrir).toHaveBeenLastCalledWith(expect.objectContaining({ chave: 'compromisso:c2', titulo: 'Ana, Bia +1' }), null);
    // Com itens, o "Ver agenda completa" está sempre lá (não só acima de 8) e leva à agenda.
    Renderer.act(() => botao(r, 'Ver agenda completa: 3 itens até 31 de dezembro').props.onPress());
    expect(require('expo-router').router.push).toHaveBeenCalledWith('/treinador/agenda?visao=semana');
    expect(botao(montar(montarAgendaDoInicio({ hoje: HOJE, compromissos: [compromisso('c1', HOJE, '17:00', ['Maria'])] })),
      'Ver agenda completa: 1 item até 31 de dezembro')).toBeTruthy();
  });

  it('sem corte: todos os itens na região que rola; falha parcial: o aviso com "Tentar de novo"', () => {
    const compromissos = Array.from({ length: 150 }, (_, i) => compromisso(`c${i}`, `2026-12-${String(1 + (i % 31)).padStart(2, '0')}`, `${String(6 + (i % 12)).padStart(2, '0')}:00`, ['Maria']));
    const r = montar(montarAgendaDoInicio({ hoje: HOJE, compromissos }), { aviso: 'Não carregaram os eventos pessoais.' });
    const regiao = r.root.find((n) => typeof n.type !== 'string' && n.props.role === 'region');
    expect(regiao.props['aria-label']).toBe('Agenda de hoje a 31 de dezembro');
    expect(regiao.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('bloco-') && n.props.onPress)).toHaveLength(150);
    // O aviso e o "Ver agenda completa" ficam fora da rolagem, sempre à vista.
    expect(regiao.findAll((n) => n.props.accessibilityLabel?.startsWith?.('Ver agenda completa'))).toHaveLength(0);
    expect(botao(r, 'Ver agenda completa: 150 itens até 31 de dezembro')).toBeTruthy();
    expect(textos(r)).toContain('Não carregaram os eventos pessoais.');
    expect(botao(r, 'Tentar de novo')).toBeTruthy();
  });
});

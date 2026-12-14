import type { ReactTestInstance } from 'react-test-renderer';
/* eslint-disable @typescript-eslint/no-require-imports */
import type { ResumoDaSessaoPorContagem } from '../../dominio/inspetorDoTreino';
import type { PontoParaRevisar } from '../../dominio/pontosParaRevisar';
import { ResumoDaSessao } from './ResumoDaSessao';

/** Resumo da sessão (SERIE-ABERTA 0.5): coluna fixa com tudo aberto; faixa compacta com o detalhe recolhido; pontos clicáveis. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', identificacao: require('../../tema/tokens').coresDeIdentificacao(require('../../tema/tokens').ESCURO, 'escuro'), bordas: { bloco: 2, item: 2 }, fatorTexto: 1 }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
// O botão vira um alvo com o nome acessível e o toque (o de verdade lê o movimento reduzido do Reanimated).
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotuloAcessivel, rotulo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const RESUMO: ResumoDaSessaoPorContagem = {
  exercicios: 7, series: 23, seriesDeTrabalho: 16,
  porTipo: [{ codigo: 'AQUECIMENTO', nome: 'Aquecimento', quantidade: 4 }, { codigo: 'WORKING', nome: 'WS', quantidade: 16 }],
  porGrupoMuscular: [{ grupo: 'Peito', seriesDeTrabalho: 3 }, { grupo: 'Quadríceps', seriesDeTrabalho: 2 }],
};
const ponto = (b: number): PontoParaRevisar => ({
  sessaoUid: 's', sessaoIndice: 0, exercicioUid: 'e1', exercicioNome: 'Agachamento livre', serieUid: `x${b}`, bloco: b,
  texto: `Agachamento livre · Série ${b + 1} sem descanso`, caminho: `sessoes[0].exercicios[0].series[${b}].descansoSegundos`,
});

function montar(props: Partial<Parameters<typeof ResumoDaSessao>[0]> = {}) {
  let raiz!: Raiz;
  Renderer.act(() => { raiz = Renderer.create(<ResumoDaSessao resumo={RESUMO} {...props} />); });
  // O texto de cada nó com os aninhados juntos (a faixa dos totais põe "7\nexercícios" num nó só, 12/12), espaço normalizado.
  const textoDoNo = (t: ReactTestInstance): string => t.children.map((c) => (typeof c === 'string' ? c : textoDoNo(c))).join('');
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => textoDoNo(t).replace(/\s+/g, ' '));
  return { raiz, textos };
}

describe('ResumoDaSessao', () => {
  it('coluna: totais, séries por tipo e por grupo à vista; sem pontos, sem a caixa âmbar', () => {
    const { textos } = montar();
    expect(textos()).toEqual(expect.arrayContaining(['7 exercícios', '23 séries', '16 de trabalho', 'Séries por tipo', 'Aquecimento', 'Séries de trabalho por grupo', 'Peito']));
    expect(textos().some((t) => t.includes('para revisar'))).toBe(false);
  });

  it('pontos para revisar: tocar abre a série do ponto; acima de 5, "e mais N"', () => {
    const aoAbrirPonto = jest.fn();
    const pontos = [0, 1, 2, 3, 4, 5, 6].map(ponto);
    const { raiz, textos } = montar({ pontos, aoAbrirPonto });
    expect(textos()).toEqual(expect.arrayContaining(['7 pontos para revisar', 'e mais 2']));
    const botoes = raiz.root.findAll((x) => x.props.accessibilityRole === 'button' && typeof x.props.onPress === 'function' && String(x.props.accessibilityLabel).startsWith('Abrir:'));
    expect(botoes.map((b) => b.props.accessibilityLabel)).toHaveLength(5);
    Renderer.act(() => botoes[1].props.onPress());
    expect(aoAbrirPonto).toHaveBeenCalledWith(pontos[1]);
  });

  it('compacto: pontos à vista, sem os totais (estão no cabeçalho da sessão), o detalhe por tipo e grupo recolhido', () => {
    const { raiz, textos } = montar({ compacto: true, pontos: [ponto(4)] });
    expect(textos()).toEqual(expect.arrayContaining(['1 ponto para revisar', 'Séries por tipo e por grupo', '4 Aquec., 16 WS']));
    expect(textos()).not.toContain('7 exercícios');
    expect(textos()).not.toContain('16 de trabalho');
    expect(textos()).not.toContain('Peito');
    const abrir = raiz.root.find((x) => x.props.accessibilityLabel === 'Séries por tipo e por grupo' && typeof x.props.onPress === 'function');
    Renderer.act(() => abrir.props.onPress());
    expect(textos()).toContain('Peito');
  });

  it('semTrabalho (Simples, sessão toda simples): totais e o título do grupo sem "de trabalho"', () => {
    const { textos } = montar({ semTipos: true, semTrabalho: true });
    expect(textos()).toEqual(expect.arrayContaining(['7 exercícios', '23 séries', 'Séries por grupo', 'Peito']));
    expect(textos().some((t) => t.includes('de trabalho'))).toBe(false);
  });

  it('sessão sem exercício não mostra nada', () => {
    const { raiz } = montar({ resumo: { ...RESUMO, exercicios: 0 } });
    expect(raiz.toJSON()).toBeNull();
  });

  it('semTipos (modo Simples): sem "Séries por tipo", nem na coluna nem na faixa; o recolhido resume por grupo', () => {
    const coluna = montar({ semTipos: true });
    expect(coluna.textos()).toEqual(expect.arrayContaining(['Séries de trabalho por grupo', 'Peito']));
    expect(coluna.textos()).not.toContain('Séries por tipo');
    expect(coluna.textos()).not.toContain('Aquecimento');
    const faixa = montar({ semTipos: true, compacto: true });
    expect(faixa.textos()).toEqual(expect.arrayContaining(['Séries por grupo', '3 Peito, 2 Quadríceps']));
    expect(faixa.textos()).not.toContain('Séries por tipo e por grupo');
  });

  it('"Sem grupo" (11/12) por último, com a barra e o número em tom suave; os grupos de verdade seguem em ciano', () => {
    const tokens = require('../../tema/tokens');
    const ciano = tokens.coresDeIdentificacao(tokens.ESCURO, 'escuro').CIANO.cor;
    const { raiz } = montar({ resumo: { ...RESUMO, porGrupoMuscular: [{ grupo: 'Peito', seriesDeTrabalho: 3 }, { grupo: 'Sem grupo', seriesDeTrabalho: 2 }] } });
    const linhas = raiz.root.findAll((x) => typeof x.type === 'string' && /^(Peito|Sem grupo): \d+$/.test(x.props.accessibilityLabel ?? ''));
    expect(linhas.map((l) => l.props.accessibilityLabel)).toEqual(['Peito: 3', 'Sem grupo: 2']);
    const corDaBarra = (l: (typeof linhas)[number]) => RN.StyleSheet.flatten(l.findAll((x) => typeof x.type === 'string' && RN.StyleSheet.flatten(x.props.style)?.height === 6 && RN.StyleSheet.flatten(x.props.style)?.backgroundColor !== tokens.ESCURO.superficie2)[0].props.style).backgroundColor;
    expect(corDaBarra(linhas[0])).toBe(ciano);
    expect(corDaBarra(linhas[1])).toBe(tokens.ESCURO.bordaCampo);
  });

  it('cardio (11/12): o selo nos totais e o bloco "Cardio" por tipo, com o "sem duração"; sem cardio, nem selo nem bloco', () => {
    const cardio = { segundos: 50 * 60, sessoes: 1, semDuracao: 1, porTipo: [{ tipo: 'Contínuo', segundos: 50 * 60 }] };
    const comCardio = montar({ resumo: { ...RESUMO, cardio } });
    expect(comCardio.textos()).toEqual(expect.arrayContaining(['Cardio 50 min', 'Cardio', 'Contínuo · 50 min', '1 sem duração']));
    // Na faixa compacta o bloco segue à vista (fora do recolhível); os totais ficam no cabeçalho da sessão.
    const faixa = montar({ resumo: { ...RESUMO, cardio }, compacto: true });
    expect(faixa.textos()).toEqual(expect.arrayContaining(['Contínuo · 50 min']));
    expect(faixa.textos()).not.toContain('Cardio 50 min');
    const semCardio = montar({ resumo: { ...RESUMO, cardio: { segundos: 0, sessoes: 0, semDuracao: 0, porTipo: [] } } });
    expect(semCardio.textos().some((t) => t.startsWith('Cardio') || t.includes('min'))).toBe(false);
  });
});

describe('ResumoDaSessao: adicionar à biblioteca (D6)', () => {
  const ROTULO = 'Adicionar à biblioteca: exercícios fora da biblioteca desta sessão';
  const botoes = (raiz: Raiz) => raiz.root.findAll((n) => n.props.accessibilityLabel === ROTULO && typeof n.props.onPress === 'function');
  const COM_SEM_GRUPO = { ...RESUMO, porGrupoMuscular: [{ grupo: 'Peito', seriesDeTrabalho: 3 }, { grupo: 'Sem grupo', seriesDeTrabalho: 2 }] };

  it('com "Sem grupo" e a ação: o botão ao lado de "Séries por grupo" chama o editor', () => {
    const aoAdicionar = jest.fn();
    const { raiz } = montar({ resumo: COM_SEM_GRUPO, aoAdicionarNaBiblioteca: aoAdicionar });
    expect(botoes(raiz).length).toBeGreaterThan(0);
    Renderer.act(() => { botoes(raiz)[0].props.onPress(); });
    expect(aoAdicionar).toHaveBeenCalledTimes(1);
  });

  it('sem "Sem grupo" ou sem a ação: sem botão', () => {
    expect(botoes(montar({ aoAdicionarNaBiblioteca: jest.fn() }).raiz)).toHaveLength(0);
    expect(botoes(montar({ resumo: COM_SEM_GRUPO }).raiz)).toHaveLength(0);
  });
});

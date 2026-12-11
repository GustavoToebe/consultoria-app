/* eslint-disable @typescript-eslint/no-require-imports */
import type { ConteudoTreino, Problema } from '../../api/tipos';
import { exercicio, serie, sessao } from '../../dominio/exemplosDeTreino.apoioTeste';
import { BotaoDaValidacao, ContadoresDoTreino, EstadoDasPendencias } from './ContadoresDoTreino';

/**
 * Cabeçalho das Sessões (SERIE-ABERTA 0.3): "Sessões" + "N sessões · N exercícios · N séries", o selo das pendências
 * antes da ação e, com pendência, o selo clicável que leva à primeira (erro antes do ponto para revisar).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1, identificacao: require('../../tema/tokens').coresDeIdentificacao(require('../../tema/tokens').ESCURO, 'escuro') }),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto, tipo }: { texto: string; tipo?: string }) => require('react').createElement(require('react-native').Text, { testID: `selo-${tipo}` }, texto),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const textos = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => x.props.children as string);
const tocaveis = (raiz: Raiz) => raiz.root.findAll((x) => typeof x.type !== 'string' && typeof x.props.onPress === 'function' && x.parent?.props.onPress !== x.props.onPress);
const botoes = tocaveis;

// Duas sessões, 3 exercícios, 4 séries; todas com descanso (nenhum ponto para revisar).
const comDescanso = (uid: string) => serie(uid, { descansoSegundos: 90 });
const clusterSemDescanso = (uid: string) => serie(uid, { descansoSegundos: null, tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 } });
const conteudo = (extra: Partial<ConteudoTreino> = {}): ConteudoTreino => ({
  objetivo: null,
  orientacoes: null,
  sessoes: [
    sessao('a', [exercicio('e1', { series: [comDescanso('s1'), comDescanso('s2')] }), exercicio('e2', { series: [comDescanso('s3')] })]),
    sessao('b', [exercicio('e3', { series: [comDescanso('s4')] })]),
  ],
  ...extra,
});

function montar(props: Partial<Parameters<typeof ContadoresDoTreino>[0]> = {}) {
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(
      <ContadoresDoTreino conteudo={conteudo()} erros={[]} modelo aoIrAPendencia={() => undefined}
        acao={<RN.Text>Colar treino (Docs / PDF)</RN.Text>} {...props} />,
    );
  });
  return raiz;
}

describe('ContadoresDoTreino', () => {
  it('título "Sessões" com os totais do plano ao lado, um selo por número, sem o "(N)" nem o "Plano inteiro"', () => {
    const t = textos(montar());
    expect(t).toContain('Sessões');
    expect(t.indexOf('2 sessões')).toBeGreaterThan(t.indexOf('Sessões'));
    expect(t.slice(t.indexOf('2 sessões'), t.indexOf('2 sessões') + 3)).toEqual(['2 sessões', '3 exercícios', '4 séries']);
    expect(t.some((x) => x.startsWith('Plano inteiro') || x.startsWith('Sessões ('))).toBe(false);
  });

  it('o selo vem antes da ação ("Colar treino")', () => {
    const t = textos(montar());
    expect(t.indexOf('Sem pendências')).toBeLessThan(t.indexOf('Colar treino (Docs / PDF)'));
  });

  it('o seletor do modo (`antes`, 03/12) entra na mesma linha, antes do selo e da ação', () => {
    const t = textos(montar({ antes: <RN.Text>Simples · Avançado</RN.Text> }));
    expect(t.indexOf('Simples · Avançado')).toBeGreaterThan(-1);
    expect(t.indexOf('Simples · Avançado')).toBeLessThan(t.indexOf('Sem pendências'));
    expect(t.indexOf('Sem pendências')).toBeLessThan(t.indexOf('Colar treino (Docs / PDF)'));
  });
});

describe('EstadoDasPendencias', () => {
  const montarEstado = (props: Partial<Parameters<typeof EstadoDasPendencias>[0]> = {}) => {
    let raiz!: Raiz;
    Renderer.act(() => {
      raiz = Renderer.create(<EstadoDasPendencias conteudo={conteudo()} erros={[]} modelo aoIrAPendencia={() => undefined} {...props} />);
    });
    return raiz;
  };

  it('sem pendência: selo de sucesso, sem botão ("Sem pendências" no modelo, "Pronto para publicar" no aluno)', () => {
    const modelo = montarEstado();
    expect(modelo.root.findByProps({ testID: 'selo-sucesso' }).props.children).toBe('Sem pendências');
    expect(botoes(modelo)).toHaveLength(0);
    expect(montarEstado({ modelo: false }).root.findByProps({ testID: 'selo-sucesso' }).props.children).toBe('Pronto para publicar');
  });

  it('com erro: "● N pendências" em perigo, e o toque leva à primeira pendência', () => {
    const aoIrAPendencia = jest.fn();
    const erros: Problema[] = [{ caminho: 'sessoes[0].nome', mensagem: 'Informe o nome.' }, { caminho: 'sessoes[1].nome', mensagem: 'Informe o nome.' }];
    const raiz = montarEstado({ erros, aoIrAPendencia });
    expect(textos(raiz)).toContain('2 pendências');
    expect(raiz.root.findAllByProps({ testID: 'selo-perigo' })).toHaveLength(0);
    const [botao] = botoes(raiz);
    expect(botao.props.accessibilityLabel).toBe('2 pendências · Ir à primeira pendência');
    Renderer.act(() => botao.props.onPress());
    expect(aoIrAPendencia).toHaveBeenCalledWith(expect.objectContaining({ total: 2, sessaoUid: 'a' }), expect.any(Array));
  });

  it('plano do aluno com erro: botão "N problemas para publicar" com o nome acessível do que impede publicar', () => {
    const um = montarEstado({ modelo: false, erros: [{ caminho: 'sessoes[0].nome', mensagem: 'x' }] });
    expect(textos(um)).toContain('1 problema para publicar');
    expect(botoes(um)[0].props.accessibilityLabel).toBe('Ver 1 problema que impede publicar · Ir à primeira pendência');
    const dois = montarEstado({ modelo: false, erros: [{ caminho: 'sessoes[0].nome', mensagem: 'x' }, { caminho: 'sessoes[1].nome', mensagem: 'x' }] });
    expect(botoes(dois)[0].props.accessibilityLabel).toBe('Ver 2 problemas que impedem publicar · Ir à primeira pendência');
  });

  it('cluster sem descanso: com `aoIrAoPonto` entra no selo em âmbar e o toque abre o ponto; sem ele, não conta', () => {
    const semDescanso = conteudo({ sessoes: [sessao('a', [exercicio('e1', { nome: 'Agachamento livre', series: [clusterSemDescanso('s1')] })])] });
    expect(montarEstado({ conteudo: semDescanso }).root.findByProps({ testID: 'selo-sucesso' })).toBeTruthy();

    const aoIrAoPonto = jest.fn();
    const raiz = montarEstado({ conteudo: semDescanso, aoIrAoPonto, modelo: false });
    expect(raiz.root.findByProps({ testID: 'selo-atencao' }).props.children).toBe('1 ponto para revisar');
    Renderer.act(() => botoes(raiz)[0].props.onPress());
    expect(aoIrAoPonto).toHaveBeenCalledWith(expect.objectContaining({ exercicioUid: 'e1', texto: 'Agachamento livre · Série 1 sem descanso' }));
  });

  it('erro e ponto juntos: o erro vai primeiro', () => {
    const aoIrAPendencia = jest.fn();
    const aoIrAoPonto = jest.fn();
    const semDescanso = conteudo({ sessoes: [sessao('a', [exercicio('e1', { series: [clusterSemDescanso('s1')] })])] });
    const raiz = montarEstado({ conteudo: semDescanso, erros: [{ caminho: 'sessoes[0].nome', mensagem: 'x' }], aoIrAPendencia, aoIrAoPonto });
    expect(textos(raiz)).toContain('2 pendências');
    Renderer.act(() => botoes(raiz)[0].props.onPress());
    expect(aoIrAPendencia).toHaveBeenCalled();
    expect(aoIrAoPonto).not.toHaveBeenCalled();
  });
});

describe('BotaoDaValidacao (topo do plano do aluno, 09/12)', () => {
  const montarBotao = (props: Partial<Parameters<typeof BotaoDaValidacao>[0]> = {}) => {
    let raiz!: Raiz;
    Renderer.act(() => {
      raiz = Renderer.create(<BotaoDaValidacao conteudo={conteudo()} erros={[]} modelo={false} aoIrAPendencia={() => undefined} aoValidar={() => undefined} validando={false} {...props} />);
    });
    return raiz;
  };

  it('pronto: "Pronto para publicar" e o toque só valida', () => {
    const aoValidar = jest.fn();
    const aoIrAPendencia = jest.fn();
    const raiz = montarBotao({ aoValidar, aoIrAPendencia });
    expect(textos(raiz)).toContain('Pronto para publicar');
    const [botao] = botoes(raiz);
    expect(botao.props.accessibilityLabel).toBe('Pronto para publicar · Validar');
    Renderer.act(() => botao.props.onPress());
    expect(aoValidar).toHaveBeenCalledTimes(1);
    expect(aoIrAPendencia).not.toHaveBeenCalled();
  });

  it('com erro: "N problemas para publicar"; o toque valida e leva à primeira pendência; validando, não repete', () => {
    const aoValidar = jest.fn();
    const aoIrAPendencia = jest.fn();
    const erros: Problema[] = [{ caminho: 'sessoes[0].nome', mensagem: 'x' }, { caminho: 'sessoes[1].nome', mensagem: 'x' }];
    const raiz = montarBotao({ erros, aoValidar, aoIrAPendencia });
    expect(textos(raiz)).toContain('2 problemas para publicar');
    const [botao] = botoes(raiz);
    expect(botao.props.accessibilityLabel).toBe('2 problemas para publicar · Validar · Ir à primeira pendência');
    Renderer.act(() => botao.props.onPress());
    expect(aoValidar).toHaveBeenCalledTimes(1);
    expect(aoIrAPendencia).toHaveBeenCalledWith(expect.objectContaining({ sessaoUid: 'a' }), expect.any(Array));
    const ocupado = montarBotao({ erros, aoValidar, validando: true });
    Renderer.act(() => botoes(ocupado)[0].props.onPress());
    expect(aoValidar).toHaveBeenCalledTimes(1);
  });

  it('o cabeçalho das Sessões do plano do aluno fica sem o selo (`semPendencias`)', () => {
    const raiz = montar({ modelo: false, semPendencias: true });
    expect(raiz.root.findAllByProps({ testID: 'selo-sucesso' })).toHaveLength(0);
    expect(textos(raiz)).not.toContain('Pronto para publicar');
  });
});

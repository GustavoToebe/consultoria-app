import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CartaoExercicio, type PropsDoCartaoExercicio } from './CartaoExercicio';

/**
 * Corpo do exercício (04/11): sem Modalidade, "Carga do exercício" nem "Progressão de carga"; "Instruções, vídeo e
 * cadência (opcional)" nasce fechado (mesmo com conteúdo), abre com nome vazio, alterna no toque e fica aberto com erro dentro.
 * As peças com primitivos nativos viram falsas que só repassam rótulo, estado e toque; as séries não entram aqui.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/Botao', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Botao: ({ rotuloAcessivel, rotulo, tipo, aoTocar }: { rotuloAcessivel?: string; rotulo: string; tipo?: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar, testID: `botao-${tipo ?? 'primario'}` }),
}));
const campoFalso = ({ rotulo, erro }: { rotulo: string; erro?: string }) =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react').createElement(require('react-native').View, { accessibilityLabel: `campo ${rotulo}`, accessibilityHint: erro });
jest.mock('../../ui/Campo', () => ({ Campo: campoFalso }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: campoFalso }));
jest.mock('../../ui/Selo', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../../ui/DemonstracaoDoExercicio', () => ({ DemonstracaoDoExercicio: () => null }));
jest.mock('../FolhaDeAcoes', () => {
  const { Pressable } = jest.requireActual('react-native');
  // O menu ⋯ sem a Folha: cada ação vira um botão com o nome acessível do item da folha ("rótulo, detalhe").
  return { FolhaDeAcoes: ({ acoes }: { acoes: { rotulo: string; detalhe?: string; aoTocar: () => void }[] }) =>
    acoes.map((a) => <Pressable key={a.rotulo} accessibilityLabel={`${a.rotulo}, ${a.detalhe}`} onPress={a.aoTocar} />) };
});
// As séries viram marcadores com o que interessa ao cartão (somente leitura, linha simples, folha da carga).
jest.mock('./EditorSeries', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  EditorSeries: ({ somenteLeitura }: { somenteLeitura?: boolean }) => require('react').createElement(require('react-native').View, { accessibilityLabel: somenteLeitura ? 'tabela somente leitura' : 'tabela editavel' }),
  BotaoDeMover: () => null,
}));
jest.mock('./SimplesLinhaDeSeries', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SimplesLinhaDeSeries: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'linha simples' }),
}));
jest.mock('./SimplesCargaOpcional', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SimplesCargaOpcional: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'folha Carga (opcional)' }),
}));
jest.mock('./SimplesRirOpcional', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SimplesRirOpcional: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'folha RIR (opcional)' }),
}));
jest.mock('./EditorDoCardio', () => ({ EditorDoCardio: () => null }));
jest.mock('./AlternativasDoExercicio', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  AlternativasDoExercicio: () => require('react').createElement(require('react-native').View, { accessibilityLabel: 'secao Alternativas de troca' }),
}));
// A folha sem animação nem portal: o título e os itens, para o "Mover para outra sessão…".
jest.mock('../../ui/Folha', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Folha: ({ titulo, children }: { titulo: string; children?: unknown }) => require('react').createElement(require('react-native').View, { accessibilityLabel: `folha ${titulo}` }, children),
}));
jest.mock('../../ui/ItemDeLista', () => ({
  ItemDeLista: ({ titulo, detalhe, desabilitado, aoTocar }: { titulo: string; detalhe?: string; desabilitado?: boolean; aoTocar: () => void }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: `${titulo}, ${detalhe}`, disabled: desabilitado, onPress: aoTocar }),
}));

// PC: o "Trocar exercício" é botão com texto (abaixo de 768 px vira só o ícone).
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.spyOn(require('react-native'), 'useWindowDimensions').mockImplementation(() => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Arvore = import('react-test-renderer').ReactTestRenderer;

const EXTRAS = 'Nome de exibição e instruções';

function montar(e: ExercicioPlano, extra: { total?: number; grupoMuscular?: string; aoAbrir?: () => void } & Partial<PropsDoCartaoExercicio> = {}): Arvore {
  let arvore: Arvore | undefined;
  Renderer.act(() => {
    arvore = Renderer.create(
      <CartaoExercicio exercicio={e} posicao={0} total={extra.total ?? 1} aberto comProblema={false} config={null}
        grupoMuscular={extra.grupoMuscular} aoAbrir={extra.aoAbrir}
        aoMudar={() => undefined} aoMover={() => undefined} aoRemover={() => undefined}
        aoEscolherDaBiblioteca={() => undefined} aoUsarReceita={() => undefined} aoSalvarReceita={() => undefined}
        destinos={extra.destinos} aoMoverParaSessao={extra.aoMoverParaSessao}
        aoAdicionarAlternativa={extra.aoAdicionarAlternativa} aoTrocarEmTodas={extra.aoTrocarEmTodas}
        simples={extra.simples} aoMudarParaAvancado={extra.aoMudarParaAvancado} />,
    );
  });
  return arvore as Arvore;
}
const botaoDosExtras = (a: Arvore) => a.root.findAll((n) => String(n.props.accessibilityLabel ?? '').startsWith(EXTRAS) && typeof n.props.onPress === 'function')[0];
const aberto = (a: Arvore) => botaoDosExtras(a).props.accessibilityState?.expanded as boolean;
const temCampo = (a: Arvore, rotulo: string) => a.root.findAll((n) => n.props.accessibilityLabel === `campo ${rotulo}`).length > 0;
const textos = (a: Arvore) => JSON.stringify(a.toJSON());

const base = exercicio('ex', { nome: 'Supino de teste', modalidade: 'LIVRE', series: [serie('s1')] });

describe('CartaoExercicio: botão Trocar exercício (19/11)', () => {
  it('o nome acessível começa por "Trocar exercício" e leva o nome; o nome antigo não existe', () => {
    const a = montar(base);
    const toque = (rotulo: string) => a.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
    expect(toque('Trocar exercício: Supino de teste').length).toBeGreaterThan(0);
    expect(toque('Trocar Supino de teste')).toHaveLength(0);
    expect(toque('Trocar exercício: o exercício')).toHaveLength(0);
    expect(montar({ ...base, nome: '' }).root.findAll((n) => n.props.accessibilityLabel === 'Trocar exercício: o exercício').length).toBeGreaterThan(0);
  });
});

describe('CartaoExercicio: cabeçalho do editor do exercício (27/11)', () => {
  const textosSoltos = (a: Arvore) => a.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
  const tipoDoTrocar = (a: Arvore) => a.root.findAll((n) => String(n.props.accessibilityLabel ?? '').startsWith('Trocar exercício:') && typeof n.props.testID === 'string')[0]?.props.testID;

  it('posição, grupo e a modalidade por extenso em cima; o nome embaixo', () => {
    const a = montar({ ...base, nome: 'Agachamento livre' }, { total: 7, grupoMuscular: 'Quadríceps' });
    const t = textosSoltos(a);
    expect(t).toContain('Exercício 1 de 7 · Quadríceps · Peso livre');
    expect(t).toContain('Agachamento livre');
    // Sem grupo nem modalidade conhecida, só a posição.
    expect(textosSoltos(montar({ ...base, modalidade: null }))).toContain('Exercício 1 de 1');
    // Cardio da biblioteca com o grupo "Cardio": a palavra uma vez só.
    expect(textosSoltos(montar({ ...base, modalidade: 'CARDIO' }, { grupoMuscular: 'Cardio' }))).toContain('Exercício 1 de 1 · Cardio');
  });

  it('"Trocar exercício" é acao no painel (uma vez na área) e secundario no cartão empilhado (um por cartão)', () => {
    expect(tipoDoTrocar(montar(base))).toBe('botao-acao');
    expect(tipoDoTrocar(montar(base, { aoAbrir: () => undefined }))).toBe('botao-secundario');
  });

  it('⋯ (com mais de um exercício) e "Excluir exercício" em perigo ao lado', () => {
    const a = montar(base, { total: 2 });
    expect(a.root.findAll((n) => n.props.accessibilityLabel === `Mais ações de ${base.nome}` && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
    const excluir = a.root.findAll((n) => n.props.accessibilityLabel === `Excluir exercício: ${base.nome}` && typeof n.props.testID === 'string');
    expect(excluir[0]?.props.testID).toBe('botao-perigo');
  });
});

describe('CartaoExercicio: nome de exibição e instruções', () => {
  it('só com o nome começa fechado, sem marcador; sem nome abre no campo', () => {
    const a = montar(base);
    expect(aberto(a)).toBe(false);
    expect(botaoDosExtras(a).props.accessibilityLabel).toBe(EXTRAS);
    expect(temCampo(a, 'Nome de exibição')).toBe(false);
    expect(temCampo(a, 'Observação para o aluno')).toBe(false);
    const semNome = montar({ ...base, nome: '' });
    expect(aberto(semNome)).toBe(true);
    expect(temCampo(semNome, 'Nome de exibição')).toBe(true);
  });

  // 27/11: seção recolhível de verdade; fechada, o resumo em texto secundário embaixo do título diz o que há dentro.
  it('fechado, o resumo diz o que já tem dentro', () => {
    const a = montar({ ...base, observacao: 'Desça devagar.', cadencia: '3-1-1-0' });
    expect(botaoDosExtras(a).props.accessibilityLabel).toBe(EXTRAS);
    const textos = a.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
    expect(textos).toContain(`${base.nome} · sem vídeo · cadência 3-1-1-0 · com observação`);
  });

  it('fechado e sem nada, o resumo diz o que falta ("sem vídeo · sem cadência")', () => {
    const textos = montar(base).root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
    expect(textos).toContain(`${base.nome} · sem vídeo · sem cadência`);
  });

  it('com observação, vídeo, cadência ou isometria também começa fechado (18/11)', () => {
    for (const extra of [{ observacao: 'Desça devagar.' }, { videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk' }, { cadencia: '3-1-1-0' }, { isometriaSegundos: 10 }]) {
      const a = montar({ ...base, ...extra });
      expect(aberto(a)).toBe(false);
      expect(temCampo(a, 'Observação para o aluno')).toBe(false);
    }
  });

  it('o toque alterna, e um erro dentro mantém aberto', () => {
    const a = montar(base);
    Renderer.act(() => botaoDosExtras(a).props.onPress());
    expect(aberto(a)).toBe(true);
    Renderer.act(() => botaoDosExtras(a).props.onPress());
    expect(aberto(a)).toBe(false);
    const comErro = montar({ ...base, cadencia: '9-9' });
    expect(aberto(comErro)).toBe(true);
    Renderer.act(() => botaoDosExtras(comErro).props.onPress());
    expect(aberto(comErro)).toBe(true);
  });

  it('nome vazio: o campo já vem em vermelho com a frase do selo, sem esperar o Validar (R1128-C16)', () => {
    const a = montar({ ...base, nome: '' });
    expect(a.root.findAll((n) => n.props.accessibilityLabel === 'campo Nome de exibição')[0].props.accessibilityHint).toBe('Exercício sem nome.');
    expect(a.root.findAll((n) => n.props.children === 'Exercício sem nome').length).toBeGreaterThan(0);
    expect(montar(base).root.findAll((n) => n.props.accessibilityLabel === 'campo Nome de exibição')).toHaveLength(0);
  });

  it('não tem campo de modalidade, carga do exercício nem progressão de carga', () => {
    const t = textos(montar(base));
    expect(t).not.toMatch(/Modalidade/);
    expect(t).not.toMatch(/Carga do exercício/);
    expect(t).not.toMatch(/Progressão de carga/);
  });
});

describe('CartaoExercicio: cardio sem os campos da musculação (R1128-C13)', () => {
  const alternativas = { aoAdicionarAlternativa: () => undefined, aoTrocarEmTodas: () => undefined };
  const cardio = exercicio('c', { nome: '', modalidade: 'CARDIO', unidade: 'nenhuma' });

  it('cardio: nome, vídeo e observação; sem cadência, isometria nem alternativas de troca', () => {
    const a = montar(cardio, alternativas);
    expect(aberto(a)).toBe(true);
    for (const campo of ['Nome de exibição', 'Vídeo (link do YouTube, opcional)', 'Observação para o aluno']) expect(temCampo(a, campo)).toBe(true);
    expect(temCampo(a, 'Cadência')).toBe(false);
    expect(temCampo(a, 'Isometria')).toBe(false);
    expect(textos(a)).not.toMatch(/Sobre cadência e isometria/);
    expect(a.root.findAll((n) => n.props.accessibilityLabel === 'secao Alternativas de troca')).toHaveLength(0);
  });

  it('cadência inválida que ficou gravada no cardio não abre a seção nem aparece no resumo', () => {
    const a = montar({ ...cardio, nome: 'Bike', cadencia: '9-9', isometriaSegundos: 500 });
    expect(aberto(a)).toBe(false);
    const soltos = a.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
    expect(soltos).toContain('Bike · sem vídeo');
  });

  it('a musculação continua com cadência, isometria e alternativas', () => {
    const a = montar({ ...base, nome: '' }, alternativas);
    expect(temCampo(a, 'Cadência')).toBe(true);
    expect(temCampo(a, 'Isometria')).toBe(true);
    expect(a.root.findAll((n) => n.props.accessibilityLabel === 'secao Alternativas de troca').length).toBeGreaterThan(0);
  });
});

describe('CartaoExercicio: "Mover para outra sessão…" no ⋯ (R1128-C11)', () => {
  const destinos = [
    { rotulo: 'Seg · Costas', detalhe: 'Sessão atual', atual: true },
    { rotulo: 'Qua · Peito', detalhe: '2 exercícios', atual: false },
  ];
  const tocar = (a: Arvore, rotulo: string | RegExp) => {
    const alvo = a.root.findAll((n) => typeof n.props.onPress === 'function' && (typeof rotulo === 'string' ? n.props.accessibilityLabel === rotulo : rotulo.test(String(n.props.accessibilityLabel ?? ''))))[0];
    Renderer.act(() => alvo.props.onPress());
  };

  it('abre a lista das sessões, a atual desabilitada, e move para a escolhida', () => {
    const escolhidas: number[] = [];
    const a = montar(base, { destinos, aoMoverParaSessao: (i) => escolhidas.push(i) });
    tocar(a, `Mais ações de ${base.nome}`);
    tocar(a, /^Mover para outra sessão…/);
    expect(a.root.findAll((n) => n.props.accessibilityLabel === `folha Mover ${base.nome} para…`)).not.toHaveLength(0);
    const atual = a.root.findAll((n) => n.props.accessibilityLabel === 'Seg · Costas, Sessão atual' && typeof n.props.onPress === 'function')[0];
    expect(atual.props.disabled).toBe(true);
    tocar(a, 'Qua · Peito, 2 exercícios');
    expect(escolhidas).toEqual([1]);
    expect(a.root.findAll((n) => n.props.accessibilityLabel === `folha Mover ${base.nome} para…`)).toHaveLength(0);
  });

  it('sem destinos (uma sessão só) a ação não existe e, sozinho, o exercício nem tem ⋯', () => {
    const a = montar(base, { destinos: [], aoMoverParaSessao: () => undefined });
    expect(a.root.findAll((n) => n.props.accessibilityLabel === `Mais ações de ${base.nome}`)).toHaveLength(0);
  });
});

describe('CartaoExercicio: modo Simples', () => {
  const rotulos = (a: Arvore) => a.root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel as string);
  const textosSoltos = (a: Arvore) => a.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
  const tocar = (a: Arvore, rotulo: string | RegExp) => {
    const alvo = a.root.findAll((n) => typeof n.props.onPress === 'function' && (typeof rotulo === 'string' ? n.props.accessibilityLabel === rotulo : rotulo.test(String(n.props.accessibilityLabel ?? ''))))[0];
    Renderer.act(() => alvo.props.onPress());
  };
  const simples = exercicio('ex', { nome: 'Supino de teste', modalidade: 'LIVRE', series: [serie('s1', { descansoSegundos: 90 }), serie('s2', { descansoSegundos: 90 })] });
  const comAquecimento = { ...simples, series: [serie('a1', { tipo: 'WARM_UP', descansoSegundos: 60 }), ...simples.series] };

  it('sem a prop, o cartão de hoje: tabela editável, receitas e sem selo "Avançado"', () => {
    const a = montar(comAquecimento, { total: 2 });
    expect(rotulos(a)).toContain('tabela editavel');
    expect(rotulos(a)).toContain('Usar receita de séries');
    expect(textosSoltos(a)).not.toContain('Avançado');
  });

  it('exercício simples: a linha no lugar da tabela, sem as receitas, e "Carga (opcional)" no ⋯', () => {
    const a = montar(simples, { simples: true, total: 2 });
    expect(rotulos(a)).toContain('linha simples');
    expect(rotulos(a)).not.toContain('tabela editavel');
    expect(rotulos(a)).not.toContain('Usar receita de séries');
    expect(rotulos(a)).not.toContain('Salvar como receita de séries');
    expect(textosSoltos(a)).not.toContain('Avançado');
    tocar(a, `Mais ações de ${simples.nome}`);
    tocar(a, /^Carga \(opcional\)/);
    expect(rotulos(a)).toContain('folha Carga (opcional)');
    tocar(a, `Mais ações de ${simples.nome}`);
    tocar(a, /^RIR \(opcional\)/);
    expect(rotulos(a)).toContain('folha RIR (opcional)');
  });

  it('"RIR (opcional)" também no exercício sem carga (é esforço); nunca no cardio', () => {
    const semCarga = montar({ ...simples, unidade: 'nenhuma' }, { simples: true, total: 2 });
    tocar(semCarga, `Mais ações de ${simples.nome}`);
    expect(rotulos(semCarga).some((r) => r.startsWith('Carga (opcional)'))).toBe(false);
    expect(rotulos(semCarga).some((r) => r.startsWith('RIR (opcional)'))).toBe(true);
    const bike = exercicio('b', { nome: 'Bike', modalidade: 'CARDIO', series: [serie('b1', { tipo: null, cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null } })] });
    const cardio = montar(bike, { simples: true, total: 2 });
    tocar(cardio, 'Mais ações de Bike');
    expect(rotulos(cardio).some((r) => r.startsWith('RIR (opcional)'))).toBe(false);
  });

  it('exercício avançado: selo, os motivos, "Editar no Avançado" e a tabela só para ver', () => {
    let mudou = 0;
    const a = montar(comAquecimento, { simples: true, total: 2, aoMudarParaAvancado: () => { mudou += 1; } });
    expect(textosSoltos(a)).toContain('Avançado');
    expect(textosSoltos(a)).toContain('Este exercício usa: 1 série de aquecimento. No modo Simples ele fica só para ver.');
    expect(rotulos(a)).toContain('tabela somente leitura');
    expect(rotulos(a)).not.toContain('linha simples');
    tocar(a, `Editar no Avançado: ${simples.nome}`);
    expect(mudou).toBe(1);
    // A carga opcional é só do exercício simples.
    tocar(a, `Mais ações de ${simples.nome}`);
    expect(rotulos(a).some((r) => r.startsWith('Carga (opcional)'))).toBe(false);
    expect(rotulos(a).some((r) => r.startsWith('RIR (opcional)'))).toBe(false);
  });

  it('cardio avançado (com distância): sem tabela nem linha, só os motivos e o botão', () => {
    const cardio = exercicio('c', { nome: 'Esteira', modalidade: 'CARDIO', series: [serie('c1', { tipo: null, cardio: { duracaoMin: 20, distanciaKm: 3, ritmo: null, zona: null, intervalos: null } })] });
    const a = montar(cardio, { simples: true, aoMudarParaAvancado: () => undefined });
    expect(textosSoltos(a).some((t) => t.startsWith('Este exercício usa: Cardio com distância, ritmo ou intervalos.'))).toBe(true);
    expect(rotulos(a)).not.toContain('linha simples');
    expect(rotulos(a)).toContain('Editar no Avançado: Esteira');
  });
});

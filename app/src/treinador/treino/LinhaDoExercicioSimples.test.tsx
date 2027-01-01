/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano, Grupo } from '../../api/tipos';
import { exercicio, grupo, rir, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { FolhaObservacaoDoExercicio, LIMITE_DA_OBSERVACAO, observacaoDoTexto } from './FolhaObservacaoDoExercicio';
import { focarCampoDaLinha, LinhaDoExercicioSimples, tituloNaWeb, type PropsDaLinhaSimples } from './LinhaDoExercicioSimples';

/** Linha da lista única: nome e subtítulo, escolha pelo nome, contorno, selos de cardio e de grupo, carga e RIR em texto. */
jest.mock('./PerfilDeResistencia', () => ({ PerfilDoExercicio: () => null, ForaDaBiblioteca: ({ children }: { children?: unknown }) => children }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 1 }, fatorTexto: 1, preferencias: { corDasSeries: 'TIPO' } }),
}));
jest.mock('./CamposBasicos', () => ({
  ErroDoCampo: ({ mensagem }: { mensagem?: string | null }) => (mensagem ? require('react').createElement(require('react-native').Text, null, `erro ${mensagem}`) : null),
  AvisoDoCampo: ({ mensagem }: { mensagem?: string | null }) => (mensagem ? require('react').createElement(require('react-native').Text, null, `aviso ${mensagem}`) : null),
}));
jest.mock('../plano/TelaDoEditor', () => ({ mostrarAbaixoDaBarra: jest.fn() }));
jest.mock('./CartaoExercicio', () => ({ idDoExercicio: (uid: string) => `exercicio-${uid}` }));
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({ LARGURA_DA_ALCA: 24 }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, `selo ${texto}`),
}));
jest.mock('../../ui/EscolhaSuspensa', () => ({
  EscolhaSuspensa: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `escolha ${p.rotulo}` }),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: (p: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Text, { testID: `botao ${p.rotulo}`, onPress: p.aoTocar }, p.rotulo),
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: (p: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').View, { testID: 'icone', rotulo: p.rotulo, aoTocar: p.aoTocar }),
}));
jest.mock('../../ui/DicaDeTexto', () => ({
  DicaDeTexto: ({ rotulo }: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `dica ${rotulo}` }),
}));
jest.mock('./CargaERirDaSerie', () => ({ EscolhaDoRir: () => null }));
jest.mock('../../ui/Folha', () => ({ LARGURA_FOLHA: 600, Folha: (p: { children?: unknown }) => require('react').createElement(require('react-native').View, null, p.children) }));
jest.mock('../../ui/Campo', () => ({ Campo: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}`, campo: p }) }));
jest.mock('../../ui/Campos', () => ({ CampoNumerico: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const supino = exercicio('ex', { nome: 'Supino reto', observacao: 'Desça devagar', series: [serie('s1', { repsMin: 8, repsMax: 10, descansoSegundos: 90 })] });

function montar(e: ExercicioPlano, extra: Partial<PropsDaLinhaSimples> = {}, grupos: Grupo[] = []) {
  const p = { aoSelecionar: jest.fn(), aoMudar: jest.fn(), aoAbrirMenu: jest.fn(), aoAbrirObservacao: jest.fn(), aoEditarNoAvancado: jest.fn() };
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(<LinhaDoExercicioSimples exercicio={e} posicao={0} config={CONFIGURACAO_PADRAO} grupos={grupos} selecionado={false}
      comProblema={false} empilhado={false} grupoMuscular="Peito" equipamento="Peso livre" {...p} {...extra} />);
  });
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => String(t.props.children));
  const raizDaLinha = () => raiz.root.find((n) => typeof n.type === 'string' && n.props.testID === 'linha-do-simples');
  return { raiz, textos, raizDaLinha, ...p };
}

describe('LinhaDoExercicioSimples', () => {
  it('nome, subtítulo com grupo e equipamento, a observação ao lado, campos e o id do "ir à pendência"', () => {
    const { raiz, textos, raizDaLinha } = montar(supino);
    expect(textos()).toEqual(expect.arrayContaining(['Supino reto', 'Peito · Peso livre', '“Desça devagar”']));
    expect(raiz.root.findAllByProps({ testID: 'escolha Repetições' }).length).toBeGreaterThan(0);
    expect(raizDaLinha().props.nativeID).toBe('exercicio-ex');
    expect(raizDaLinha().props['aria-label']).toBe('Exercício 1: Supino reto');
  });

  it('perfil de resistência: o resumo em linha própria e no nome do botão; sem ele, nada', () => {
    const com = montar({ ...supino, perfilDeResistencia: { divisao: [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }] } });
    expect(com.textos()).toContain('70%\u00a0em cima · 30%\u00a0embaixo');
    expect(com.textos()).not.toContain('selo Avançado');
    expect(com.raiz.root.findAll((n) => n.props.accessibilityLabel === 'Supino reto. Peito · Peso livre. 70%\u00a0em cima · 30%\u00a0embaixo').length).toBeGreaterThan(0);
    expect(montar({ ...supino, perfilDeResistencia: { recado: 'suporte de cima' } }).textos()).toContain('Recado: suporte de cima');
  });

  it('tocar no nome escolhe; escolhida, o botão diz aria-current e o contorno é o da edição', () => {
    const { raiz, aoSelecionar } = montar(supino);
    const botao = raiz.root.find((n) => n.props.accessibilityLabel === 'Supino reto. Peito · Peso livre' && typeof n.props.onPress === 'function');
    Renderer.act(() => botao.props.onPress());
    expect(aoSelecionar).toHaveBeenCalled();
    const escolhida = montar(supino, { selecionado: true });
    const b2 = escolhida.raiz.root.find((n) => String(n.props.accessibilityLabel).startsWith('Supino reto') && n.props['aria-current'] !== undefined);
    expect(b2.props['aria-current']).toBe('true');
    const borda = RN.StyleSheet.flatten(escolhida.raizDaLinha().props.style).borderColor;
    expect(borda).toBe(require('../../tema/tokens').ESCURO.acao);
  });

  it('2.2: a observação na linha abre a folha dela (e escolhe a linha); sem observação, "Adicionar observação"', () => {
    const { raiz, aoAbrirObservacao, aoSelecionar } = montar(supino);
    const obs = raiz.root.find((n) => n.props.accessibilityLabel === 'Desça devagar. Editar a observação de Supino reto' && typeof n.props.onPress === 'function');
    Renderer.act(() => obs.props.onPress());
    expect(aoAbrirObservacao).toHaveBeenCalled();
    expect(aoSelecionar).toHaveBeenCalled();
    const sem = montar({ ...supino, observacao: null });
    expect(sem.textos()).toContain('Adicionar observação');
    const adicionar = sem.raiz.root.find((n) => n.props.accessibilityLabel === 'Adicionar observação para Supino reto' && typeof n.props.onPress === 'function');
    Renderer.act(() => adicionar.props.onPress());
    expect(sem.aoAbrirObservacao).toHaveBeenCalled();
  });

  it('2.2: na linha "Avançado" a observação fica só como texto, sem "Adicionar observação"', () => {
    const aquecimento = exercicio('w', { nome: 'Agachamento', series: [serie('w1', { tipo: 'WARM_UP' }), serie('w2')] });
    const com = montar({ ...aquecimento, observacao: 'Joelho alinhado' });
    expect(com.textos()).toContain('Peito · Peso livre · “Joelho alinhado”');
    expect(com.raiz.root.findAll((n) => String(n.props.accessibilityLabel).includes('observação'))).toHaveLength(0);
    expect(montar(aquecimento).textos()).not.toContain('Adicionar observação');
  });

  it('3.2: carga fixa sem valor é "Avançado" só por isso: o selo âmbar "Falta a carga", sem o selo "Avançado" repetido', () => {
    const semValor = exercicio('f', { nome: 'Leg press', series: [serie('f1', { carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: null } })] });
    const { raiz, textos } = montar(semValor);
    expect(textos()).toContain('selo Falta a carga');
    expect(textos().some((t) => t.startsWith('selo Avançado'))).toBe(false);
    expect(raiz.root.findAllByProps({ testID: 'botao Editar no Avançado' }).length).toBeGreaterThan(0);
    // Com outro recurso do Avançado junto, o selo "Avançado" volta.
    const comAquecimento = montar({ ...semValor, series: [serie('w1', { tipo: 'WARM_UP' }), ...semValor.series] });
    expect(comAquecimento.textos().some((t) => t.startsWith('selo Avançado'))).toBe(true);
  });

  it('o ⋯ abre o menu e também escolhe a linha', () => {
    const { raiz, aoAbrirMenu, aoSelecionar } = montar(supino);
    const mais = raiz.root.find((n) => n.props.testID === 'icone' && n.props.rotulo === 'Mais ações de Supino reto');
    Renderer.act(() => mais.props.aoTocar());
    expect(aoAbrirMenu).toHaveBeenCalled();
    expect(aoSelecionar).toHaveBeenCalled();
  });

  it('com pendência o contorno fica vermelho', () => {
    const { raizDaLinha } = montar(supino, { comProblema: true });
    expect(RN.StyleSheet.flatten(raizDaLinha().props.style).borderColor).toBe(require('../../tema/tokens').ESCURO.perigo);
  });

  it('carga e RIR escolhidos pelo ⋯ aparecem em texto, com o ⓘ do RIR', () => {
    const comCarga = exercicio('c', { nome: 'Leg press', series: [serie('s1', { repsMin: 10, repsMax: 12, carga: { modo: 'CARGA_FIXA', valorKg: 60 } as never, esforco: rir(2) })] });
    const { raiz, textos } = montar(comCarga);
    expect(textos()).toEqual(expect.arrayContaining(['Carga 60 kg']));
    expect(textos().some((t) => t.startsWith('RIR 2'))).toBe(true);
    expect(raiz.root.findAllByProps({ testID: 'dica Sobre o RIR' }).length).toBeGreaterThan(0);
  });

  it('cardio: selo "Cardio" e só a Duração', () => {
    const bike = exercicio('b', { nome: 'Bike', modalidade: 'CARDIO', series: [serie('b1', { repsMin: null, repsMax: null, cardio: { tipo: 'CONTINUO', duracaoMin: 15 } as never })] });
    const { raiz, textos } = montar(bike);
    expect(textos()).toContain('selo Cardio');
    expect(raiz.root.findAllByProps({ testID: 'escolha Duração' }).length).toBeGreaterThan(0);
    expect(raiz.root.findAllByProps({ testID: 'escolha Séries' })).toHaveLength(0);
  });

  it('exercício solto que não cabe na linha (aquecimento): selo "Avançado" e "Editar no Avançado", sem campos', () => {
    const aquecimento = exercicio('w', { nome: 'Agachamento', series: [serie('w1', { tipo: 'WARM_UP', descansoSegundos: 60 }), serie('w2', { descansoSegundos: 90 })] });
    const { raiz, textos, aoEditarNoAvancado } = montar(aquecimento);
    expect(textos().some((t) => t.startsWith('selo Avançado'))).toBe(true);
    expect(raiz.root.findAllByProps({ testID: 'escolha Séries' })).toHaveLength(0);
    Renderer.act(() => raiz.root.findByProps({ testID: 'botao Editar no Avançado' }).props.onPress());
    expect(aoEditarNoAvancado).toHaveBeenCalled();
  });

  it('ir à pendência numa linha "Avançado" (sem Séries:/Duração:): o foco vai ao "Editar no Avançado" da linha', () => {
    const botao = { focus: jest.fn() };
    const linha = { querySelector: (seletor: string) => (seletor === '[aria-label^="Editar no Avançado"]' ? botao : null) };
    const g = globalThis as unknown as { document?: unknown; requestAnimationFrame: (cb: () => void) => number };
    const docAntes = g.document;
    const rafAntes = g.requestAnimationFrame;
    jest.replaceProperty(RN.Platform, 'OS', 'web');
    g.document = { getElementById: (id: string) => (id === 'exercicio-m' ? linha : null) };
    g.requestAnimationFrame = (cb) => { cb(); return 0; };
    try {
      focarCampoDaLinha('m', 'descanso');
      expect(botao.focus).toHaveBeenCalledWith({ preventScroll: true });
    } finally {
      g.document = docAntes;
      g.requestAnimationFrame = rafAntes;
      jest.restoreAllMocks();
    }
  });

  describe('a partir de 1600 px (larguraDoNome)', () => {
    type Props = { rotuloAcessivel: string; placeholder: string; valor: string; maxLength: number; aoMudar: (t: string) => void; onBlur: () => void; onFocus: () => void; onKeyPress: (ev: object) => void };
    const campoDe = (raiz: Raiz) => raiz.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'campo Observação para o aluno').map((n) => n.props.campo as Props);
    /** Ordem no desenho: o índice de cada marca na árvore, de cima para baixo. */
    const ordem = (raiz: Raiz, marcas: ((n: import('react-test-renderer').ReactTestInstance) => boolean)[]) => {
      const nos = raiz.root.findAll((n) => typeof n.type === 'string');
      return marcas.map((m) => nos.findIndex(m));
    };
    const porTestID = (id: string) => (n: import('react-test-renderer').ReactTestInstance) => n.props.testID === id;

    it('a observação vira campo de texto na linha (sem o botão da folha); abaixo de 1600, o botão que abre a folha', () => {
      const { raiz, textos } = montar(supino, { larguraDoNome: 300 });
      const [campo] = campoDe(raiz);
      expect(campo.rotuloAcessivel).toBe('Observação para o aluno: Supino reto');
      expect(campo.placeholder).toBe('Observação para o aluno');
      expect(campo.valor).toBe('Desça devagar');
      expect(campo.maxLength).toBe(LIMITE_DA_OBSERVACAO);
      expect(raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /observação de|Adicionar observação/.test(n.props.accessibilityLabel))).toHaveLength(0);
      expect(textos()).not.toContain('“Desça devagar”');
      const abaixo = montar(supino, { larguraDoNome: null });
      expect(campoDe(abaixo.raiz)).toHaveLength(0);
      expect(abaixo.raiz.root.findAll((n) => n.props.accessibilityLabel === 'Desça devagar. Editar a observação de Supino reto')).not.toHaveLength(0);
      // Empilhado (390) nunca leva o campo.
      expect(campoDe(montar(supino, { larguraDoNome: 300, empilhado: true }).raiz)).toHaveLength(0);
    });

    it('digitar grava o mesmo campo (`observacao`) que a folha, com o mesmo resultado para vazio, espaços e acima do limite', () => {
      const base = { ...supino, observacao: 'Antes' };
      const daFolha = (texto: string) => {
        const aoMudar = jest.fn();
        let folha!: Raiz;
        Renderer.act(() => { folha = Renderer.create(<FolhaObservacaoDoExercicio exercicio={base} aoMudar={aoMudar} aoFechar={jest.fn()} />); });
        const campo = folha.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'campo Observação para o aluno')[0].props.campo as Props;
        Renderer.act(() => campo.aoMudar(texto));
        return (aoMudar.mock.calls[0][0] as ExercicioPlano).observacao;
      };
      for (const texto of ['', '   ', '  Desça devagar ', 'x'.repeat(LIMITE_DA_OBSERVACAO + 5)]) {
        const { raiz, aoMudar } = montar(base, { larguraDoNome: 300 });
        Renderer.act(() => campoDe(raiz)[0].aoMudar(texto));
        expect(aoMudar).not.toHaveBeenCalled();
        Renderer.act(() => campoDe(raiz)[0].onBlur());
        expect(aoMudar).toHaveBeenCalledTimes(1);
        const gravado = aoMudar.mock.calls[0][0] as ExercicioPlano;
        expect({ ...gravado, observacao: base.observacao }).toEqual(base);
        expect(gravado.observacao).toBe(daFolha(texto));
        expect(gravado.observacao).toBe(observacaoDoTexto(texto));
      }
    });

    it('um passo por edição: sair sem mudar não grava; Escape volta ao gravado e não grava; focar escolhe a linha', () => {
      const { raiz, aoMudar, aoSelecionar } = montar(supino, { larguraDoNome: 300 });
      Renderer.act(() => campoDe(raiz)[0].onFocus());
      expect(aoSelecionar).toHaveBeenCalled();
      Renderer.act(() => campoDe(raiz)[0].onBlur());
      Renderer.act(() => campoDe(raiz)[0].aoMudar('Desça devagar'));
      Renderer.act(() => campoDe(raiz)[0].onBlur());
      expect(aoMudar).not.toHaveBeenCalled();
      Renderer.act(() => campoDe(raiz)[0].aoMudar('Outra'));
      expect(campoDe(raiz)[0].valor).toBe('Outra');
      Renderer.act(() => campoDe(raiz)[0].onKeyPress({ nativeEvent: { key: 'Escape' } }));
      expect(campoDe(raiz)[0].valor).toBe('Desça devagar');
      Renderer.act(() => campoDe(raiz)[0].onBlur());
      expect(aoMudar).not.toHaveBeenCalled();
    });

    it('cardio: o campo da observação vem depois da Duração, antes do ⋯', () => {
      const bike = exercicio('b', { nome: 'Bike', modalidade: 'CARDIO', series: [serie('b1', { repsMin: null, repsMax: null, cardio: { tipo: 'CONTINUO', duracaoMin: 15 } as never })] });
      const { raiz } = montar(bike, { larguraDoNome: 300 });
      const [duracao, observacao, mais] = ordem(raiz, [porTestID('escolha Duração'), porTestID('campo Observação para o aluno'), porTestID('icone')]);
      expect(duracao).toBeGreaterThanOrEqual(0);
      expect(observacao).toBeGreaterThan(duracao);
      expect(mais).toBeGreaterThan(observacao);
    });

    it('linha "Avançado" e linha de grupo: o resumo e o "Editar no Avançado" no lugar dos campos, sem campo de observação', () => {
      const aquecimento = exercicio('w', { nome: 'Agachamento', observacao: 'Joelho alinhado', series: [serie('w1', { tipo: 'WARM_UP' }), serie('w2')] });
      const avancado = montar(aquecimento, { larguraDoNome: 300 });
      expect(campoDe(avancado.raiz)).toHaveLength(0);
      expect(avancado.raiz.root.findAllByProps({ testID: 'botao Editar no Avançado' }).length).toBeGreaterThan(0);
      expect(avancado.textos()).toContain('Peito · Peso livre · “Joelho alinhado”');
      const membro = exercicio('m', { nome: 'Rosca', grupoUid: 'g1', series: [serie('r1', { repsMin: 10, repsMax: 10 })] });
      const doGrupo = montar(membro, { alca: null, larguraDoNome: 300 }, [grupo('g1', 'SUPERSET')]);
      expect(campoDe(doGrupo.raiz)).toHaveLength(0);
      expect(doGrupo.raiz.root.findAllByProps({ testID: 'botao Editar no Avançado' }).length).toBeGreaterThan(0);
    });

    it('nome de largura fixa, numa linha só, com o nome inteiro no `title` (web)', () => {
      const longo = { ...supino, nome: 'Supino reto com barra no banco inclinado a 30 graus' };
      const { raiz } = montar(longo, { larguraDoNome: 300 });
      const fixo = raiz.root.findAll((n) => typeof n.type === 'string' && RN.StyleSheet.flatten(n.props.style)?.width === 300);
      expect(fixo).toHaveLength(1);
      expect(RN.StyleSheet.flatten(fixo[0].props.style).flexShrink).toBe(0);
      // O ref do botão do nome (o que o ponteiro alcança) põe o `title` no elemento da web.
      const botao = raiz.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityHint === 'Escolhe o exercício e mostra a prévia.' && typeof n.props.ref === 'function');
      const setAttribute = jest.fn();
      botao.props.ref({ setAttribute });
      expect(setAttribute).toHaveBeenCalledWith('title', 'Supino reto com barra no banco inclinado a 30 graus');
      // No nativo o nó não tem `setAttribute`: nada acontece.
      expect(() => tituloNaWeb('x')({})).not.toThrow();
    });

    it('Carga e RIR preenchidos aparecem logo depois do Descanso, antes da observação', () => {
      const comCarga = exercicio('c', { nome: 'Leg press', series: [serie('s1', { repsMin: 10, repsMax: 12, descansoSegundos: 90, carga: { modo: 'CARGA_FIXA', valorKg: 60 } as never, esforco: rir(2) })] });
      const { raiz } = montar(comCarga, { larguraDoNome: 300 });
      const texto = (t: string) => (n: import('react-test-renderer').ReactTestInstance) => String(n.props.children).startsWith(t);
      const [descanso, carga, rirTexto, observacao] = ordem(raiz, [porTestID('escolha Descanso'), texto('Carga 60 kg'), texto('RIR 2'), porTestID('campo Observação para o aluno')]);
      expect(descanso).toBeGreaterThanOrEqual(0);
      expect(carga).toBeGreaterThan(descanso);
      expect(rirTexto).toBeGreaterThan(carga);
      expect(observacao).toBeGreaterThan(rirTexto);
    });
  });

  it('linha de grupo: selo do grupo, resumo e "Editar no Avançado", sem campos e sem alça', () => {
    const g = grupo('g1', 'SUPERSET');
    const membro = exercicio('m', { nome: 'Rosca', grupoUid: 'g1', series: [serie('r1', { repsMin: 10, repsMax: 10 })] });
    const { raiz, textos, aoEditarNoAvancado } = montar(membro, { alca: null }, [g]);
    expect(textos().some((t) => t.startsWith('selo Avançado'))).toBe(true);
    expect(raiz.root.findAllByProps({ testID: 'escolha Séries' })).toHaveLength(0);
    Renderer.act(() => raiz.root.findByProps({ testID: 'botao Editar no Avançado' }).props.onPress());
    expect(aoEditarNoAvancado).toHaveBeenCalled();
  });
});

import { LARGURA_EDITOR_DE_CAMPOS } from '../tema/tokens';
import { ABAIXO_DAS_DUAS_COLUNAS, abaixoDasColunas, arranjoDoFormulario, colunaUnica, colunasDaAbaDados, colunasDoFormulario, COLUNAS_DA_FICHA, emDuasColunas, evolucaoEmDuasPilhas, larguraMaximaDasColunas, ordemNumaColuna, pilhasDaAba, PROPORCAO_DAS_COLUNAS, resumoEmTresColunas, SECOES_DOS_DADOS, tetoDaColunaUnica, pecaQueEstica, lugarDasRedes, TRES_COLUNAS_DA_FICHA, TRES_COLUNAS_SEM_O_MEIO } from './colunasDaFicha';
import type { BlocoDaFicha } from './fichaDoAluno';

// ficha: colunas independentes (24/11)
const TODOS: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp', 'planoContratado', 'anamnese', 'lesoes'];
// Larguras medidas da aba com o menu aberto: 1280 (~928), 1920 (~1632), 2560 (~2272) e 3440 (~3150).
const VAO = 24;

describe('colunasDaFicha', () => {
  it('as duas e as três colunas na ordem pedida, cada peça num lugar só; as redes logo abaixo do Contato (26/11)', () => {
    expect(COLUNAS_DA_FICHA.esquerda).toEqual(['identificacao', 'contato', 'redes', 'planoContratado', 'contratos']);
    expect(COLUNAS_DA_FICHA.direita).toEqual(['acompanhamento', 'objetivo', 'acessoAoApp', 'anamnese']);
    expect(ABAIXO_DAS_DUAS_COLUNAS).toEqual(['lesoes']);
    // Numa coluna (compacta), a ordem do celular: as redes logo depois do Contato.
    expect(SECOES_DOS_DADOS).toEqual(['identificacao', 'contato', 'redes', 'acompanhamento', 'objetivo']);
    expect(TRES_COLUNAS_DA_FICHA).toEqual([
      ['identificacao', 'contato', 'redes', 'objetivo'], ['planoContratado', 'lesoes'], ['acompanhamento', 'acessoAoApp', 'anamnese', 'contratos'],
    ]);
    for (const todas of [[...COLUNAS_DA_FICHA.esquerda, ...COLUNAS_DA_FICHA.direita, ...ABAIXO_DAS_DUAS_COLUNAS], TRES_COLUNAS_DA_FICHA.flat()]) {
      expect(new Set(todas).size).toBe(10);
      expect(todas).toHaveLength(10);
    }
  });

  it('uma proporção para a página toda em duas colunas: 3 para 2', () => {
    expect(PROPORCAO_DAS_COLUNAS.esquerda / PROPORCAO_DAS_COLUNAS.direita).toBe(1.5);
  });

  it('duas colunas a partir da faixa normal', () => {
    expect(emDuasColunas('compacta')).toBe(false);
    expect(emDuasColunas('normal')).toBe(true);
    expect(emDuasColunas('larga')).toBe(true);
    expect(emDuasColunas('ultralarga')).toBe(true);
  });

  it('compacta: nenhuma coluna (a ordem do celular), mesmo com a aba larga', () => {
    expect(colunasDaAbaDados('compacta', 3000, VAO, TODOS)).toBeNull();
  });

  it('duas colunas (1280, 1920): seções e depois os blocos de cada uma, 3:2, e o Histórico de lesões abaixo das duas', () => {
    for (const largura of [928, 1632, 3 * 640 + 2 * VAO - 1]) {
      const colunas = colunasDaAbaDados('larga', largura, VAO, TODOS);
      expect(colunas).toEqual([
        { secoes: ['identificacao', 'contato', 'redes'], blocos: ['planoContratado'], proporcao: 3 },
        { secoes: ['acompanhamento', 'objetivo'], blocos: ['acessoAoApp', 'anamnese'], proporcao: 2 },
      ]);
      expect(abaixoDasColunas(colunas, TODOS)).toEqual(['lesoes']);
    }
  });

  it('abaixo das colunas: só em duas e só com as lesões na aba; em três elas seguem na do meio, numa coluna na ordem do celular', () => {
    expect(abaixoDasColunas(colunasDaAbaDados('normal', 928, VAO, ['dadosDoAluno', 'acessoAoApp']), ['dadosDoAluno', 'acessoAoApp'])).toEqual([]);
    const tres = colunasDaAbaDados('larga', 2272, VAO, TODOS);
    expect(abaixoDasColunas(tres, TODOS)).toEqual([]);
    expect(tres?.[1].blocos).toEqual(['planoContratado', 'lesoes']);
    expect(abaixoDasColunas(null, TODOS)).toEqual([]);
  });

  it('três colunas pela largura medida (2560 e 3440 com o menu aberto), não pela faixa', () => {
    const tres = [
      { secoes: ['identificacao', 'contato', 'redes', 'objetivo'], blocos: [], proporcao: 1 },
      { secoes: [], blocos: ['planoContratado', 'lesoes'], proporcao: 1.2 },
      { secoes: ['acompanhamento'], blocos: ['acessoAoApp', 'anamnese'], proporcao: 1 },
    ];
    // 2560 com o menu aberto é a faixa `larga` (~2368 px de área): a largura decide.
    expect(colunasDaAbaDados('larga', 2272, VAO, TODOS)).toEqual(tres);
    expect(colunasDaAbaDados('ultralarga', 3150, VAO, TODOS)).toEqual(tres);
    expect(colunasDaAbaDados('larga', 3 * 640 + 2 * VAO, VAO, TODOS)).toHaveLength(3);
  });

  it('só os blocos que a aba mostra, na ordem da coluna (não a de `blocos`)', () => {
    expect(colunasDaAbaDados('larga', 1632, VAO, ['lesoes', 'dadosDoAluno', 'planoContratado'])?.[0].blocos).toEqual(['planoContratado']);
    // Sem o financeiro: a coluna do meio fica só com as lesões, e as três continuam.
    expect(colunasDaAbaDados('larga', 2272, VAO, ['dadosDoAluno', 'acessoAoApp', 'lesoes'])?.map((c) => c.blocos)).toEqual([[], ['lesoes'], ['acessoAoApp']]);
  });

  // Regra mudada em 08/12 ("sem faixa vazia"): antes a do meio vazia voltava às duas, que na ultralarga paravam em 1400 px.
  it('a coluna do meio vazia (sem financeiro nem lesões): três colunas iguais, a direita das duas dividida; abaixo de três, 3:2', () => {
    expect(TRES_COLUNAS_SEM_O_MEIO).toEqual([['identificacao', 'contato', 'redes'], ['acompanhamento', 'objetivo'], ['acessoAoApp', 'anamnese', 'contratos']]);
    const SEM_O_MEIO: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp'];
    const tres = [
      { secoes: ['identificacao', 'contato', 'redes'], blocos: [], proporcao: 1 },
      { secoes: ['acompanhamento', 'objetivo'], blocos: [], proporcao: 1 },
      { secoes: [], blocos: ['acessoAoApp'], proporcao: 1 },
    ];
    expect(colunasDaAbaDados('larga', 2272, VAO, SEM_O_MEIO)).toEqual(tres);
    expect(colunasDaAbaDados('ultralarga', 3150, VAO, SEM_O_MEIO)).toEqual(tres);
    // 1280 e 1920 (D6): continuam as duas de 3:2.
    for (const largura of [928, 1632]) {
      expect(colunasDaAbaDados('larga', largura, VAO, SEM_O_MEIO)).toEqual([
        { secoes: ['identificacao', 'contato', 'redes'], blocos: [], proporcao: 3 },
        { secoes: ['acompanhamento', 'objetivo'], blocos: ['acessoAoApp'], proporcao: 2 },
      ]);
    }
    // Na edição o formulário ocupa a aba em linhas, como no perfil completo.
    expect(arranjoDoFormulario(colunasDaAbaDados('ultralarga', 3150, VAO, SEM_O_MEIO), 3150, VAO)).toBe('umaLinha');
  });

  it('sem os Dados na aba, as colunas ficam só com os blocos; a primeira das três, vazia, volta às duas (lesões embaixo)', () => {
    const blocos: BlocoDaFicha[] = ['acessoAoApp', 'planoContratado', 'lesoes'];
    const colunas = colunasDaAbaDados('larga', 2272, VAO, blocos);
    expect(colunas).toEqual([
      { secoes: [], blocos: ['planoContratado'], proporcao: 3 },
      { secoes: [], blocos: ['acessoAoApp'], proporcao: 2 },
    ]);
    expect(abaixoDasColunas(colunas, blocos)).toEqual(['lesoes']);
  });

  it('os contratos vêm logo depois do plano contratado (ou sozinhos, se o plano não aparece) em duas e uma coluna (27/11); em três, no fim da terceira (09/12)', () => {
    const com: BlocoDaFicha[] = ['dadosDoAluno', 'planoContratado', 'contratos', 'lesoes'];
    expect(colunasDaAbaDados('normal', 928, VAO, com)?.[0].blocos).toEqual(['planoContratado', 'contratos']);
    expect(colunasDaAbaDados('normal', 928, VAO, ['dadosDoAluno', 'contratos'])?.[0].blocos).toEqual(['contratos']);
    expect(colunasDaAbaDados('ultralarga', 2272, VAO, com)?.[1].blocos).toEqual(['planoContratado', 'lesoes']);
    expect(colunasDaAbaDados('ultralarga', 2272, VAO, com)?.[2].blocos).toEqual(['contratos']);
    // Sem o plano e sem as lesões o meio fica vazio: as três sem o meio, e os contratos não somem.
    expect(colunasDaAbaDados('ultralarga', 2272, VAO, ['dadosDoAluno', 'acessoAoApp', 'contratos'])?.[2].blocos).toEqual(['acessoAoApp', 'contratos']);
    expect(ordemNumaColuna([...TODOS, 'contratos'])).toEqual(['lesoesAtivas', 'planoContratado', 'contratos', 'acessoAoApp', 'anamnese', 'lesoesRecuperadas']);
    expect(ordemNumaColuna(['contratos'])).toEqual(['contratos']);
  });

  it('numa coluna: lesões ativas no topo, plano, acesso, anamnese e as recuperadas no fim', () => {
    expect(ordemNumaColuna(TODOS)).toEqual(['lesoesAtivas', 'planoContratado', 'acessoAoApp', 'anamnese', 'lesoesRecuperadas']);
    expect(ordemNumaColuna(['dadosDoAluno', 'acessoAoApp'])).toEqual(['acessoAoApp']);
    expect(ordemNumaColuna(['acessoAoApp', 'lesoes'])).toEqual(['lesoesAtivas', 'acessoAoApp', 'lesoesRecuperadas']);
  });

  it('teto: sem teto em duas colunas (normal e larga), o do editor de campos se a ultralarga volta às duas, a soma de três no arranjo de três', () => {
    expect(larguraMaximaDasColunas(null, VAO, 'compacta')).toBeUndefined();
    // D1 (25/11): em 1280 e 1920 as duas colunas ocupam a largura do conteúdo (só a `Tela` limita).
    expect(larguraMaximaDasColunas(colunasDaAbaDados('normal', 928, VAO, TODOS), VAO, 'normal')).toBeUndefined();
    expect(larguraMaximaDasColunas(colunasDaAbaDados('larga', 1632, VAO, TODOS), VAO, 'larga')).toBeUndefined();
    // 2560 com o menu aberto (larga) em duas colunas (sem os Dados): na largura toda.
    expect(larguraMaximaDasColunas(colunasDaAbaDados('larga', 2272, VAO, ['acessoAoApp', 'planoContratado', 'lesoes']), VAO, 'larga')).toBeUndefined();
    // Sem o meio, na ultralarga, as três (antes as duas paravam em 1400); sem os Dados e com uma das três vazia, as duas no teto.
    expect(larguraMaximaDasColunas(colunasDaAbaDados('ultralarga', 3150, VAO, ['dadosDoAluno', 'acessoAoApp']), VAO, 'ultralarga')).toBe(3 * LARGURA_EDITOR_DE_CAMPOS + 2 * VAO);
    expect(larguraMaximaDasColunas(colunasDaAbaDados('ultralarga', 3150, VAO, ['acessoAoApp', 'planoContratado', 'lesoes']), VAO, 'ultralarga')).toBe(LARGURA_EDITOR_DE_CAMPOS);
    expect(larguraMaximaDasColunas(colunasDaAbaDados('ultralarga', 3150, VAO, TODOS), VAO, 'ultralarga')).toBe(3 * LARGURA_EDITOR_DE_CAMPOS + 2 * VAO);
  });

  it('coluna única: só com a esquerda vazia em duas colunas (na leitura as seções 1 e 2 a seguram)', () => {
    const SEM_PLANO: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp', 'anamnese', 'lesoes'];
    const SEM_SENSIVEL: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp', 'planoContratado'];
    const SEM_OS_DOIS: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp'];
    for (const largura of [928, 1632]) {
      // Leitura: sem plano contratado, sem sensível ou sem os dois, a esquerda continua com Identificação e Contato.
      for (const blocos of [TODOS, SEM_PLANO, SEM_SENSIVEL, SEM_OS_DOIS]) expect(colunaUnica(colunasDaAbaDados('normal', largura, VAO, blocos), false)).toBe(false);
      // Edição: as seções saem; sem o Plano contratado a esquerda fica vazia.
      expect(colunaUnica(colunasDaAbaDados('normal', largura, VAO, SEM_PLANO), true)).toBe(true);
      expect(colunaUnica(colunasDaAbaDados('normal', largura, VAO, SEM_OS_DOIS), true)).toBe(true);
      expect(colunaUnica(colunasDaAbaDados('normal', largura, VAO, SEM_SENSIVEL), true)).toBe(false);
      expect(colunaUnica(colunasDaAbaDados('normal', largura, VAO, TODOS), true)).toBe(false);
    }
    // Sem os Dados na aba nem o plano, também na leitura.
    expect(colunaUnica(colunasDaAbaDados('larga', 1632, VAO, ['acessoAoApp', 'lesoes']), false)).toBe(true);
    // Com a do meio vazia (sem financeiro nem lesões) as três de `TRES_COLUNAS_SEM_O_MEIO` (08/12): sem coluna única.
    expect(colunaUnica(colunasDaAbaDados('larga', 2272, VAO, ['dadosDoAluno', 'acessoAoApp']), true)).toBe(false);
    // Três colunas e compacta não mudam.
    expect(colunaUnica(colunasDaAbaDados('larga', 2272, VAO, TODOS), true)).toBe(false);
    expect(colunaUnica(null, true)).toBe(false);
  });

  it('teto da coluna única: a largura da esquerda (3/5) no arranjo de duas com a mesma aba, sem o teto de 1400', () => {
    expect(tetoDaColunaUnica(928, VAO)).toBeCloseTo(542.4);
    expect(tetoDaColunaUnica(1632, VAO)).toBeCloseTo(964.8);
    expect(tetoDaColunaUnica(LARGURA_EDITOR_DE_CAMPOS, VAO)).toBeCloseTo((LARGURA_EDITOR_DE_CAMPOS - VAO) * 0.6);
  });

  it('Resumo em três colunas pela largura medida: 2560 abre, 1920 não', () => {
    expect(resumoEmTresColunas(0, 24)).toBe(false);
    expect(resumoEmTresColunas(1632, 24)).toBe(false);
    expect(resumoEmTresColunas(3 * 640 + 48 - 1, 24)).toBe(false);
    expect(resumoEmTresColunas(3 * 640 + 48, 24)).toBe(true);
    expect(resumoEmTresColunas(2272, 24)).toBe(true);
  });

  it('pilhas do Acompanhamento e da Evolução só com 1000 px em cada, na ordem de cada pilha', () => {
    const acompanhamento: BlocoDaFicha[] = ['frequencia', 'agua', 'treinosConcluidos', 'recordesDaSemana', 'trocasDeExercicio', 'evolucaoDasRespostas'];
    expect(pilhasDaAba('acompanhamento', acompanhamento, 1632, 24)).toBeNull();
    expect(pilhasDaAba('acompanhamento', acompanhamento, 2023, 24)).toBeNull();
    expect(pilhasDaAba('acompanhamento', acompanhamento, 2024, 24)).toEqual({
      esquerda: ['frequencia', 'treinosConcluidos', 'recordesDaSemana', 'trocasDeExercicio'], direita: ['agua', 'evolucaoDasRespostas'],
    });
    // A Evolução não tem pilhas fixas: equilibra pela altura medida (`evolucaoEmDuasPilhas`).
    expect(pilhasDaAba('evolucao', ['peso', 'avaliacaoFisica', 'progresso', 'fotos'], 2272, 24)).toBeNull();
  });

  it('Evolução em duas pilhas com a mesma régua (1000 px em cada) e pelo menos dois blocos', () => {
    const todos: BlocoDaFicha[] = ['peso', 'avaliacaoFisica', 'progresso', 'fotos'];
    expect(evolucaoEmDuasPilhas(todos, 1632, 24)).toBe(false);
    expect(evolucaoEmDuasPilhas(todos, 2023, 24)).toBe(false);
    expect(evolucaoEmDuasPilhas(todos, 2024, 24)).toBe(true);
    expect(evolucaoEmDuasPilhas(['peso', 'avaliacaoFisica'], 3000, 24)).toBe(true);
    // Sem ALUNO_SENSIVEL_LER: Evolução só com o progresso, uma coluna.
    expect(evolucaoEmDuasPilhas(['progresso'], 3000, 24)).toBe(false);
    expect(evolucaoEmDuasPilhas([], 3000, 24)).toBe(false);
  });

  it('pilhas: sem um dos lados, uma coluna; Planos e Ficha não têm pilhas', () => {
    // Sem água nem respostas (sem dado sensível): a direita ficaria vazia.
    expect(pilhasDaAba('acompanhamento', ['frequencia', 'trocasDeExercicio'], 3000, 24)).toBeNull();
    expect(pilhasDaAba('planos', ['pastas'], 3000, 24)).toBeNull();
    expect(pilhasDaAba('ficha', ['dadosDoAluno', 'acessoAoApp'], 3000, 24)).toBeNull();
  });
  it('o formulário dos Dados com o vão no x do da leitura (26/11)', () => {
    expect(colunasDoFormulario(null, 900, VAO)).toBeNull();
    // Duas colunas: as proporções da leitura, 3:2.
    expect(colunasDoFormulario(colunasDaAbaDados('normal', 928, VAO, TODOS), 928, VAO)).toEqual([{ flex: 3 }, { flex: 2 }]);
    // Três: a esquerda na largura da 1ª coluna da leitura, (largura - 2 vãos) / 3,2; a direita, o resto do teto.
    const tres = colunasDoFormulario(colunasDaAbaDados('larga', 2270, VAO, TODOS), 2270, VAO);
    expect(tres?.[0]).toEqual({ largura: expect.closeTo(694.375, 3) });
    expect(tres?.[1]).toEqual({ flex: 1 });
    expect(colunasDoFormulario(colunasDaAbaDados('ultralarga', 3150, VAO, TODOS), 3150, VAO)?.[0]).toEqual({ largura: expect.closeTo(969.375, 3) });
    // Acima de ~3781 a do meio para no teto e a 1ª fica com metade do resto; na soma dos tetos, todas no teto.
    expect(colunasDoFormulario(colunasDaAbaDados('ultralarga', 4000, VAO, TODOS), 4000, VAO)?.[0]).toEqual({ largura: expect.closeTo((4000 - 2 * VAO - LARGURA_EDITOR_DE_CAMPOS) / 2, 3) });
    expect(colunasDoFormulario(colunasDaAbaDados('ultralarga', 4248, VAO, TODOS), 4248, VAO)?.[0]).toEqual({ largura: LARGURA_EDITOR_DE_CAMPOS });
  });
  it('o formulário de edição em linhas de cartões quando a aba tem as três colunas (08/12)', () => {
    // Compacta e duas colunas (1280 e 1920): o de sempre.
    expect(arranjoDoFormulario(null, 700, VAO)).toBe('colunas');
    expect(arranjoDoFormulario(colunasDaAbaDados('normal', 928, VAO, TODOS), 928, VAO)).toBe('colunas');
    expect(arranjoDoFormulario(colunasDaAbaDados('larga', 1632, VAO, TODOS), 1632, VAO)).toBe('colunas');
    // 2560 (~2272 de aba, três colunas): três cartões em cima e dois embaixo.
    expect(arranjoDoFormulario(colunasDaAbaDados('larga', 2272, VAO, TODOS), 2272, VAO)).toBe('duasLinhas');
    // 3440 (~3150): os cinco numa linha (cada um com 480 ou mais).
    expect(arranjoDoFormulario(colunasDaAbaDados('ultralarga', 2495, VAO, TODOS), 2495, VAO)).toBe('duasLinhas');
    expect(arranjoDoFormulario(colunasDaAbaDados('ultralarga', 2496, VAO, TODOS), 2496, VAO)).toBe('umaLinha');
    expect(arranjoDoFormulario(colunasDaAbaDados('ultralarga', 3150, VAO, TODOS), 3150, VAO)).toBe('umaLinha');
  });

  it('a peça que estica até a base: o último bloco; sem bloco, a última seção que aparece; editando, só bloco (09/12)', () => {
    const todas = () => true;
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato'], blocos: ['planoContratado', 'contratos'], proporcao: 3 }, false, todas)).toBe('contratos');
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato'], blocos: ['planoContratado', 'contratos'], proporcao: 3 }, true, todas)).toBe('contratos');
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato', 'redes', 'objetivo'], blocos: [], proporcao: 1 }, false, todas)).toBe('objetivo');
    // Sem os dados sensíveis o Objetivo não aparece: estica a seção de antes.
    expect(pecaQueEstica({ secoes: ['acompanhamento', 'objetivo'], blocos: [], proporcao: 1 }, false, (s) => s !== 'objetivo')).toBe('acompanhamento');
    expect(pecaQueEstica({ secoes: ['identificacao'], blocos: [], proporcao: 1 }, true, todas)).toBeNull();
  });

  it('redes no formulário: com o Contato nas linhas e na ficha com o Objetivo; na segunda no Novo aluno; abaixo sem o Objetivo (09/12)', () => {
    expect(lugarDasRedes('colunas', true, true)).toBe('contato');
    // Ficha em duas colunas, sem dado sensível: a segunda seria só o Acompanhamento.
    expect(lugarDasRedes('colunas', true, false)).toBe('abaixo');
    // Novo aluno e faixa compacta (colunas que dividem a largura).
    expect(lugarDasRedes('colunas', false, true)).toBe('segunda');
    expect(lugarDasRedes('colunas', false, false)).toBe('segunda');
    // Aba em três colunas: linhas de cartões.
    expect(lugarDasRedes('duasLinhas', true, false)).toBe('contato');
    expect(lugarDasRedes('umaLinha', true, true)).toBe('contato');
  });
});

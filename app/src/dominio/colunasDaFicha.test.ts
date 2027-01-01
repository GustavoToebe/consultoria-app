import { LARGURA_EDITOR_DE_CAMPOS } from '../tema/tokens';
import { ABAIXO_DAS_DUAS_COLUNAS, ABAIXO_DAS_TRES_COLUNAS, abaixoDasColunas, colunaUnica, colunasDaAbaDados, colunasDoFormulario, COLUNAS_DA_FICHA, comMoveisNoLugar, emDuasColunas, evolucaoEmDuasPilhas, formularioEmLinha, larguraMaximaDasColunas, lugarQueEquilibra, ordemNumaColuna, acompanhamentoEmDuasPilhas, PROPORCAO_DAS_COLUNAS, resumoEmTresColunas, SECOES_DOS_DADOS, tetoDaColunaUnica, pecaQueEstica, TRES_COLUNAS_DA_FICHA, TRES_COLUNAS_SEM_O_MEIO } from './colunasDaFicha';
import type { BlocoDaFicha } from './fichaDoAluno';

// ficha: colunas independentes (24/11)
const TODOS: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp', 'prazoDeAcesso', 'planoContratado', 'anamnese', 'lesoes'];
// Larguras medidas da aba com o menu aberto: 1280 (~928), 1920 (~1632), 2560 (~2272) e 3440 (~3150).
const VAO = 24;

describe('colunasDaFicha', () => {
  it('as duas e as três colunas na ordem pedida, cada peça num lugar só; as redes logo abaixo do Contato (26/11); a Anamnese embaixo (15/12)', () => {
    expect(COLUNAS_DA_FICHA.esquerda).toEqual(['identificacao', 'contato', 'redes', 'planoContratado']);
    expect(COLUNAS_DA_FICHA.direita).toEqual(['acompanhamento', 'objetivo', 'acessoAoApp', 'prazoDeAcesso']);
    expect(ABAIXO_DAS_DUAS_COLUNAS).toEqual(['anamnese', 'lesoes']);
    expect(ABAIXO_DAS_TRES_COLUNAS).toEqual(['anamnese']);
    // Numa coluna (compacta), a ordem do celular: as redes logo depois do Contato.
    expect(SECOES_DOS_DADOS).toEqual(['identificacao', 'contato', 'redes', 'acompanhamento', 'objetivo']);
    expect(TRES_COLUNAS_DA_FICHA).toEqual([
      ['identificacao', 'contato', 'redes', 'objetivo'], ['planoContratado', 'lesoes'], ['acompanhamento', 'acessoAoApp', 'prazoDeAcesso'],
    ]);
    for (const todas of [[...COLUNAS_DA_FICHA.esquerda, ...COLUNAS_DA_FICHA.direita, ...ABAIXO_DAS_DUAS_COLUNAS], [...TRES_COLUNAS_DA_FICHA.flat(), ...ABAIXO_DAS_TRES_COLUNAS]]) {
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

  it('duas colunas (1280, 1920): seções e depois os blocos de cada uma, 3:2, e a Anamnese e o Histórico de lesões abaixo das duas', () => {
    for (const largura of [928, 1632, 3 * 640 + 2 * VAO - 1]) {
      const colunas = colunasDaAbaDados('larga', largura, VAO, TODOS);
      expect(colunas).toEqual([
        { secoes: ['identificacao', 'contato', 'redes'], blocos: ['planoContratado'], proporcao: 3 },
        { secoes: ['acompanhamento', 'objetivo'], blocos: ['acessoAoApp', 'prazoDeAcesso'], proporcao: 2 },
      ]);
      expect(abaixoDasColunas(colunas, TODOS)).toEqual(['anamnese', 'lesoes']);
    }
  });

  it('abaixo das colunas: só o que a aba mostra; em três as lesões seguem na do meio e só a Anamnese desce, numa coluna na ordem do celular', () => {
    expect(abaixoDasColunas(colunasDaAbaDados('normal', 928, VAO, ['dadosDoAluno', 'acessoAoApp']), ['dadosDoAluno', 'acessoAoApp'])).toEqual([]);
    const tres = colunasDaAbaDados('larga', 2272, VAO, TODOS);
    expect(abaixoDasColunas(tres, TODOS)).toEqual(['anamnese']);
    expect(tres?.[1].blocos).toEqual(['planoContratado', 'lesoes']);
    expect(abaixoDasColunas(null, TODOS)).toEqual([]);
  });

  it('três colunas pela largura medida (2560 e 3440 com o menu aberto), não pela faixa', () => {
    const tres = [
      { secoes: ['identificacao', 'contato', 'redes', 'objetivo'], blocos: [], proporcao: 1 },
      { secoes: [], blocos: ['planoContratado', 'lesoes'], proporcao: 1.2 },
      { secoes: ['acompanhamento'], blocos: ['acessoAoApp', 'prazoDeAcesso'], proporcao: 1 },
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
    expect(TRES_COLUNAS_SEM_O_MEIO).toEqual([['identificacao', 'contato'], ['acompanhamento', 'objetivo', 'redes'], ['acessoAoApp', 'prazoDeAcesso']]);
    const SEM_O_MEIO: BlocoDaFicha[] = ['dadosDoAluno', 'acessoAoApp'];
    const tres = [
      { secoes: ['identificacao', 'contato'], blocos: [], proporcao: 1 },
      { secoes: ['acompanhamento', 'objetivo', 'redes'], blocos: [], proporcao: 1 },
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
    // Na edição o formulário vai em linha, como no perfil completo.
    expect(formularioEmLinha(colunasDaAbaDados('ultralarga', 3150, VAO, SEM_O_MEIO), 3150, VAO)).toBe(true);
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

  it('numa coluna: lesões ativas no topo, plano, acesso, anamnese e as recuperadas no fim', () => {
    expect(ordemNumaColuna(TODOS)).toEqual(['lesoesAtivas', 'planoContratado', 'acessoAoApp', 'prazoDeAcesso', 'anamnese', 'lesoesRecuperadas']);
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

  it('Acompanhamento em pilhas equilibradas só com 1000 px em cada: Frequência abre a esquerda, as respostas a direita, as Trocas no fim', () => {
    const acompanhamento: BlocoDaFicha[] = ['frequencia', 'agua', 'treinosConcluidos', 'recordesDaSemana', 'trocasDeExercicio', 'evolucaoDasRespostas'];
    expect(acompanhamentoEmDuasPilhas(acompanhamento, 1632, 24)).toBeNull();
    expect(acompanhamentoEmDuasPilhas(acompanhamento, 2023, 24)).toBeNull();
    expect(acompanhamentoEmDuasPilhas(acompanhamento, 2024, 24)).toEqual(
      ['frequencia', 'evolucaoDasRespostas', 'agua', 'treinosConcluidos', 'recordesDaSemana', 'trocasDeExercicio']);
    // Sem as respostas (sem ATUALIZACAO_LER): a Água abre a direita.
    expect(acompanhamentoEmDuasPilhas(['frequencia', 'agua', 'trocasDeExercicio'], 3000, 24)).toEqual(['frequencia', 'agua', 'trocasDeExercicio']);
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

  it('Acompanhamento: menos de dois blocos que sempre aparecem, uma coluna', () => {
    // Sem água nem respostas (sem dado sensível) e sem o retorno: as Trocas podem não desenhar nada, e a direita ficaria vazia.
    expect(acompanhamentoEmDuasPilhas(['frequencia', 'trocasDeExercicio'], 3000, 24)).toBeNull();
    expect(acompanhamentoEmDuasPilhas(['frequencia'], 3000, 24)).toBeNull();
    expect(acompanhamentoEmDuasPilhas([], 3000, 24)).toBeNull();
  });
  it('o formulário dos Dados: as proporções da leitura em duas colunas (26/11), metade e metade em três (21/12)', () => {
    expect(colunasDoFormulario(null)).toBeNull();
    expect(colunasDoFormulario(colunasDaAbaDados('normal', 928, VAO, TODOS))).toEqual([3, 2]);
    expect(colunasDoFormulario(colunasDaAbaDados('larga', 2270, VAO, TODOS))).toEqual([1, 1]);
  });
  it('os quatro cartões do formulário em linha só quando cada um cabe em 720 (21/12): 3440 sim, 2560 não', () => {
    expect(formularioEmLinha(null, 3150, VAO)).toBe(false);
    expect(formularioEmLinha(colunasDaAbaDados('larga', 1632, VAO, TODOS), 1632, VAO)).toBe(false);
    expect(formularioEmLinha(colunasDaAbaDados('larga', 2272, VAO, TODOS), 2272, VAO)).toBe(false);
    expect(formularioEmLinha(colunasDaAbaDados('ultralarga', 2951, VAO, TODOS), 2951, VAO)).toBe(false);
    expect(formularioEmLinha(colunasDaAbaDados('ultralarga', 2952, VAO, TODOS), 2952, VAO)).toBe(true);
  });

  it('a peça que estica até a base: o último bloco; sem bloco, a última seção que aparece; editando, só bloco (09/12)', () => {
    const todas = () => true;
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato'], blocos: ['planoContratado', 'lesoes'], proporcao: 3 }, false, todas)).toBe('lesoes');
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato'], blocos: ['planoContratado', 'lesoes'], proporcao: 3 }, true, todas)).toBe('lesoes');
    expect(pecaQueEstica({ secoes: ['identificacao', 'contato', 'redes', 'objetivo'], blocos: [], proporcao: 1 }, false, todas)).toBe('objetivo');
    // Sem os dados sensíveis o Objetivo não aparece: estica a seção de antes.
    expect(pecaQueEstica({ secoes: ['acompanhamento', 'objetivo'], blocos: [], proporcao: 1 }, false, (s) => s !== 'objetivo')).toBe('acompanhamento');
    expect(pecaQueEstica({ secoes: ['identificacao'], blocos: [], proporcao: 1 }, true, todas)).toBeNull();
  });

  describe('peças móveis: as colunas terminam perto (30/12)', () => {
    const duas = colunasDaAbaDados('normal', 928, VAO, TODOS)!;
    const tres = colunasDaAbaDados('larga', 2272, VAO, TODOS)!;
    const pecas = (c: { secoes: string[]; blocos: string[] }[]) => c.map((k) => [...k.secoes, ...k.blocos]);

    it('sem plano ativo em 16:9: o Prazo de acesso vai para baixo do Plano contratado', () => {
      const lugar = lugarQueEquilibra(duas, {}, [1008, 1575], { objetivo: 430, prazoDeAcesso: 226 }, VAO);
      expect(lugar.prazoDeAcesso).toBe(0);
      expect(pecas(comMoveisNoLugar(duas, lugar))).toEqual([
        ['identificacao', 'contato', 'redes', 'planoContratado', 'prazoDeAcesso'], ['acompanhamento', 'objetivo', 'acessoAoApp'],
      ]);
      // Medindo de novo com ela já trocada, a escolha é a mesma (não fica indo e voltando).
      expect(lugarQueEquilibra(duas, lugar, [1258, 1325], { objetivo: 430, prazoDeAcesso: 226 }, VAO)).toEqual(lugar);
    });

    it('com plano ativo as colunas já fecham: fica o arranjo de sempre', () => {
      expect(lugarQueEquilibra(duas, {}, [1477, 1522], { objetivo: 414, prazoDeAcesso: 207 }, VAO)).toEqual({});
      expect(comMoveisNoLugar(duas, {})).toEqual(duas);
    });

    it('sem plano em 21:9: a coluna do meio recebe o Objetivo e o Prazo', () => {
      const lugar = lugarQueEquilibra(tres, {}, [1179, 359, 994], { objetivo: 375, prazoDeAcesso: 207 }, VAO);
      expect(pecas(comMoveisNoLugar(tres, lugar))).toEqual([
        ['identificacao', 'contato', 'redes'], ['objetivo', 'planoContratado', 'lesoes', 'prazoDeAcesso'],
        ['acompanhamento', 'acessoAoApp'],
      ]);
    });

    it('peça que não aparece (sem os dados sensíveis) não conta, e nenhuma coluna fica vazia', () => {
      expect(lugarQueEquilibra(duas, {}, [1008, 1121], { prazoDeAcesso: 226 }, VAO)).toEqual({});
      const soPrazo = [{ secoes: [], blocos: ['planoContratado' as const], proporcao: 3 }, { secoes: [], blocos: ['prazoDeAcesso' as const], proporcao: 2 }];
      expect(lugarQueEquilibra(soPrazo, {}, [100, 900], { prazoDeAcesso: 900 }, VAO)).toEqual({});
    });
  });
});

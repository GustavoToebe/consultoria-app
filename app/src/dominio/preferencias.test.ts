import { contraste, PALETAS } from '../tema/tokens';
import { BLOCOS_DO_PAINEL } from './painelBlocos';
import {
  AGENDAS_OCULTAS_MAXIMO,
  alternarPainel,
  PAINEIS_RECOLHIDOS_MAXIMO,
  coresComBordasReforcadas,
  coresComContraste,
  contornoDoCartao,
  ehModoDoEditor,
  escalar,
  espessurasDasBordas,
  fatorDoGrafico,
  fatorDoTexto,
  anotaAquecimento,
  modoDoEditorEfetivo,
  normalizarPreferencias,
  PREFERENCIAS_PADRAO,
} from './preferencias';

describe('preferências pessoais', () => {
  it('valor desconhecido, faltando ou texto quebrado volta ao padrão', () => {
    expect(normalizarPreferencias(undefined)).toEqual(PREFERENCIAS_PADRAO);
    expect(normalizarPreferencias('{quebrado')).toEqual(PREFERENCIAS_PADRAO);
    expect(normalizarPreferencias({ tema: 'CAFE' })).toEqual(PREFERENCIAS_PADRAO);
    expect(normalizarPreferencias({ tema: 'ROXO', contraste: 1, tamanhoTexto: 'GIGANTE', movimento: null, vibracao: 'sim', graficos: 'não', barrasEscuras: 'não', diasSemRegistro: 5 })).toEqual(PREFERENCIAS_PADRAO);
  });

  it('aceita o objeto e o texto salvo, valor por valor', () => {
    const salvo = { tema: 'SISTEMA', contraste: 'ALTO', tamanhoTexto: 'EXTRA', larguraConteudo: 'LIMITADA', detalhesAbrem: 'CENTRO', corDasSeries: 'ACAO', modoDaltonico: true, previaNoEditor: 'SEMPRE_MINIMIZADA', modoDoEditor: 'SIMPLES', anotarAquecimento: false, dicaDoRegistroVista: true, movimento: 'REDUZIDO', vibracao: 'FORTE', notificacaoDoTreino: false, cargaNoBloqueio: false, botaoConcluirSerie: false, avisoDoDescanso: 'SO_BARRA', somDoAviso: false, barraNoApp: false, graficos: false, bordasReforcadas: true, barrasEscuras: false, diasSemRegistro: 14, mostrarFasesDoCiclo: true, pdfDieta: { modo: 'DETALHADO', periodo: 'mes', fatores: false }, logoNaComparacao: false, dicaDoEnquadramentoVista: true, lembretesCompromisso: true, avisoNoCelular: true, agendasOcultas: ['compromissos', 'a1'], agendasExtras: ['extra:feriados'], corPorResponsavel: true, horarioDeTrabalho: { inicio: 7, fim: 20 }, agruparAtualizacoes: false, gruposRecolhidos: ['Acompanhamento', 'Gestão'], paineisRecolhidos: ['editor:lista-de-exercicios'], ultimaAbaDoFinanceiro: 'cobrancas', unidadeDeCarga: 'lb', academia: { anilhasKg: [20, 10, 5, 2.5], pilha: { auxiliaresKg: [1.25, 2.5] }, halteresKg: [10, 12] }, tipoDeEquipamentoPorExercicio: { ex1: 'HALTER' }, academiaNaConta: { versao: 2, academia: null, equipamentos: { ex1: 'HALTER' } }, passoDoTutorial: 4, corDeAcao: 'VIOLETA', corDeAcaoPersonalizada: '#12AB34', painelDoInicio: { ordem: ['financeiro', 'alunos', 'atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'recebido', 'aniversarios', 'notas', 'satisfacao', 'semRegistro', 'treinando'], escondidos: ['agenda', 'recebido'], meus: { agenda: true, interessados: false }, tamanhos: { alunos: 3 }, opcoes: { aniversarios: { dias: 3 } } } };
    expect(normalizarPreferencias(salvo)).toEqual(salvo);
    expect(normalizarPreferencias(JSON.stringify(salvo))).toEqual(salvo);
    expect(normalizarPreferencias({ tema: 'CLARO' })).toEqual({ ...PREFERENCIAS_PADRAO, tema: 'CLARO' });
    expect(normalizarPreferencias({ tema: 'AREIA' })).toEqual({ ...PREFERENCIAS_PADRAO, tema: 'AREIA' });
  });

  it('treino fora do app: padrões, valores desconhecidos voltam ao padrão e o liga/desliga antigo da vibração vira "sem"', () => {
    expect(PREFERENCIAS_PADRAO).toMatchObject({ vibracao: 'MEDIA', notificacaoDoTreino: true, cargaNoBloqueio: true, botaoConcluirSerie: true, avisoDoDescanso: 'POR_CIMA', somDoAviso: true, barraNoApp: true });
    expect(normalizarPreferencias({ vibracao: false }).vibracao).toBe('SEM');
    expect(normalizarPreferencias({ vibracao: true }).vibracao).toBe('MEDIA');
    expect(normalizarPreferencias({ avisoDoDescanso: 'SEMPRE', notificacaoDoTreino: 'sim', barraNoApp: 1 })).toEqual(PREFERENCIAS_PADRAO);
  });

  it('unidade da carga: kg por padrão; só kg ou lb valem e o resto volta a kg', () => {
    expect(PREFERENCIAS_PADRAO.unidadeDeCarga).toBe('kg');
    // visual-ponytail (17/11): cor de ação (índigo por padrão); valor desconhecido cai no índigo.
    expect(normalizarPreferencias({}).corDeAcao).toBe('INDIGO');
    expect(normalizarPreferencias({ corDeAcao: 'ROXO' }).corDeAcao).toBe('INDIGO');
    // 09/12: a personalizada é nula por padrão; só hex de 6 dígitos vale (em maiúsculas), o resto volta a nulo.
    expect(PREFERENCIAS_PADRAO.corDeAcaoPersonalizada).toBeNull();
    expect(normalizarPreferencias({ corDeAcaoPersonalizada: '#12ab34' }).corDeAcaoPersonalizada).toBe('#12AB34');
    for (const v of ['12AB34', '#12AB3', '#12AB345', 'azul', 1, true, {}]) expect(normalizarPreferencias({ corDeAcaoPersonalizada: v }).corDeAcaoPersonalizada).toBeNull();
    expect(normalizarPreferencias({ unidadeDeCarga: 'lb' }).unidadeDeCarga).toBe('lb');
    for (const v of ['LB', 'libra', 1, null, true, undefined]) expect(normalizarPreferencias({ unidadeDeCarga: v }).unidadeDeCarga).toBe('kg');
    // Progresso do tutorial (11/12): só um índice inteiro plausível; o resto é "sem progresso".
    expect(normalizarPreferencias({ passoDoTutorial: 0 }).passoDoTutorial).toBe(0);
    for (const v of [-1, 2.5, '3', 64, null, undefined]) expect(normalizarPreferencias({ passoDoTutorial: v }).passoDoTutorial).toBeNull();
  });

  it('agenda: das 6h às 22h e atualizações agrupadas por padrão; horário impossível volta ao padrão', () => {
    expect(PREFERENCIAS_PADRAO.horarioDeTrabalho).toEqual({ inicio: 6, fim: 22 });
    expect(PREFERENCIAS_PADRAO.agruparAtualizacoes).toBe(true);
    expect(normalizarPreferencias({ horarioDeTrabalho: { inicio: 0, fim: 24 } }).horarioDeTrabalho).toEqual({ inicio: 0, fim: 24 });
    for (const v of [null, '6-22', { inicio: 22, fim: 6 }, { inicio: 8, fim: 8 }, { inicio: 6.5, fim: 22 }, { inicio: -1, fim: 10 }, { inicio: 6, fim: 25 }, { inicio: 6 }]) {
      expect(normalizarPreferencias({ horarioDeTrabalho: v }).horarioDeTrabalho).toEqual({ inicio: 6, fim: 22 });
    }
    expect(normalizarPreferencias({ agruparAtualizacoes: 'não' }).agruparAtualizacoes).toBe(true);
  });

  it('largura do conteúdo: Automática por padrão; só AUTOMATICA ou LIMITADA valem e o resto volta ao padrão', () => {
    expect(PREFERENCIAS_PADRAO.larguraConteudo).toBe('AUTOMATICA');
    expect(normalizarPreferencias({ larguraConteudo: 'LIMITADA' }).larguraConteudo).toBe('LIMITADA');
    expect(normalizarPreferencias({ larguraConteudo: 'AUTOMATICA' }).larguraConteudo).toBe('AUTOMATICA');
    for (const v of ['automatica', 'LARGA', 1800, null, true, undefined]) {
      expect(normalizarPreferencias({ larguraConteudo: v }).larguraConteudo).toBe('AUTOMATICA');
    }
  });

  it('detalhes abrem: Na lateral por padrão; só LATERAL ou CENTRO valem e o resto volta ao padrão', () => {
    expect(PREFERENCIAS_PADRAO.detalhesAbrem).toBe('LATERAL');
    expect(normalizarPreferencias({ detalhesAbrem: 'CENTRO' }).detalhesAbrem).toBe('CENTRO');
    expect(normalizarPreferencias(JSON.stringify({ detalhesAbrem: 'CENTRO' })).detalhesAbrem).toBe('CENTRO');
    for (const v of ['centro', 'DIREITA', 1, null, true, undefined]) {
      expect(normalizarPreferencias({ detalhesAbrem: v }).detalhesAbrem).toBe('LATERAL');
    }
  });

  it('cor das séries: a do tipo por padrão; só TIPO ou ACAO valem e o resto volta ao padrão', () => {
    expect(PREFERENCIAS_PADRAO.corDasSeries).toBe('TIPO');
    expect(normalizarPreferencias({ corDasSeries: 'ACAO' }).corDasSeries).toBe('ACAO');
    expect(normalizarPreferencias(JSON.stringify({ corDasSeries: 'ACAO' })).corDasSeries).toBe('ACAO');
    for (const v of ['acao', 'tipo', 'MARCA', 1, null, true, undefined]) expect(normalizarPreferencias({ corDasSeries: v }).corDasSeries).toBe('TIPO');
  });

  it('modo daltônico: desligado por padrão, só boolean vale, "Restaurar padrão" desliga', () => {
    expect(PREFERENCIAS_PADRAO.modoDaltonico).toBe(false);
    expect(normalizarPreferencias({ modoDaltonico: true }).modoDaltonico).toBe(true);
    expect(normalizarPreferencias(JSON.stringify({ modoDaltonico: true })).modoDaltonico).toBe(true);
    for (const v of ['true', 1, null, undefined, {}]) expect(normalizarPreferencias({ modoDaltonico: v }).modoDaltonico).toBe(false);
    expect({ ...normalizarPreferencias({ modoDaltonico: true }), ...PREFERENCIAS_PADRAO }.modoDaltonico).toBe(false);
  });

  it('prévia no editor de séries: Automática por padrão; só as três opções valem e o resto volta ao padrão', () => {
    expect(PREFERENCIAS_PADRAO.previaNoEditor).toBe('AUTOMATICA');
    expect(normalizarPreferencias({ previaNoEditor: 'SEMPRE_ABERTA' }).previaNoEditor).toBe('SEMPRE_ABERTA');
    expect(normalizarPreferencias(JSON.stringify({ previaNoEditor: 'SEMPRE_MINIMIZADA' })).previaNoEditor).toBe('SEMPRE_MINIMIZADA');
    for (const v of ['ABERTA', 'sempre_aberta', 1, null, true, undefined]) expect(normalizarPreferencias({ previaNoEditor: v }).previaNoEditor).toBe('AUTOMATICA');
  });

  it('modo do editor: nulo (nunca escolheu) por padrão; só SIMPLES e AVANCADO valem e o resto volta a nulo', () => {
    expect(PREFERENCIAS_PADRAO.modoDoEditor).toBeNull();
    expect(normalizarPreferencias({ modoDoEditor: 'SIMPLES' }).modoDoEditor).toBe('SIMPLES');
    expect(normalizarPreferencias(JSON.stringify({ modoDoEditor: 'AVANCADO' })).modoDoEditor).toBe('AVANCADO');
    for (const v of ['simples', 'BASICO', 1, null, true, undefined]) expect(normalizarPreferencias({ modoDoEditor: v }).modoDoEditor).toBeNull();
  });

  it('anotar aquecimento e feeder: quem nunca mexeu segue o treinador, quem mexeu fica com a escolha dele', () => {
    expect(PREFERENCIAS_PADRAO.anotarAquecimento).toBeNull();
    for (const v of ['true', 1, null, undefined]) expect(normalizarPreferencias({ anotarAquecimento: v }).anotarAquecimento).toBeNull();
    expect(normalizarPreferencias(JSON.stringify({ anotarAquecimento: false })).anotarAquecimento).toBe(false);
    // O treinador muda o padrão depois: só quem nunca mexeu acompanha.
    expect([false, true].map((padrao) => anotaAquecimento(null, padrao))).toEqual([false, true]);
    expect([false, true].map((padrao) => anotaAquecimento(true, padrao))).toEqual([true, true]);
    expect([false, true].map((padrao) => anotaAquecimento(false, padrao))).toEqual([false, false]);
  });

  describe('modoDoEditorEfetivo: URL > conta > padrão da consultoria > Avançado', () => {
    it('cada nível vence os de baixo', () => {
      expect(modoDoEditorEfetivo({ url: 'avancado', conta: 'SIMPLES', consultoria: 'SIMPLES' })).toBe('AVANCADO');
      expect(modoDoEditorEfetivo({ url: 'simples', conta: 'AVANCADO', consultoria: 'AVANCADO' })).toBe('SIMPLES');
      expect(modoDoEditorEfetivo({ conta: 'AVANCADO', consultoria: 'SIMPLES' })).toBe('AVANCADO');
      expect(modoDoEditorEfetivo({ conta: 'SIMPLES', consultoria: 'AVANCADO' })).toBe('SIMPLES');
      expect(modoDoEditorEfetivo({ conta: null, consultoria: 'SIMPLES' })).toBe('SIMPLES');
      expect(modoDoEditorEfetivo({ conta: null, consultoria: 'AVANCADO' })).toBe('AVANCADO');
      // API sem o padrão (ainda não carregou, falhou ou é antiga): Avançado.
      expect(modoDoEditorEfetivo({})).toBe('AVANCADO');
      expect(modoDoEditorEfetivo({ conta: null, consultoria: null })).toBe('AVANCADO');
    });

    it('valor inválido num nível passa ao seguinte', () => {
      for (const url of ['SIMPLES', 'Simples', 'basico', '', null, undefined]) {
        expect(modoDoEditorEfetivo({ url, conta: null, consultoria: 'SIMPLES' })).toBe('SIMPLES');
        expect(modoDoEditorEfetivo({ url, conta: 'AVANCADO', consultoria: 'SIMPLES' })).toBe('AVANCADO');
      }
      for (const conta of ['simples', 'BASICO', '', null, undefined]) expect(modoDoEditorEfetivo({ conta, consultoria: 'SIMPLES' })).toBe('SIMPLES');
      for (const consultoria of ['simples', 'FUTURO', '', null, undefined]) expect(modoDoEditorEfetivo({ conta: null, consultoria })).toBe('AVANCADO');
      expect(ehModoDoEditor('SIMPLES')).toBe(true);
      for (const v of ['simples', 1, null, undefined, {}]) expect(ehModoDoEditor(v)).toBe(false);
    });
  });

  it('logo na comparação: valor inválido volta ligada', () => {
    expect(normalizarPreferencias({ logoNaComparacao: 'sim' }).logoNaComparacao).toBe(true);
    expect(normalizarPreferencias({ mostrarFasesDoCiclo: 'sim' }).mostrarFasesDoCiclo).toBe(true);
    expect(normalizarPreferencias({ mostrarFasesDoCiclo: false }).mostrarFasesDoCiclo).toBe(false);
    expect(normalizarPreferencias({ logoNaComparacao: false }).logoNaComparacao).toBe(false);
  });

  it('dica do enquadramento: não vista por padrão; só `true` a marca como vista', () => {
    expect(PREFERENCIAS_PADRAO.dicaDoEnquadramentoVista).toBe(false);
    expect(normalizarPreferencias({ dicaDoEnquadramentoVista: 'sim' }).dicaDoEnquadramentoVista).toBe(false);
    expect(normalizarPreferencias({ dicaDoEnquadramentoVista: true }).dicaDoEnquadramentoVista).toBe(true);
  });

  it('bordas reforçadas: desligadas por padrão; ligadas, borda mais escura e bloco de 3 px, sem mexer em texto nem status', () => {
    expect(PREFERENCIAS_PADRAO.bordasReforcadas).toBe(false);
    expect(normalizarPreferencias({ bordasReforcadas: 'sim' }).bordasReforcadas).toBe(false);
    expect(normalizarPreferencias({ bordasReforcadas: true }).bordasReforcadas).toBe(true);
    for (const { cores: base } of Object.values(PALETAS)) {
      expect(coresComBordasReforcadas(base, false)).toBe(base);
      const r = coresComBordasReforcadas(base, true);
      expect(r.borda).toBe(base.bordaCampo);
      expect(contraste(r.borda, r.superficie)).toBeGreaterThan(contraste(base.borda, base.superficie));
      expect({ ...r, borda: base.borda, divisor: base.divisor }).toEqual(base);
    }
    expect(espessurasDasBordas(false)).toEqual({ bloco: 1, item: 1 });
    expect(espessurasDasBordas(true)).toEqual({ bloco: 2, item: 2 });
  });

  it('lembretes de compromisso: desligados por padrão; só um booleano os liga', () => {
    expect(PREFERENCIAS_PADRAO.lembretesCompromisso).toBe(false);
    expect(normalizarPreferencias({ lembretesCompromisso: true }).lembretesCompromisso).toBe(true);
    for (const v of ['sim', 1, null]) expect(normalizarPreferencias({ lembretesCompromisso: v }).lembretesCompromisso).toBe(false);
    expect(PREFERENCIAS_PADRAO.avisoNoCelular).toBe(false);
    expect(normalizarPreferencias({ avisoNoCelular: true }).avisoNoCelular).toBe(true);
    for (const v of ['sim', 1, null]) expect(normalizarPreferencias({ avisoNoCelular: v }).avisoNoCelular).toBe(false);
  });

  it('painel do Início: padrão com todos os blocos na ordem do protótipo e nenhum escondido', () => {
    expect(PREFERENCIAS_PADRAO.painelDoInicio).toEqual({ ordem: [...BLOCOS_DO_PAINEL], escondidos: [], meus: {}, tamanhos: {}, opcoes: { aniversarios: { dias: 7 } } });
    expect(PREFERENCIAS_PADRAO.painelDoInicio.ordem).toHaveLength(13);
    expect(PREFERENCIAS_PADRAO.painelDoInicio.ordem.at(-1)).toBe('treinando');
    expect(normalizarPreferencias({}).painelDoInicio).toEqual(PREFERENCIAS_PADRAO.painelDoInicio);
  });

  it('painel do Início: ordem salva vale; id desconhecido e repetido saem; bloco que falta entra no fim, na ordem padrão', () => {
    const r = normalizarPreferencias({ painelDoInicio: { ordem: ['alunos', 'xis', 'alunos', 7, 'agenda'], escondidos: ['agenda', 'agenda', 'xis', null] } }).painelDoInicio;
    expect(r.ordem).toEqual(['alunos', 'agenda', 'semRegistro', 'atualizacoes', 'interessados', 'treinos', 'pastas', 'financeiro', 'recebido', 'aniversarios', 'notas', 'satisfacao', 'treinando']);
    expect(r.escondidos).toEqual(['agenda']);
  });

  it('painel do Início: o layout salvo antes do bloco Notas para ver o recebe no fim, visível, sem mexer no resto', () => {
    const antes = { ordem: ['financeiro', 'alunos', 'atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'recebido', 'aniversarios'], escondidos: ['agenda'], meus: { agenda: true }, tamanhos: { alunos: 3 } };
    const r = normalizarPreferencias({ painelDoInicio: antes }).painelDoInicio;
    expect(r.ordem).toEqual([...antes.ordem, 'semRegistro', 'notas', 'satisfacao', 'treinando']);
    expect(r.escondidos).toEqual(['agenda']);
    expect(r).toMatchObject({ meus: { agenda: true }, tamanhos: { alunos: 3 } });
  });

  it('painel do Início: o Sem registro que a pessoa já moveu e salvou fica onde ela pôs', () => {
    const ordem = ['atualizacoes', 'interessados', 'treinos', 'semRegistro', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos', 'aniversarios', 'notas', 'satisfacao', 'treinando'];
    expect(normalizarPreferencias({ painelDoInicio: { ordem, escondidos: [] } }).painelDoInicio.ordem).toEqual(ordem);
  });

  it('painel do Início: valor que não é objeto, ou com listas que não são listas, volta ao padrão', () => {
    for (const v of ['texto', 1, null, [], true, { ordem: 'alunos', escondidos: { a: 1 } }]) {
      expect(normalizarPreferencias({ painelDoInicio: v }).painelDoInicio).toEqual(PREFERENCIAS_PADRAO.painelDoInicio);
    }
  });

  it('painel do Início: o Todos/Meus de cada bloco é gravado; id desconhecido e valor que não é booleano saem', () => {
    const r = normalizarPreferencias({ painelDoInicio: { meus: { agenda: true, interessados: false, xis: true, treinos: 'sim', pastas: 1 } } }).painelDoInicio;
    expect(r.meus).toEqual({ agenda: true, interessados: false });
    for (const v of [null, 'Meus', ['agenda'], 3]) {
      expect(normalizarPreferencias({ painelDoInicio: { meus: v } }).painelDoInicio.meus).toEqual({});
    }
  });

  it('painel do Início: tamanho salvo vale; id desconhecido e valor fora de 1, 2 ou 3 saem', () => {
    const r = normalizarPreferencias({ painelDoInicio: { tamanhos: { agenda: 3, alunos: 2, treinos: 0, pastas: 4, financeiro: '2', recebido: 2.5, xis: 1 } } }).painelDoInicio;
    expect(r.tamanhos).toEqual({ agenda: 3, alunos: 2 });
    for (const v of [null, 'Grande', [3], 2]) {
      expect(normalizarPreferencias({ painelDoInicio: { tamanhos: v } }).painelDoInicio.tamanhos).toEqual({});
    }
  });

  it('painel do Início: a preferência gravada antes dos tamanhos continua valendo (ordem, ocultos e Meus), com os de fábrica', () => {
    const antiga = { ordem: ['agenda', 'alunos'], escondidos: ['treinos'], meus: { agenda: true } };
    const r = normalizarPreferencias({ painelDoInicio: antiga }).painelDoInicio;
    expect(r.ordem.slice(0, 2)).toEqual(['agenda', 'alunos']);
    expect(r.escondidos).toEqual(['treinos']);
    expect(r.meus).toEqual({ agenda: true });
    expect(r.tamanhos).toEqual({});
  });

  it('painel do Início: o padrão não é compartilhado (mexer na cópia não muda o padrão)', () => {
    const a = normalizarPreferencias({});
    a.painelDoInicio.escondidos.push('agenda');
    expect(normalizarPreferencias({}).painelDoInicio.escondidos).toEqual([]);
    expect(PREFERENCIAS_PADRAO.painelDoInicio.escondidos).toEqual([]);
  });

  it('agendas ocultas: nenhuma por padrão; só lista de textos, sem repetir, vazio nem texto enorme; o resto volta a nenhuma', () => {
    expect(PREFERENCIAS_PADRAO.agendasOcultas).toEqual([]);
    expect(normalizarPreferencias({ agendasOcultas: ['atualizacoes', 'a1', 'a1', '', 7, null, 'x'.repeat(65), 'b2'] }).agendasOcultas)
      .toEqual(['atualizacoes', 'a1', 'b2']);
    for (const v of ['a1', 1, { a: 1 }, null, true]) expect(normalizarPreferencias({ agendasOcultas: v }).agendasOcultas).toEqual([]);
    const muitas = Array.from({ length: 200 }, (_, i) => `a${i}`);
    expect(normalizarPreferencias({ agendasOcultas: muitas }).agendasOcultas).toEqual(muitas.slice(0, AGENDAS_OCULTAS_MAXIMO));
    // Não poda por existência: o id fica guardado até a lista de agendas dizer que sumiu (a leitura pode ter falhado).
    expect(normalizarPreferencias(JSON.stringify({ agendasOcultas: ['id-que-nao-existe-mais'] })).agendasOcultas).toEqual(['id-que-nao-existe-mais']);
  });

  it('grupos recolhidos: nenhum por padrão; só nomes de grupos do menu, sem repetir, na ordem do menu; o resto volta a tudo aberto', () => {
    expect(PREFERENCIAS_PADRAO.gruposRecolhidos).toEqual([]);
    expect(normalizarPreferencias({ gruposRecolhidos: ['Gestão', 'Xis', 7, null, 'Gestão', 'Acompanhamento'] }).gruposRecolhidos)
      .toEqual(['Acompanhamento', 'Gestão']);
    for (const v of ['Gestão', 1, { a: 1 }, null, true, undefined]) expect(normalizarPreferencias({ gruposRecolhidos: v }).gruposRecolhidos).toEqual([]);
    expect(normalizarPreferencias(JSON.stringify({ gruposRecolhidos: ['Conteúdo'] })).gruposRecolhidos).toEqual(['Conteúdo']);
  });

  it('pdf da dieta: valor inválido volta à forma da consultoria (sem escolha), 7 dias e fatores ligados', () => {
    expect(normalizarPreferencias({ pdfDieta: { modo: 'pasta', periodo: 30, fatores: 'sim' } }).pdfDieta).toEqual(PREFERENCIAS_PADRAO.pdfDieta);
    expect(normalizarPreferencias({ pdfDieta: { modo: 'DETALHADO', periodo: 'mes', fatores: false } }).pdfDieta).toEqual({ modo: 'DETALHADO', periodo: 'mes', fatores: false });
    expect(normalizarPreferencias({ pdfDieta: { modo: 'SIMPLES', periodo: 'duasSemanas', fatores: true } }).pdfDieta.periodo).toBe('duasSemanas');
  });

  it('dias sem registro: só 3, 7, 14 ou 30; outro valor volta a 7', () => {
    for (const n of [3, 7, 14, 30]) expect(normalizarPreferencias({ diasSemRegistro: n }).diasSemRegistro).toBe(n);
    for (const n of [0, 5, 90, '14', null]) expect(normalizarPreferencias({ diasSemRegistro: n }).diasSemRegistro).toBe(7);
  });

  it('fator do texto: 0,90 · 1,00 · 1,12 · 1,25 · 1,40, arredondando em inteiro', () => {
    expect([fatorDoTexto('PEQUENO'), fatorDoTexto('PADRAO'), fatorDoTexto('MEDIO'), fatorDoTexto('GRANDE'), fatorDoTexto('EXTRA')]).toEqual([0.9, 1, 1.12, 1.25, 1.4]);
    expect(escalar(15, 1.4)).toBe(21);
    expect(escalar(16, 1)).toBe(16);
    // Pequeno: a legenda de 12 px fica com 11 e o corpo de 16 com 14; a descrição da opção diz "90% do original".
    expect(escalar(12, fatorDoTexto('PEQUENO'))).toBe(11);
    expect(escalar(16, fatorDoTexto('PEQUENO'))).toBe(14);
    expect(Math.round(fatorDoTexto('PEQUENO') * 100)).toBe(90);
  });

  it('rótulo do eixo do gráfico: piso de 11 px (o Padrão) no Pequeno, e acompanha os tamanhos maiores', () => {
    const fonte = (t: Parameters<typeof fatorDoTexto>[0]) => escalar(11, fatorDoGrafico(fatorDoTexto(t)));
    expect(escalar(11, fatorDoTexto('PEQUENO'))).toBe(10); // sem o piso
    expect(fonte('PEQUENO')).toBe(11);
    expect([fonte('PADRAO'), fonte('MEDIO'), fonte('GRANDE'), fonte('EXTRA')]).toEqual([11, 12, 14, 15]);
    expect(escalar(70, fatorDoGrafico(fatorDoTexto('PEQUENO')))).toBe(70); // a margem do rótulo não encolhe junto
  });

  it('tamanho do texto: os cinco valores salvos valem, inclusive o Pequeno; outro volta ao padrão', () => {
    for (const t of ['PEQUENO', 'PADRAO', 'MEDIO', 'GRANDE', 'EXTRA']) expect(normalizarPreferencias({ tamanhoTexto: t }).tamanhoTexto).toBe(t);
    for (const t of ['pequeno', 'MINIMO', 0.9, null]) expect(normalizarPreferencias({ tamanhoTexto: t }).tamanhoTexto).toBe('PADRAO');
  });

  it.each(Object.entries(PALETAS).map(([codigo, p]) => [codigo, p.cores, p.modo === 'ESCURO'] as const))('contraste alto no tema %s: borda nítida e texto secundário ≥ 7:1 em todas as superfícies', (_nome, base, escuro) => {
    const alto = coresComContraste(base, 'ALTO', escuro);
    expect(alto.borda).toBe(base.bordaCampo);
    for (const superficie of [alto.fundo, alto.superficie, alto.superficie2, alto.superficie3, alto.sobre, alto.sobreNaFaixa]) {
      expect(contraste(alto.textoSuave, superficie)).toBeGreaterThanOrEqual(7);
    }
    expect(coresComContraste(base, 'PADRAO', escuro)).toBe(base);
  });

  // 14/11: a Areia ficou mais escura e o #3F3F46 fixo do Claro caiu a ~6,2:1 sobre ela; a conta vale para toda superfície em que o
  // texto secundário aparece, não só para uma delas.
  it('contraste alto na Areia: textoSuave ≥ 7:1 sobre fundo, painel, superficie, superficie2, superficie3 e faixaForte', () => {
    const alto = coresComContraste(PALETAS.AREIA.cores, 'ALTO', false);
    for (const s of [alto.fundo, alto.painel, alto.superficie, alto.superficie2, alto.superficie3, alto.sobre, alto.sobreNaFaixa, alto.faixaForte]) {
      expect(contraste(alto.textoSuave, s)).toBeGreaterThanOrEqual(7);
    }
  });

  it('contraste alto no Claro (e nas outras paletas claras): o texto secundário fecha ≥ 7:1 sobre todas as superfícies', () => {
    for (const codigo of ['CLARO', 'LAVANDA', 'CEU', 'ROSA'] as const) {
      const alto = coresComContraste(PALETAS[codigo].cores, 'ALTO', false);
      for (const s of [alto.fundo, alto.painel, alto.superficie, alto.superficie2, alto.superficie3, alto.sobre, alto.sobreNaFaixa, alto.faixaForte]) {
        expect(contraste(alto.textoSuave, s)).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it.each(Object.entries(PALETAS).map(([codigo, p]) => [codigo, p.cores, p.modo === 'ESCURO'] as const))('contorno do cartão no tema %s: divisor no padrão; no contraste alto ≥ 3:1 contra a página e o cartão, e a divisória fica na borda original', (_nome, base, escuro) => {
    expect(contornoDoCartao(base, 'PADRAO')).toBe(base.divisor);
    for (const reforcadas of [false, true]) {
      const alto = coresComBordasReforcadas(coresComContraste(base, 'ALTO', escuro), reforcadas);
      const contorno = contornoDoCartao(alto, 'ALTO');
      for (const fundo of [alto.fundo, alto.painel, alto.superficie]) expect(contraste(contorno, fundo)).toBeGreaterThanOrEqual(3);
      // Só o contorno do cartão sobe: a divisória interna fica na `borda` original (sem "bordas reforçadas").
      if (!reforcadas) expect(alto.divisor).toBe(base.borda);
    }
  });
});

describe('aniversários como bloco do painel', () => {
  const dias = (qualquer: unknown) => normalizarPreferencias(qualquer).painelDoInicio.opcoes?.aniversarios?.dias;

  it('quem já tinha layout salvo recebe o bloco no fim, visível', () => {
    const r = normalizarPreferencias({ painelDoInicio: { ordem: ['alunos', 'agenda'], escondidos: ['treinos'] } }).painelDoInicio;
    expect(r.ordem.slice(-4)).toEqual(['aniversarios', 'notas', 'satisfacao', 'treinando']);
    expect(r.escondidos).toEqual(['treinos']);
  });

  it('migra o diasAniversario salvo (0, 3, 15) para a opção do bloco; 7 e ausente ficam no padrão', () => {
    for (const n of [0, 3, 15]) expect(dias({ diasAniversario: n })).toBe(n);
    expect(dias({ diasAniversario: 7 })).toBe(7);
    expect(dias({})).toBe(7);
    for (const n of [1, 5, '3', null, true]) expect(dias({ diasAniversario: n })).toBe(7);
    // O campo antigo só é lido do bruto: não volta a ser gravado.
    expect('diasAniversario' in normalizarPreferencias({ diasAniversario: 3 })).toBe(false);
  });

  it('a opção já gravada no bloco vale mais que o campo antigo; fora do conjunto volta a 7', () => {
    expect(dias({ diasAniversario: 3, painelDoInicio: { opcoes: { aniversarios: { dias: 15 } } } })).toBe(15);
    expect(dias({ diasAniversario: 3, painelDoInicio: { opcoes: { aniversarios: { dias: 7 } } } })).toBe(7);
    for (const n of [1, 5, -1, '3', null, 3.5]) expect(dias({ painelDoInicio: { opcoes: { aniversarios: { dias: n } } } })).toBe(7);
    for (const o of [null, 'x', [], { aniversarios: null }, { aniversarios: 'x' }]) expect(dias({ painelDoInicio: { opcoes: o } })).toBe(7);
  });

  it('é idempotente: normalizar o já normalizado não muda nada, texto ou objeto', () => {
    const uma = normalizarPreferencias({ diasAniversario: 15, painelDoInicio: { ordem: ['agenda'] } });
    expect(normalizarPreferencias(uma)).toEqual(uma);
    expect(normalizarPreferencias(JSON.stringify(uma))).toEqual(uma);
    expect(uma.painelDoInicio.opcoes).toEqual({ aniversarios: { dias: 15 } });
  });
});

describe('painéis recolhidos dos editores (10/12)', () => {
  it('padrão: nenhum recolhido; guarda só chaves curtas, sem repetir e até o teto', () => {
    expect(PREFERENCIAS_PADRAO.paineisRecolhidos).toEqual([]);
    expect(normalizarPreferencias({ ultimaAbaDoFinanceiro: 'inventada' }).ultimaAbaDoFinanceiro).toBeNull();
    expect(normalizarPreferencias({ paineisRecolhidos: 'editor:x' }).paineisRecolhidos).toEqual([]);
    expect(normalizarPreferencias({ paineisRecolhidos: ['a', 'a', '', 1, null, 'x'.repeat(65), 'b'] }).paineisRecolhidos).toEqual(['a', 'b']);
    const muitos = Array.from({ length: PAINEIS_RECOLHIDOS_MAXIMO + 5 }, (_, i) => `p${i}`);
    expect(normalizarPreferencias({ paineisRecolhidos: muitos }).paineisRecolhidos).toHaveLength(PAINEIS_RECOLHIDOS_MAXIMO);
  });

  it('alternar recolhe e expande só o painel pedido, sem repetir', () => {
    expect(alternarPainel([], 'editor:lista', true)).toEqual(['editor:lista']);
    expect(alternarPainel(['editor:lista'], 'editor:lista', true)).toEqual(['editor:lista']);
    expect(alternarPainel(['editor:lista', 'editor:resumo'], 'editor:lista', false)).toEqual(['editor:resumo']);
    expect(alternarPainel(['editor:resumo'], 'editor:lista', false)).toEqual(['editor:resumo']);
    const cheio = Array.from({ length: PAINEIS_RECOLHIDOS_MAXIMO }, (_, i) => `p${i}`);
    const depois = alternarPainel(cheio, 'novo', true);
    expect(depois).toHaveLength(PAINEIS_RECOLHIDOS_MAXIMO);
    expect(depois[depois.length - 1]).toBe('novo');
    expect(depois).not.toContain('p0');
  });
});

describe('academia nas preferências', () => {
  it('nasce vazia e descarta o que não é academia nem tipo de equipamento', () => {
    expect(PREFERENCIAS_PADRAO.academia).toBeNull();
    expect(PREFERENCIAS_PADRAO.tipoDeEquipamentoPorExercicio).toEqual({});
    const p = normalizarPreferencias({ academia: { anilhasKg: [] }, tipoDeEquipamentoPorExercicio: { a: 'BARRA', b: 'FOGUETE', c: 3 } });
    expect(p.academia).toBeNull();
    expect(p.tipoDeEquipamentoPorExercicio).toEqual({ a: 'BARRA' });
  });
});

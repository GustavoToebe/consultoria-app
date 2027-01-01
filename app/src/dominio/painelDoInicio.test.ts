import { ErroApi } from '@plataforma/web';
import type { PaginaInadimplentes, Painel as PainelFinanceiro } from '../api/financeiroTipos';
import type { ContagensInscricoes } from '../api/inscricoesTipos';
import type { PainelTreinador, RecordesDaSemana, TrocaDeExercicio, TrocasPendentes } from '../api/tipos';
import {
  barrasDoRecebido, blocoDisponivel, BLOCOS_DO_PAINEL, blocosParaEditar, blocosPermitidos, blocosVisiveis,
  chaveDaConsulta, consultasDoBloco, contarAlteracoes, definirOpcaoDoBloco, diasDoBlocoAniversarios,
  enderecoDoBloco, textoDaBarra, textoDaPosicao, FONTE_CARREGANDO, FONTE_DESLIGADA,
  FONTE_FALHOU, fontePronta, folhaPastasARenovar, folhaRecordes, folhaSemRegistro, folhaTrocas, fonteDaConsulta, inicioSemAlunos, listaDaFolha, moverBloco, moverBlocoPara, MOTIVO_EDITAR_SEM_ALUNOS, motivoDoEditar,
  CONSULTA_DA_VALIDACAO, ENDERECO_DA_VALIDACAO, montarBloco, mostrarBloco, PAINEL_DO_INICIO_PADRAO, periodoDoFinanceiroNoPainel, reaisSemCentavos, redimensionarBloco, restaurarPadrao,
  resumoDaFolha, roscaDosAlunos,
  type BlocoDoPainel, type BlocoDoPainelId, type ContextoDoPainel, type FontesDoPainel, type OpcoesDoBloco, type PainelDoInicioPreferido,
} from './painelDoInicio';

const TODAS = [
  'PAINEL_VER', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'INSCRICAO_LER', 'REGISTRO_LER', 'ALUNO_LER', 'TREINO_LER', 'AGENDA_LER', 'FINANCEIRO_LER',
];
const ctxCom = (permissoes: readonly string[] = TODAS, extra: Partial<ContextoDoPainel> = {}): ContextoDoPainel => ({
  pode: (c) => permissoes.includes(c), pagamentosHabilitados: true, retornoHabilitado: true, ...extra,
});
const HOJE = '2026-10-31'; // sábado
const opcoes = (extra: Partial<OpcoesDoBloco> = {}): OpcoesDoBloco => ({ meus: false, dias: 7, graficos: true, hoje: HOJE, usuarioId: 'u1', ...extra });

const painel = (extra: Partial<PainelTreinador> = {}): PainelTreinador => ({
  atualizacoesParaRevisar: 3, atualizacoesAtrasadas: 2, atualizacoesAvisaramAtraso: 1, atualizacoesProximas: 5,
  alunosAtivos: 10, alunosInativos: 4, alunosSemAcesso: 3,
  alunosSemRegistro: [{ id: 'a1', nome: 'Aluno Um', ultimoRegistro: '2026-10-20' }, { id: 'a2', nome: 'Aluno Dois', ultimoRegistro: null }],
  ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 2,
  pastasParaRenovar: [{ pasta: { id: 'p1', titulo: 'Hipertrofia' }, aluno: { id: 'a1', nome: 'Aluno Um' }, fim: '2026-11-03' }],
  alunosSemPastaComPeriodo: 4, alunosSemRegistroTotal: 2, sessoesConcluidas7Dias: 12,
  ...extra,
} as unknown as PainelTreinador);

const contagens = (extra: Partial<ContagensInscricoes> = {}): ContagensInscricoes => ({
  porSituacao: { NOVA: 6, EM_CONTATO: 3, EM_NEGOCIACAO: 2, CONVERTIDA: 1, PERDIDA: 0 },
  abertas: 11, encerradas: 0, todas: 12, retornosAtrasados: 1, retornosHoje: 2, ...extra,
} as unknown as ContagensInscricoes);

const financeiro = (extra: Record<string, unknown> = {}): PainelFinanceiro => ({
  serie: [
    { mes: '2026-09', parcial: false, recebidoCentavos: 500000, previstoCentavos: null, entradasAvulsasCentavos: 20000, saidasAvulsasCentavos: 10000, resultadoCentavos: null },
    { mes: '2026-10', parcial: true, recebidoCentavos: null, previstoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: null },
  ],
  // O cartão do período soma 6 meses: não pode ser lido como "recebido no mês".
  cartoes: { recebidoCentavos: 9_999_900 },
  proximosRecebimentos: { fonte: 'ABERTAS', em7Dias: { valorCentavos: 124060, cobrancas: 4 }, em30Dias: { valorCentavos: 300000, cobrancas: 9 } },
  resultadoDoMes: { rotulo: 'out/2026', mes: '2026-10', recebidoCentavos: 350000, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 0 },
  ...extra,
} as unknown as PainelFinanceiro);

const inadimplentes = (extra: Partial<PaginaInadimplentes> = {}): PaginaInadimplentes => ({ itens: [], total: 2, cobrancas: 3, valorTotalCentavos: 45050, pagina: 0, ...extra });
const recordes = (total = 2): RecordesDaSemana => ({
  de: '2026-10-25', ate: '2026-10-31', total,
  series: [{ alunoId: 'a1', alunoNome: 'Aluno Um', data: '2026-10-30', exercicioId: 'e1', exercicioNome: 'Supino', recordes: [{ tipo: 'MAIOR_CARGA', carga: 70, repeticoes: 8, valor: 70 }] }],
});

const trocaPendente = (alunoId: string, alunoNome: string, extra: Partial<TrocaDeExercicio> = {}) => ({
  alunoId, alunoNome,
  troca: {
    data: '2026-10-30', planoVersaoId: 'v1', sessaoUid: 's1', sessao: 'Treino A', exercicioUid: 'x1',
    principal: { exercicioId: 'e1', nome: 'Supino reto' }, alternativa: { exercicioId: 'e2', nome: 'Supino com halteres' }, series: 3, vistoEm: null, ...extra,
  },
});
const trocas = (total = 4): TrocasPendentes => ({ de: '2026-10-25', ate: '2026-10-31', total, trocas: [trocaPendente('a1', 'Aluno Um')] });

const fontes = (extra: FontesDoPainel = {}): FontesDoPainel => ({
  painel: fontePronta(painel()), interessados: fontePronta(contagens()), recordes: fontePronta(recordes()), trocas: fontePronta(trocas()),
  agenda: fontePronta(null),
  inadimplentes: fontePronta(inadimplentes()), financeiro: fontePronta(financeiro()), ...extra,
});

function bloco(id: BlocoDoPainelId, f: FontesDoPainel = fontes(), ctx = ctxCom(), o: Partial<OpcoesDoBloco> = {}): BlocoDoPainel {
  const b = montarBloco(id, ctx, { ...opcoes(o), fontes: f });
  if (!b) throw new Error(`bloco ${id} não existe`);
  return b;
}
const cartaoDe = (b: BlocoDoPainel, chave: string) => {
  const c = [...b.cartoes, ...(b.linha ? [b.linha] : [])].find((x) => x.chave === chave);
  if (!c) throw new Error(`cartão ${chave} não existe em ${b.id}`);
  return c;
};
const href = (d: { tipo: string; href?: string } | null) => (d && d.tipo === 'endereco' ? d.href : null);

describe('permissões e chaves do /eu decidem quais blocos existem', () => {
  it('com tudo liberado, os 11 blocos existem', () => {
    expect(BLOCOS_DO_PAINEL.filter((id) => blocoDisponivel(id, ctxCom()))).toHaveLength(11);
  });

  it.each<[BlocoDoPainelId, string]>([
    ['atualizacoes', 'ATUALIZACAO_LER'], ['atualizacoes', 'ALUNO_SENSIVEL_LER'], ['interessados', 'INSCRICAO_LER'], ['treinos', 'REGISTRO_LER'],
    ['treinos', 'ALUNO_LER'], ['semRegistro', 'REGISTRO_LER'], ['semRegistro', 'ALUNO_LER'], ['semRegistro', 'PAINEL_VER'], ['pastas', 'TREINO_LER'], ['agenda', 'AGENDA_LER'], ['financeiro', 'FINANCEIRO_LER'], ['recebido', 'FINANCEIRO_LER'],
    ['alunos', 'ALUNO_LER'], ['alunos', 'PAINEL_VER'],
    ['treinando', 'PAINEL_VER'], ['treinando', 'REGISTRO_LER'], ['treinando', 'ALUNO_LER'],
  ])('sem %s faltando %s o bloco some', (id, codigo) => {
    const ctx = ctxCom(TODAS.filter((c) => c !== codigo));
    expect(blocoDisponivel(id, ctx)).toBe(false);
    expect(montarBloco(id, ctx, { ...opcoes(), fontes: fontes() })).toBeNull();
    expect(consultasDoBloco(id, ctx, opcoes())).toEqual([]);
  });

  it('vídeos para validar: só com COMUNIDADE_MODERAR, em âmbar e só com algum esperando', () => {
    const ctx = ctxCom([...TODAS, 'COMUNIDADE_MODERAR']);
    expect(consultasDoBloco('atualizacoes', ctx, opcoes())).toContainEqual(CONSULTA_DA_VALIDACAO);
    expect(consultasDoBloco('atualizacoes', ctxCom(), opcoes())).not.toContainEqual(CONSULTA_DA_VALIDACAO);
    const c = cartaoDe(bloco('atualizacoes', fontes({ validacao: fontePronta({ total: 2, itens: [] }) }), ctx), 'atualizacoes.paraValidar');
    expect(c).toMatchObject({ texto: '2', enfase: 'ambar', falado: 'Vídeos de campeonato para validar: 2', destino: { href: ENDERECO_DA_VALIDACAO } });
    for (const f of [fontes(), fontes({ validacao: fontePronta({ total: 0, itens: [] }) }), fontes({ validacao: { situacao: 'falhou' } })]) {
      expect(bloco('atualizacoes', f, ctx).cartoes).toHaveLength(2);
    }
  });

  it('financeiro desligado na plataforma (/eu) esconde Financeiro e Recebido, mesmo com a permissão', () => {
    const ctx = ctxCom(TODAS, { pagamentosHabilitados: false });
    expect(blocoDisponivel('financeiro', ctx)).toBe(false);
    expect(blocoDisponivel('recebido', ctx)).toBe(false);
    expect(blocoDisponivel('atualizacoes', ctx)).toBe(true);
  });

  it('o Treinando agora some com o "Concluir treino" desligado, não pede consulta do painel e não tem tela própria', () => {
    expect(blocoDisponivel('treinando', ctxCom(TODAS, { retornoHabilitado: false }))).toBe(false);
    expect(consultasDoBloco('treinando', ctxCom(), opcoes())).toEqual([]);
    expect(enderecoDoBloco('treinando', false)).toBeNull();
    expect(bloco('treinando')).toMatchObject({ titulo: 'Treinando agora', carregando: true, falhou: false, cartoes: [] });
  });

  it('o Treinos continua existindo com o "Concluir treino" desligado (só perde dois cartões)', () => {
    expect(blocoDisponivel('treinos', ctxCom(TODAS, { retornoHabilitado: false }))).toBe(true);
  });

  it('atualizações sem permissão não aparecem como "0" vindo do /painel: o bloco some', () => {
    const ctx = ctxCom(TODAS.filter((c) => c !== 'ATUALIZACAO_LER'));
    expect(blocosVisiveis(ctx)).not.toContain('atualizacoes');
  });
});

describe('ordem e escondidos (Editar)', () => {
  it('padrão: a ordem do protótipo e nenhum escondido', () => {
    expect(blocosVisiveis(ctxCom())).toEqual(['semRegistro', 'atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos', 'aniversarios', 'treinando']);
  });

  it('preferência reordena e esconde; bloco sem permissão não entra nem na lista do Editar', () => {
    const pref: PainelDoInicioPreferido = { ordem: ['alunos', 'agenda', ...BLOCOS_DO_PAINEL.filter((b) => b !== 'alunos' && b !== 'agenda')], escondidos: ['agenda'], meus: {} };
    const ctx = ctxCom(TODAS.filter((c) => c !== 'INSCRICAO_LER'));
    expect(blocosVisiveis(ctx, pref)).toEqual(['alunos', 'semRegistro', 'atualizacoes', 'treinos', 'pastas', 'financeiro', 'recebido', 'aniversarios', 'treinando']);
    expect(blocosPermitidos(ctx, pref)).toEqual(['alunos', 'agenda', 'semRegistro', 'atualizacoes', 'treinos', 'pastas', 'financeiro', 'recebido', 'aniversarios', 'treinando']);
    const lista = blocosParaEditar(ctx, pref);
    expect(lista.map((b) => b.id)).not.toContain('interessados');
    // O oculto fica fora da contagem: Subir e Descer andam entre os que aparecem.
    expect(lista.find((b) => b.id === 'agenda')).toMatchObject({ ligado: false, posicao: null, podeSubir: false, podeDescer: false });
    expect(lista[0]).toMatchObject({ id: 'alunos', posicao: 1, total: 9, podeSubir: false, podeDescer: true });
    expect(lista[9]).toMatchObject({ id: 'treinando', posicao: 9, podeSubir: true, podeDescer: false });
    expect(lista.find((b) => b.id === 'agenda')?.tamanho).toBe(2);
  });

  it('tudo escondido: nenhum bloco visível', () => {
    expect(blocosVisiveis(ctxCom(), { ordem: [...BLOCOS_DO_PAINEL], escondidos: [...BLOCOS_DO_PAINEL], meus: {} })).toEqual([]);
  });

  it('mostrar, ocultar, mover e redimensionar não perdem o Todos/Meus nem os tamanhos gravados', () => {
    const pref: PainelDoInicioPreferido = { ...PAINEL_DO_INICIO_PADRAO, meus: { agenda: true }, tamanhos: { treinos: 3 } };
    for (const r of [
      mostrarBloco(pref, 'treinos', false), moverBloco(pref, 'agenda', -1, BLOCOS_DO_PAINEL),
      moverBlocoPara(pref, 'agenda', 0, BLOCOS_DO_PAINEL), redimensionarBloco(pref, 'agenda', 3),
    ]) {
      expect(r.meus).toEqual({ agenda: true });
      expect(r.tamanhos?.treinos).toBe(3);
    }
    expect(PAINEL_DO_INICIO_PADRAO).toEqual({ ordem: [...BLOCOS_DO_PAINEL], escondidos: [], meus: {}, tamanhos: {}, opcoes: { aniversarios: { dias: 7 } } });
  });

  it('mostrarBloco oculta e mostra sem mexer na ordem nem no original; repetir não duplica', () => {
    const a = mostrarBloco(PAINEL_DO_INICIO_PADRAO, 'agenda', false);
    expect(a.escondidos).toEqual(['agenda']);
    expect(a.ordem).toEqual([...BLOCOS_DO_PAINEL]);
    expect(mostrarBloco(a, 'agenda', false).escondidos).toEqual(['agenda']);
    expect(mostrarBloco(a, 'agenda', true).escondidos).toEqual([]);
    expect(mostrarBloco(a, 'xx' as BlocoDoPainelId, true)).toBe(a);
    expect(PAINEL_DO_INICIO_PADRAO.escondidos).toEqual([]);
  });

  it('moverBlocoPara leva o bloco à posição e não tira do lugar o oculto nem o sem permissão', () => {
    const pref = mostrarBloco(PAINEL_DO_INICIO_PADRAO, 'treinos', false);
    const visiveis = BLOCOS_DO_PAINEL.filter((b) => b !== 'treinos' && b !== 'interessados' && b !== 'satisfacao');
    // alunos vai para o topo; interessados (sem permissão, 3º) e treinos (oculto, 4º) ficam onde estavam.
    expect(moverBlocoPara(pref, 'alunos', 0, visiveis).ordem).toEqual(['alunos', 'semRegistro', 'interessados', 'treinos', 'atualizacoes', 'pastas', 'agenda', 'financeiro', 'recebido', 'aniversarios', 'notas', 'satisfacao', 'treinando']);
    expect(moverBlocoPara(pref, 'alunos', 99, visiveis)).toBe(pref);
    expect(moverBlocoPara(pref, 'treinos', 0, visiveis)).toBe(pref);
  });

  it('redimensionarBloco grava o tamanho escolhido e esquece o de fábrica; valor fora de 1 a 3 não muda nada', () => {
    const g = redimensionarBloco(PAINEL_DO_INICIO_PADRAO, 'alunos', 3);
    expect(g.tamanhos).toEqual({ alunos: 3 });
    expect(redimensionarBloco(g, 'alunos', 1).tamanhos).toEqual({});
    expect(redimensionarBloco(g, 'alunos', 4 as never)).toBe(g);
    expect(redimensionarBloco(g, 'alunos', 2.5 as never)).toBe(g);
  });

  it('restaurarPadrao devolve ordem, ocultos, Todos/Meus e tamanhos de fábrica numa cópia nova', () => {
    const r = restaurarPadrao();
    expect(r).toEqual(PAINEL_DO_INICIO_PADRAO);
    r.ordem.reverse();
    r.escondidos.push('agenda');
    expect(PAINEL_DO_INICIO_PADRAO.ordem[0]).toBe('semRegistro');
    expect(PAINEL_DO_INICIO_PADRAO.escondidos).toEqual([]);
  });

  it('moverBloco troca com o vizinho permitido e deixa os não permitidos no lugar', () => {
    const permitidos = BLOCOS_DO_PAINEL.filter((b) => b !== 'interessados' && b !== 'satisfacao');
    // Descer "atualizacoes" passa por cima de "interessados" (não permitido) e cai depois de "treinos".
    const r = moverBloco(PAINEL_DO_INICIO_PADRAO, 'atualizacoes', 1, permitidos);
    expect(r.ordem).toEqual(['semRegistro', 'treinos', 'interessados', 'atualizacoes', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos', 'aniversarios', 'notas', 'satisfacao', 'treinando']);
    expect(moverBloco(PAINEL_DO_INICIO_PADRAO, 'semRegistro', -1, permitidos)).toBe(PAINEL_DO_INICIO_PADRAO);
    expect(moverBloco(PAINEL_DO_INICIO_PADRAO, 'treinando', 1, permitidos)).toBe(PAINEL_DO_INICIO_PADRAO);
  });
});

describe('aniversários como bloco do painel', () => {
  const sem = (c: string) => ctxCom(TODAS.filter((x) => x !== c));

  it('existe só com ALUNO_LER (nem na lista de adicionar sem ela); não precisa do PAINEL_VER e não tem consulta nem cartões', () => {
    expect(blocoDisponivel('aniversarios', ctxCom())).toBe(true);
    expect(blocoDisponivel('aniversarios', sem('ALUNO_LER'))).toBe(false);
    expect(blocoDisponivel('aniversarios', sem('PAINEL_VER'))).toBe(true);
    expect(blocosParaEditar(sem('ALUNO_LER'), PAINEL_DO_INICIO_PADRAO).map((b) => b.id)).not.toContain('aniversarios');
    expect(blocosVisiveis(sem('ALUNO_LER'))).not.toContain('aniversarios');
    expect(consultasDoBloco('aniversarios', ctxCom(), opcoes())).toEqual([]);
  });

  it('o bloco é só a faixa (janela e Todos/Meus) com a situação da consulta própria; a lista é o corpo da tela', () => {
    const b = (f: FontesDoPainel, o: Partial<OpcoesDoBloco> = {}) => montarBloco('aniversarios', ctxCom(), { ...opcoes(o), fontes: f });
    expect(b({ aniversarios: fontePronta([]) })).toMatchObject({
      id: 'aniversarios', titulo: 'Aniversários', periodo: 'Hoje e nos próximos 7 dias', escopo: null, temFiltro: true, cartoes: [], grafico: null, carregando: false, falhou: false,
    });
    expect(b({ aniversarios: fontePronta([]) }, { diasDoAniversario: 0, meus: true })).toMatchObject({ periodo: 'Hoje', escopo: 'Só os meus alunos', meus: true });
    expect(b({})).toMatchObject({ carregando: true, falhou: false });
    expect(b({ aniversarios: FONTE_FALHOU })).toMatchObject({ carregando: false, falhou: true });
    expect(montarBloco('aniversarios', sem('ALUNO_LER'), { ...opcoes(), fontes: {} })).toBeNull();
  });

  it('entra por último (antes das Notas para ver, que vieram depois), visível, médio e com a opção Mostrar aniversários de (7 dias)', () => {
    expect(BLOCOS_DO_PAINEL.slice(-4)).toEqual(['aniversarios', 'notas', 'satisfacao', 'treinando']);
    const ultimo = blocosParaEditar(ctxCom(), PAINEL_DO_INICIO_PADRAO).at(-2);
    expect(ultimo).toMatchObject({ id: 'aniversarios', titulo: 'Aniversários', descricao: 'Quem faz aniversário nos próximos dias.', ligado: true, posicao: 10, total: 11, tamanho: 2, podeSubir: true, podeDescer: true });
    expect(ultimo?.opcoes).toEqual([{
      chave: 'dias', rotulo: 'Mostrar aniversários de', atual: 7,
      valores: [{ valor: 0, rotulo: 'Só hoje' }, { valor: 3, rotulo: '3 dias' }, { valor: 7, rotulo: '7 dias' }, { valor: 15, rotulo: '15 dias' }],
    }]);
    expect(blocosParaEditar(ctxCom(), PAINEL_DO_INICIO_PADRAO).filter((b) => b.opcoes).map((b) => b.id)).toEqual(['aniversarios']);
  });

  it('definirOpcaoDoBloco grava a janela sem mexer no resto nem no original; valor, chave ou bloco inválidos não mudam nada', () => {
    const base: PainelDoInicioPreferido = { ...PAINEL_DO_INICIO_PADRAO, meus: { agenda: true }, tamanhos: { treinos: 3 } };
    const r = definirOpcaoDoBloco(base, 'aniversarios', 'dias', 15);
    expect(diasDoBlocoAniversarios(r)).toBe(15);
    expect(blocosParaEditar(ctxCom(), r).at(-2)?.opcoes?.[0].atual).toBe(15);
    expect(r).toMatchObject({ meus: { agenda: true }, tamanhos: { treinos: 3 }, ordem: base.ordem });
    expect(diasDoBlocoAniversarios(base)).toBe(7);
    // Gravar o padrão também fica explícito (senão o diasAniversario antigo seria migrado de novo).
    expect(definirOpcaoDoBloco(r, 'aniversarios', 'dias', 7).opcoes).toEqual({ aniversarios: { dias: 7 } });
    for (const v of [1, 5, -1, 3.5, NaN]) expect(definirOpcaoDoBloco(base, 'aniversarios', 'dias', v)).toBe(base);
    expect(definirOpcaoDoBloco(base, 'agenda', 'dias', 3)).toBe(base);
    expect(definirOpcaoDoBloco(base, 'aniversarios', 'xis' as never, 3)).toBe(base);
    expect(diasDoBlocoAniversarios({})).toBe(7);
  });

  it('as outras operações preservam a opção; restaurarPadrao a devolve a 7 numa cópia nova', () => {
    const r = definirOpcaoDoBloco(PAINEL_DO_INICIO_PADRAO, 'aniversarios', 'dias', 0);
    for (const x of [mostrarBloco(r, 'agenda', false), moverBloco(r, 'agenda', -1, BLOCOS_DO_PAINEL), moverBlocoPara(r, 'agenda', 0, BLOCOS_DO_PAINEL), redimensionarBloco(r, 'agenda', 3)]) {
      expect(diasDoBlocoAniversarios(x)).toBe(0);
    }
    const p = restaurarPadrao();
    expect(diasDoBlocoAniversarios(p)).toBe(7);
    expect(p).toEqual(PAINEL_DO_INICIO_PADRAO);
    p.opcoes!.aniversarios!.dias = 3;
    expect(diasDoBlocoAniversarios(PAINEL_DO_INICIO_PADRAO)).toBe(7);
  });

  it('mover, ocultar, mostrar e redimensionar o bloco novo respeita as regras de posição', () => {
    // Sem as regras de atenção (o `ctxCom`), as Notas para ver não são permitidas e não contam na posição.
    const semNotas = BLOCOS_DO_PAINEL.filter((b) => b !== 'notas' && b !== 'satisfacao');
    const subiu = moverBloco(PAINEL_DO_INICIO_PADRAO, 'aniversarios', -1, semNotas);
    expect(subiu.ordem.slice(-5)).toEqual(['aniversarios', 'alunos', 'notas', 'satisfacao', 'treinando']);
    expect(moverBloco(PAINEL_DO_INICIO_PADRAO, 'treinando', 1, semNotas)).toBe(PAINEL_DO_INICIO_PADRAO);
    expect(moverBlocoPara(PAINEL_DO_INICIO_PADRAO, 'aniversarios', 0, semNotas).ordem[0]).toBe('aniversarios');
    // Sem ALUNO_LER, 'alunos' e 'aniversarios' ficam no lugar; o resto anda entre si.
    const permitidos = semNotas.filter((b) => b !== 'aniversarios' && b !== 'alunos');
    expect(moverBloco(PAINEL_DO_INICIO_PADRAO, 'treinando', 1, permitidos)).toBe(PAINEL_DO_INICIO_PADRAO);
    const oculto = mostrarBloco(PAINEL_DO_INICIO_PADRAO, 'aniversarios', false);
    expect(blocosVisiveis(ctxCom(), oculto)).not.toContain('aniversarios');
    expect(blocosParaEditar(ctxCom(), oculto).at(-2)).toMatchObject({ id: 'aniversarios', ligado: false, posicao: null });
    expect(blocosVisiveis(ctxCom(), mostrarBloco(oculto, 'aniversarios', true)).at(-2)).toBe('aniversarios');
    expect(redimensionarBloco(PAINEL_DO_INICIO_PADRAO, 'aniversarios', 2)).toEqual(PAINEL_DO_INICIO_PADRAO);
    expect(redimensionarBloco(PAINEL_DO_INICIO_PADRAO, 'aniversarios', 3).tamanhos).toEqual({ aniversarios: 3 });
  });
});

describe('notas para ver como bloco do painel', () => {
  const ctxNotas = (permissoes: readonly string[] = TODAS, extra: Partial<ContextoDoPainel> = {}) => ctxCom(permissoes, { regrasAtencaoHabilitada: true, ...extra });
  const sem = (c: string) => ctxNotas(TODAS.filter((x) => x !== c));

  it('existe com PAINEL_VER, REGISTRO_LER e ALUNO_SENSIVEL_LER, o retorno e as regras de atenção ligados; falta um, some da grade e da edição', () => {
    expect(blocoDisponivel('notas', ctxNotas())).toBe(true);
    for (const c of ['PAINEL_VER', 'REGISTRO_LER', 'ALUNO_SENSIVEL_LER']) {
      expect(blocoDisponivel('notas', sem(c))).toBe(false);
      expect(blocosParaEditar(sem(c), PAINEL_DO_INICIO_PADRAO).map((b) => b.id)).not.toContain('notas');
      expect(consultasDoBloco('notas', sem(c), opcoes())).toEqual([]);
    }
    expect(blocoDisponivel('notas', ctxNotas(TODAS, { retornoHabilitado: false }))).toBe(false);
    expect(blocoDisponivel('notas', ctxNotas(TODAS, { regrasAtencaoHabilitada: false }))).toBe(false);
    expect(blocoDisponivel('notas', ctxCom())).toBe(false);
    expect(montarBloco('notas', ctxCom(), { ...opcoes(), fontes: {} })).toBeNull();
  });

  it('entra por último, visível e médio para quem pode ver; consulta os avisos no escopo do bloco', () => {
    expect(BLOCOS_DO_PAINEL.at(-3)).toBe('notas');
    expect(blocosVisiveis(ctxNotas()).at(-2)).toBe('notas');
    expect(blocosParaEditar(ctxNotas(), PAINEL_DO_INICIO_PADRAO).at(-2)).toMatchObject({
      id: 'notas', titulo: 'Notas para ver', descricao: 'Notas dos alunos nos exercícios que você ainda não abriu.', ligado: true, posicao: 11, total: 12, tamanho: 2,
    });
    expect(consultasDoBloco('notas', ctxNotas(), opcoes({ meus: true }))).toEqual([{ fonte: 'notas', meus: true, dias: 14 }]);
    expect(consultasDoBloco('notas', ctxNotas(), opcoes({ diasDasNotas: 7 }))).toEqual([{ fonte: 'notas', meus: false, dias: 7 }]);
    expect(chaveDaConsulta({ fonte: 'notas', meus: false, dias: 14 })).toBe('notas:todos:14');
  });

  it('o bloco é só a faixa (14 dias e Todos/Meus, sem ícone de abrir) com a situação da consulta; a lista é o corpo da tela', () => {
    const b = (f: FontesDoPainel, o: Partial<OpcoesDoBloco> = {}) => montarBloco('notas', ctxNotas(), { ...opcoes(o), fontes: f });
    expect(b({ notas: fontePronta({ avisos: [], totalParaVer: 0 }) })).toMatchObject({
      id: 'notas', titulo: 'Notas para ver', periodo: 'Últimos 14 dias', escopo: null, temFiltro: true, abrir: null,
      cartoes: [], grafico: null, carregando: false, falhou: false, desativado: false,
    });
    expect(b({ notas: fontePronta({ avisos: [], totalParaVer: 0 }) }, { meus: true })).toMatchObject({ escopo: 'Só os meus alunos', meus: true });
    expect(b({ notas: fontePronta({ avisos: [], totalParaVer: 0 }) })).toMatchObject({ rotuloDoFiltro: 'Filtrar as notas: todos os alunos, últimos 14 dias', filtrosAtivos: 0 });
    // O funil conta o "Só os meus" e o período diferente do padrão.
    expect(b({ notas: fontePronta({ avisos: [], totalParaVer: 0 }) }, { meus: true, diasDasNotas: 1 }))
      .toMatchObject({ periodo: 'Últimas 24 horas', rotuloDoFiltro: 'Filtrar as notas: só os meus alunos, últimas 24 horas', filtrosAtivos: 2 });
    expect(b({})).toMatchObject({ carregando: true, falhou: false });
    expect(b({ notas: FONTE_FALHOU })).toMatchObject({ carregando: false, falhou: true });
    expect(b({ notas: FONTE_DESLIGADA })).toMatchObject({ carregando: false, falhou: false, desativado: true });
    expect(enderecoDoBloco('notas', false)).toBeNull();
  });
});

describe('satisfação como bloco do painel', () => {
  const COM = [...TODAS, 'SATISFACAO_LER'];
  const pronta = (extra: Record<string, unknown> = {}) => fontePronta({ totalRespostas: 7, comAtencao: 2, nps: 40, poucasRespostas: false, ...extra } as never);
  const montar = (f: FontesDoPainel, permissoes: readonly string[] = COM) => montarBloco('satisfacao', ctxCom(permissoes), { ...opcoes(), fontes: f });

  it('entra por último, médio, e só existe com PAINEL_VER e SATISFACAO_LER', () => {
    expect(BLOCOS_DO_PAINEL.at(-2)).toBe('satisfacao');
    expect(blocoDisponivel('satisfacao', ctxCom(COM))).toBe(true);
    expect(blocoDisponivel('satisfacao', ctxCom())).toBe(false);
    expect(blocoDisponivel('satisfacao', ctxCom(COM.filter((c) => c !== 'PAINEL_VER')))).toBe(false);
    expect(blocosParaEditar(ctxCom(COM), PAINEL_DO_INICIO_PADRAO).at(-2)).toMatchObject({
      id: 'satisfacao', titulo: 'Satisfação', descricao: 'Avaliações dos alunos que precisam de atenção.', ligado: true, tamanho: 2,
    });
    expect(montar({}, TODAS)).toBeNull();
  });

  it('consulta os últimos 30 dias da consultoria toda, mesmo com "Meus", numa chave só', () => {
    const esperado = [{ fonte: 'satisfacao', meus: false, de: '2026-10-02', ate: HOJE }];
    expect(consultasDoBloco('satisfacao', ctxCom(COM), opcoes())).toEqual(esperado);
    expect(consultasDoBloco('satisfacao', ctxCom(COM), opcoes({ meus: true }))).toEqual(esperado);
    expect(consultasDoBloco('satisfacao', ctxCom(), opcoes())).toEqual([]);
    expect(chaveDaConsulta(esperado[0] as never)).toBe('satisfacao:2026-10-02:2026-10-31');
  });

  it('dois cartões com os números e o destino já no período e no filtro; sem funil de Todos/Meus', () => {
    const b = montar({ satisfacao: pronta() })!;
    expect(b).toMatchObject({ id: 'satisfacao', titulo: 'Satisfação', periodo: 'Últimos 30 dias', escopo: null, temFiltro: false, carregando: false, falhou: false });
    expect(b.cartoes.map((c) => [c.chave, c.rotulo, c.valor, c.destino])).toEqual([
      ['satisfacao.atencao', 'Precisam de atenção', 2, { tipo: 'endereco', href: '/treinador/satisfacao?periodo=30&filtro=ATENCAO' }],
      ['satisfacao.respostas', 'Respostas', 7, { tipo: 'endereco', href: '/treinador/satisfacao?periodo=30' }],
    ]);
    expect(b.abrir).toBe('/treinador/satisfacao?periodo=30');
    expect(enderecoDoBloco('satisfacao', true)).toBe('/treinador/satisfacao?periodo=30');
    // Meus não muda nada: o painel da pesquisa é da consultoria toda.
    expect(montar({ satisfacao: pronta() })).toEqual(montarBloco('satisfacao', ctxCom(COM), { ...opcoes({ meus: true }), fontes: { satisfacao: pronta() } }));
  });

  it('sem texto livre nem telefone do aluno, e as situações da consulta', () => {
    expect(JSON.stringify(montar({ satisfacao: pronta() }))).not.toMatch(/motivo|relato|telefone/i);
    expect(montar({})).toMatchObject({ carregando: true, falhou: false });
    expect(montar({ satisfacao: FONTE_FALHOU })).toMatchObject({ carregando: false, falhou: true });
  });
});

describe('barra da edição: contagem de alterações e textos', () => {
  const base = PAINEL_DO_INICIO_PADRAO;

  it('sem mexer: nenhuma alteração; rascunho idêntico ou cópia não conta', () => {
    expect(contarAlteracoes(base, base)).toBe(0);
    expect(contarAlteracoes(base, restaurarPadrao())).toBe(0);
  });

  it('mover um bloco é uma alteração, para qualquer distância e sentido; mover dois são duas', () => {
    expect(contarAlteracoes(base, moverBloco(base, 'agenda', -1, BLOCOS_DO_PAINEL))).toBe(1);
    expect(contarAlteracoes(base, moverBlocoPara(base, 'alunos', 0, BLOCOS_DO_PAINEL))).toBe(1);
    expect(contarAlteracoes(base, moverBlocoPara(base, 'atualizacoes', 8, BLOCOS_DO_PAINEL))).toBe(1);
    const duas = moverBlocoPara(moverBlocoPara(base, 'alunos', 0, BLOCOS_DO_PAINEL), 'treinos', 8, BLOCOS_DO_PAINEL);
    expect(contarAlteracoes(base, duas)).toBe(2);
  });

  it('desfazer volta a zero; ocultar, tamanho e opção contam uma cada, pelo valor que vale', () => {
    const subiu = moverBloco(base, 'agenda', -1, BLOCOS_DO_PAINEL);
    expect(contarAlteracoes(base, moverBloco(subiu, 'agenda', 1, BLOCOS_DO_PAINEL))).toBe(0);
    expect(contarAlteracoes(base, mostrarBloco(base, 'agenda', false))).toBe(1);
    expect(contarAlteracoes(mostrarBloco(base, 'agenda', false), mostrarBloco(base, 'agenda', true))).toBe(1);
    expect(contarAlteracoes(base, redimensionarBloco(base, 'agenda', 3))).toBe(1);
    // Tamanho gravado igual ao de fábrica não é alteração.
    expect(contarAlteracoes(base, { ...base, tamanhos: { agenda: 2 } })).toBe(0);
    expect(contarAlteracoes(base, definirOpcaoDoBloco(base, 'aniversarios', 'dias', 3))).toBe(1);
    expect(contarAlteracoes(base, definirOpcaoDoBloco(base, 'aniversarios', 'dias', 7))).toBe(0);
    expect(contarAlteracoes({ ordem: base.ordem, escondidos: [], meus: {} }, base)).toBe(0);
    // Todos/Meus gravado também conta (o Restaurar padrão o limpa; sem isto o Salvar não gravaria nada).
    expect(contarAlteracoes({ ...base, meus: { agenda: true, treinos: false } }, restaurarPadrao())).toBe(2);
  });

  it('soma tudo: ocultar + mover + tamanho + opção = 4; restaurar zera o que sobra', () => {
    let r = mostrarBloco(base, 'treinos', false);
    r = moverBlocoPara(r, 'alunos', 0, BLOCOS_DO_PAINEL);
    r = redimensionarBloco(r, 'agenda', 1);
    r = definirOpcaoDoBloco(r, 'aniversarios', 'dias', 0);
    expect(contarAlteracoes(base, r)).toBe(4);
    expect(contarAlteracoes(r, base)).toBe(4);
    expect(contarAlteracoes(base, restaurarPadrao())).toBe(0);
  });

  it('textos da barra e do anúncio de posição', () => {
    expect(textoDaBarra(0)).toBe('Nenhuma alteração ainda');
    expect(textoDaBarra(1)).toBe('1 alteração');
    expect(textoDaBarra(3)).toBe('3 alterações');
    expect(textoDaPosicao('Agenda', 3, 8)).toBe('Agenda, posição 3 de 8');
  });
});

describe('fonteDaConsulta', () => {
  it('dados viram pronta; 503 RETORNO_INDISPONIVEL vira desligada; outro erro vira falhou', () => {
    expect(fonteDaConsulta({ dados: { a: 1 } })).toEqual(fontePronta({ a: 1 }));
    expect(fonteDaConsulta({ erro: new ErroApi(503, 'RETORNO_INDISPONIVEL', 'x') })).toEqual(FONTE_DESLIGADA);
    expect(fonteDaConsulta({ erro: new ErroApi(503, 'FINANCEIRO_INDISPONIVEL', 'x') })).toEqual(FONTE_DESLIGADA);
    expect(fonteDaConsulta({ erro: new ErroApi(503, 'RECEBIMENTO_ONLINE_INDISPONIVEL', 'x') })).toEqual(FONTE_DESLIGADA);
    expect(fonteDaConsulta({ erro: new ErroApi(500, 'FINANCEIRO_INDISPONIVEL', 'x') })).toEqual(FONTE_FALHOU);
    expect(fonteDaConsulta({ erro: new ErroApi(500, 'ERRO', 'x') })).toEqual(FONTE_FALHOU);
    expect(fonteDaConsulta({ erro: new Error('rede') })).toEqual(FONTE_FALHOU);
  });

  it('sem dados: carregando enquanto carrega, falhou se a consulta veio nula', () => {
    expect(fonteDaConsulta({ dados: undefined, carregando: true })).toEqual(FONTE_CARREGANDO);
    expect(fonteDaConsulta({ dados: null, carregando: false })).toEqual(FONTE_FALHOU);
    expect(fonteDaConsulta({ dados: undefined, carregando: false })).toEqual(FONTE_FALHOU);
  });

  it('recarregar a mesma consulta mantém os dados como prontos', () => {
    expect(fonteDaConsulta({ dados: { a: 1 }, carregando: true })).toEqual(fontePronta({ a: 1 }));
  });
});

describe('listaDaFolha', () => {
  const lista = { id: 'semRegistro' as const, titulo: 't', escopo: null, total: 1, resumo: '1 aluno.', vazio: null, itens: [] };
  const montar = (n: number) => (n > 0 ? lista : null);

  it('carregando não é falha; falha e dado que não monta a lista são falha', () => {
    expect(listaDaFolha(FONTE_CARREGANDO, montar)).toEqual({ situacao: 'carregando', dados: null });
    expect(listaDaFolha(FONTE_FALHOU, montar)).toEqual({ situacao: 'falhou', dados: null });
    expect(listaDaFolha(FONTE_DESLIGADA, montar)).toEqual({ situacao: 'falhou', dados: null });
    expect(listaDaFolha(fontePronta(0), montar)).toEqual({ situacao: 'falhou', dados: null });
    expect(listaDaFolha(fontePronta(3), montar)).toEqual({ situacao: 'pronta', dados: lista });
  });
});

describe('Atualizações', () => {
  it('cartões, cores, números e destinos com meus=true quando o bloco está em Meus', () => {
    const b = bloco('atualizacoes');
    expect(b.cartoes.map((c) => c.texto)).toEqual(['3', '2']);
    expect(cartaoDe(b, 'atualizacoes.paraRevisar').enfase).toBe('ambar');
    expect(cartaoDe(b, 'atualizacoes.atrasadas').enfase).toBe('vermelho');
    expect(href(cartaoDe(b, 'atualizacoes.paraRevisar').destino)).toBe('/treinador/atualizacoes?situacao=PARA_REVISAR');
    expect(b.meus).toBe(false);
    expect(b.escopo).toBeNull();

    const m = bloco('atualizacoes', fontes(), ctxCom(), { meus: true });
    expect(href(cartaoDe(m, 'atualizacoes.atrasadas').destino)).toBe('/treinador/atualizacoes?situacao=ATRASADAS&meus=true');
    expect(href(m.linha?.destino ?? null)).toBe('/treinador/atualizacoes?situacao=PROXIMAS&meus=true');
    expect(m.abrir).toBe('/treinador/atualizacoes?meus=true');
    expect(m.escopo).toBe('Só os meus alunos');
  });

  it('a linha "Nos próximos 7 dias" leva o azul de indicador (data próxima não é alerta)', () => {
    const b = bloco('atualizacoes');
    expect(b.linha).toMatchObject({ rotulo: 'Nos próximos 7 dias', texto: '5', enfase: 'azul', estado: 'valor' });
    expect(b.linha?.falado).toBe('Atualizações nos próximos 7 dias: 5');
  });

  it('zero fica cinza, mas continua número', () => {
    const b = bloco('atualizacoes', fontes({ painel: fontePronta(painel({ atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 0 })) }));
    expect(cartaoDe(b, 'atualizacoes.atrasadas')).toMatchObject({ texto: '0', enfase: 'zero', estado: 'valor', valor: 0 });
    expect(cartaoDe(b, 'atualizacoes.paraRevisar').enfase).toBe('zero');
  });

  it('/painel falhou: todos os cartões "Não carregou" (nunca 0) e o bloco avisa que falhou', () => {
    const b = bloco('atualizacoes', fontes({ painel: FONTE_FALHOU }));
    for (const c of [...b.cartoes, b.linha!]) expect(c).toMatchObject({ estado: 'naoCarregou', texto: 'Não carregou', valor: null, enfase: 'indisponivel' });
    expect(b.falhou).toBe(true);
    expect(cartaoDe(b, 'atualizacoes.atrasadas').falado).toBe('Atualizações atrasadas: não carregou');
  });

  it('campo ausente numa resposta ok é "Não carregou" (falha), não 0', () => {
    const b = bloco('atualizacoes', fontes({ painel: fontePronta(painel({ atualizacoesAtrasadas: undefined as unknown as number })) }));
    expect(cartaoDe(b, 'atualizacoes.atrasadas').estado).toBe('naoCarregou');
    expect(cartaoDe(b, 'atualizacoes.paraRevisar').estado).toBe('valor');
    expect(b.falhou).toBe(false);
  });

  it('nulo de permissão nas contagens de atualização: "Sem permissão", neutro, sem número, sem abrir lista nem "Atualizar"', () => {
    const nulas = { atualizacoesParaRevisar: null, atualizacoesAtrasadas: null, atualizacoesAvisaramAtraso: null, atualizacoesProximas: null };
    const b = bloco('atualizacoes', fontes({ painel: fontePronta(painel(nulas)) }));
    for (const c of [...b.cartoes, b.linha!]) {
      expect(c).toMatchObject({ estado: 'semPermissao', texto: 'Sem permissão', valor: null, enfase: 'indisponivel', destino: null });
    }
    expect(cartaoDe(b, 'atualizacoes.atrasadas').falado).toBe('Atualizações atrasadas: sem permissão');
    expect(b.falhou).toBe(false);
    expect(b.carregando).toBe(false);
  });

  it('com as quatro contagens nulas e outras em zero, só o nulo diz "Sem permissão"; zero segue número', () => {
    const b = bloco('atualizacoes', fontes({ painel: fontePronta(painel({ atualizacoesParaRevisar: 0, atualizacoesAtrasadas: null })) }));
    expect(cartaoDe(b, 'atualizacoes.paraRevisar')).toMatchObject({ estado: 'valor', texto: '0', enfase: 'zero' });
    expect(cartaoDe(b, 'atualizacoes.atrasadas').estado).toBe('semPermissao');
  });

  it('o bloco Atualizações exige as duas permissões', () => {
    const base = { pagamentosHabilitados: false, retornoHabilitado: false };
    const com = (...codigos: string[]) => ({ ...base, pode: (c: string) => codigos.includes(c) });
    expect(blocoDisponivel('atualizacoes', com('PAINEL_VER', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'))).toBe(true);
    expect(blocoDisponivel('atualizacoes', com('PAINEL_VER', 'ATUALIZACAO_LER'))).toBe(false);
    expect(blocoDisponivel('atualizacoes', com('PAINEL_VER', 'ALUNO_SENSIVEL_LER'))).toBe(false);
  });

  it('carregando: cartões em "…", sem tom de alerta', () => {
    const b = bloco('atualizacoes', fontes({ painel: FONTE_CARREGANDO }));
    expect(b.carregando).toBe(true);
    expect(b.cartoes[0]).toMatchObject({ estado: 'carregando', texto: '…', enfase: 'indisponivel', valor: null });
  });
});

describe('Interessados', () => {
  it('Novos, Retornos e Em contato ou negociação, com os filtros certos e meus=true', () => {
    const b = bloco('interessados');
    expect(b.cartoes.map((c) => c.texto)).toEqual(['6', '3', '5']);
    expect(href(cartaoDe(b, 'interessados.novos').destino)).toBe('/treinador/interessados?situacao=NOVA');
    expect(href(cartaoDe(b, 'interessados.retornos').destino)).toBe('/treinador/interessados?retornos=ATE_HOJE');
    expect(href(cartaoDe(b, 'interessados.contato').destino)).toBe('/treinador/interessados?visao=kanban&etapas=EM_CONTATO,EM_NEGOCIACAO');
    expect(cartaoDe(b, 'interessados.contato').largo).toBe(true);

    const m = bloco('interessados', fontes(), ctxCom(), { meus: true });
    expect(href(cartaoDe(m, 'interessados.novos').destino)).toBe('/treinador/interessados?situacao=NOVA&meus=true');
    expect(href(cartaoDe(m, 'interessados.retornos').destino)).toBe('/treinador/interessados?retornos=ATE_HOJE&meus=true');
    expect(href(cartaoDe(m, 'interessados.contato').destino)).toBe('/treinador/interessados?visao=kanban&etapas=EM_CONTATO,EM_NEGOCIACAO&meus=true');
  });

  it('retornos: soma atrasados e de hoje, vermelho se houver atrasado, âmbar só de hoje; o leitor de tela diz a quebra', () => {
    const b = bloco('interessados');
    const r = cartaoDe(b, 'interessados.retornos');
    expect(r).toMatchObject({ texto: '3', enfase: 'vermelho' });
    expect(r.detalhe).toBe('1 atrasado · 2 para hoje');
    expect(r.falado).toContain('1 atrasado e 2 de hoje');
    const hoje = bloco('interessados', fontes({ interessados: fontePronta(contagens({ retornosAtrasados: 0, retornosHoje: 2 })) }));
    expect(cartaoDe(hoje, 'interessados.retornos').enfase).toBe('ambar');
    const zero = bloco('interessados', fontes({ interessados: fontePronta(contagens({ retornosAtrasados: 0, retornosHoje: 0 })) }));
    expect(cartaoDe(zero, 'interessados.retornos')).toMatchObject({ texto: '0', enfase: 'zero' });
  });

  it('consulta falhou: "Não carregou" nos três; a soma nunca esconde um null', () => {
    const b = bloco('interessados', fontes({ interessados: FONTE_FALHOU }));
    expect(b.cartoes.every((c) => c.estado === 'naoCarregou')).toBe(true);
    const parcial = bloco('interessados', fontes({ interessados: fontePronta(contagens({ porSituacao: { NOVA: 1, EM_CONTATO: 2 } as never })) }));
    expect(cartaoDe(parcial, 'interessados.contato').estado).toBe('naoCarregou');
    expect(cartaoDe(parcial, 'interessados.novos').texto).toBe('1');
  });
});

describe('Treinos', () => {
  it('com o retorno ligado: Concluídos e Recordes lado a lado; Trocas para ver e Sem registro deitados (Últimos 7 dias)', () => {
    const b = bloco('treinos');
    expect(b.periodo).toBe('Últimos 7 dias');
    expect(b.cartoes.map((c) => c.chave)).toEqual(['treinos.concluidos', 'treinos.recordes', 'treinos.trocas', 'treinos.semRegistro']);
    expect(b.cartoes.map((c) => c.texto)).toEqual(['12', '2', '4', '2']);
    expect(b.cartoes.map((c) => c.largo)).toEqual([false, false, true, true]);
    expect(cartaoDe(b, 'treinos.trocas')).toMatchObject({ enfase: 'ambar', rotulo: 'Trocas para ver', destino: { tipo: 'folha', folha: 'trocas' } });
    expect(cartaoDe(b, 'treinos.concluidos')).toMatchObject({ enfase: 'verde' });
    expect(cartaoDe(b, 'treinos.recordes')).toMatchObject({ enfase: 'violeta' });
    expect(cartaoDe(b, 'treinos.semRegistro')).toMatchObject({ enfase: 'ambar', rotulo: 'Sem registro há 7 dias' });
    expect(cartaoDe(b, 'treinos.recordes').destino).toEqual({ tipo: 'folha', folha: 'recordes' });
    expect(cartaoDe(b, 'treinos.semRegistro').destino).toEqual({ tipo: 'endereco', href: '/treinador/sem-registro?meus=false' });
    // Meus/Todos explícito: quem não tem acesso total abriria a lista nos seus sem o meus=false.
    // Frente 5: "Concluídos" abre a lista dos treinos concluídos (antes, a lista de alunos), com o escopo do bloco.
    expect(href(cartaoDe(b, 'treinos.concluidos').destino)).toBe('/treinador/treinos-concluidos?meus=false');
    // A lista saiu do Treinos (14/12): o cartão é o atalho para a tela Sem registro, não abre lista aqui.
    expect(cartaoDe(b, 'treinos.semRegistro').falado).not.toMatch(/Abre a lista$/);
  });

  it('o rótulo de "Sem registro" segue a preferência de dias', () => {
    expect(cartaoDe(bloco('treinos', fontes(), ctxCom(), { dias: 14 }), 'treinos.semRegistro').rotulo).toBe('Sem registro há 14 dias');
  });

  it('retornoHabilitado falso (chave do /eu): Concluídos e Recordes SOMEM, ficam Trocas e Sem registro, com a nota', () => {
    const b = bloco('treinos', fontes(), ctxCom(TODAS, { retornoHabilitado: false }));
    expect(b.cartoes.map((c) => c.chave)).toEqual(['treinos.trocas', 'treinos.semRegistro']);
    expect(b.periodo).toBeNull();
    expect(b.nota).toMatch(/Concluir treino/);
    expect(b.cartoes.map((c) => c.largo)).toEqual([true, true]);
    expect(consultasDoBloco('treinos', ctxCom(TODAS, { retornoHabilitado: false }), opcoes()).map((c) => c.fonte)).toEqual(['painel', 'trocas']);
  });

  it('/recordes/semana com 503 (desligada): os cartões do retorno somem, não viram "Não carregou"', () => {
    const b = bloco('treinos', fontes({ recordes: FONTE_DESLIGADA }));
    expect(b.cartoes.map((c) => c.chave)).toEqual(['treinos.trocas', 'treinos.semRegistro']);
    expect(b.cartoes.some((c) => c.estado === 'naoCarregou')).toBe(false);
  });

  it('visível mas a consulta falhou: "Não carregou" (caso b), e zero de verdade fica cinza', () => {
    const b = bloco('treinos', fontes({ recordes: FONTE_FALHOU, painel: fontePronta(painel({ sessoesConcluidas7Dias: null, alunosSemRegistroTotal: 0 })) }));
    expect(cartaoDe(b, 'treinos.recordes')).toMatchObject({ estado: 'naoCarregou', texto: 'Não carregou' });
    expect(cartaoDe(b, 'treinos.concluidos')).toMatchObject({ estado: 'naoCarregou', valor: null });
    expect(cartaoDe(b, 'treinos.semRegistro')).toMatchObject({ estado: 'valor', texto: '0', enfase: 'zero' });
    expect(cartaoDe(b, 'treinos.recordes').destino).toBeNull();
  });

  it('trocas: a consulta segue o Meus do bloco; falhou = "Não carregou" sem abrir a Folha', () => {
    expect(consultasDoBloco('treinos', ctxCom(), opcoes({ meus: true })).find((c) => c.fonte === 'trocas')).toEqual({ fonte: 'trocas', meus: true });
    expect(chaveDaConsulta({ fonte: 'trocas', meus: true })).toBe('trocas:meus');
    const b = bloco('treinos', fontes({ trocas: FONTE_FALHOU }));
    expect(cartaoDe(b, 'treinos.trocas')).toMatchObject({ estado: 'naoCarregou', destino: null });
  });

  it('Folha das trocas: nome do aluno, a troca, sessão · quando · séries, e a ficha aberta na seção das trocas', () => {
    const f = folhaTrocas(trocas(57), { meus: true, hoje: '2026-10-31' });
    expect(f).toMatchObject({ id: 'trocas', titulo: 'Trocas para ver', escopo: 'Só os meus alunos', total: 57, resumo: 'Mostrando 1 de 57 trocas.' });
    expect(f.itens[0]).toMatchObject({
      nome: 'Aluno Um', descricao: 'Trocou Supino reto por Supino com halteres (só hoje)', detalhes: ['Treino A · ontem · 3 séries'],
      href: '/treinador/alunos/a1?aba=acompanhamento&secao=trocas',
    });
    expect(f.itens[0].falado).toMatch(/^Aluno Um, Trocou Supino reto por Supino com halteres \(só hoje\), .*Abrir a ficha$/);
    // A mesma troca em duas versões do plano não repete a chave.
    const duas = folhaTrocas({ total: 2, trocas: [trocaPendente('a1', 'Aluno Um'), trocaPendente('a1', 'Aluno Um', { planoVersaoId: 'v2' })] }, { meus: false, hoje: '2026-10-31' });
    expect(new Set(duas.itens.map((i) => i.chave)).size).toBe(2);
    expect(folhaTrocas({ total: 0, trocas: [] }, { meus: false, hoje: '2026-10-31' })).toMatchObject({ resumo: null, vazio: 'Nenhuma troca para ver nos últimos 7 dias.' });
  });
});

describe('Pastas', () => {
  it('A renovar em 7 dias (Folha) e Sem pasta com período (lista de alunos), com meus=true', () => {
    const b = bloco('pastas', fontes(), ctxCom(), { meus: true });
    expect(b.cartoes.map((c) => c.texto)).toEqual(['2', '4']);
    expect(cartaoDe(b, 'pastas.aRenovar')).toMatchObject({ enfase: 'ambar', destino: { tipo: 'folha', folha: 'pastasARenovar' } });
    expect(cartaoDe(b, 'pastas.semPasta').enfase).toBe('neutro');
    expect(href(cartaoDe(b, 'pastas.semPasta').destino)).toBe('/treinador/alunos?atualizacao=SEM_PASTA&acesso=COM&meus=true');
  });

  it('sem ver atualizações, "Sem pasta com período" abre a lista sem o filtro (que daria 403)', () => {
    const b = bloco('pastas', fontes(), ctxCom(TODAS.filter((c) => c !== 'ATUALIZACAO_LER')), { meus: false });
    expect(href(cartaoDe(b, 'pastas.semPasta').destino)).toBe('/treinador/alunos?acesso=COM&meus=false');
  });

  it('campo nulo (sem permissão de leitura na API) é "Não carregou", não 0', () => {
    const b = bloco('pastas', fontes({ painel: fontePronta(painel({ pastasARenovar: null, alunosSemPastaComPeriodo: null })) }));
    expect(b.cartoes.every((c) => c.estado === 'naoCarregou')).toBe(true);
    expect(cartaoDe(b, 'pastas.aRenovar').destino).toBeNull();
  });
});

describe('Agenda', () => {
  it('nas vagas, só as contagens do resumo: a mesma consulta do Financeiro, e só o que a pessoa pode ver', () => {
    const chaves = (id: BlocoDoPainelId, ctx = ctxCom()) => consultasDoBloco(id, ctx, opcoes()).map(chaveDaConsulta);
    expect(chaves('agenda')).toEqual([chaves('financeiro')[0]]);
    expect(consultasDoBloco('agenda', ctxCom(TODAS.filter((c) => c !== 'FINANCEIRO_LER')), opcoes())).toEqual([]);
    expect(consultasDoBloco('agenda', ctxCom(['AGENDA_LER']), opcoes())).toEqual([]);
  });

  it('sem cartões: o calendário e a lista são o corpo próprio do bloco (consultas da tela)', () => {
    const b = bloco('agenda');
    expect(b).toMatchObject({ cartoes: [], linha: null, periodo: null, carregando: false, falhou: false, abrir: '/treinador/agenda?visao=semana' });
    expect(bloco('agenda', fontes({ agenda: FONTE_CARREGANDO })).carregando).toBe(true);
  });

  it('o funil abre o filtro: diz o que vale e conta os filtros (Meus e cada agenda escondida)', () => {
    const todos = bloco('agenda');
    expect(todos).toMatchObject({ rotuloDoFiltro: 'Filtrar a agenda: compromissos de todos', filtrosAtivos: 0, escopo: null });
    const meus = bloco('agenda', fontes(), ctxCom(), { meus: true, agendasEscondidas: 2 });
    expect(meus).toMatchObject({ rotuloDoFiltro: 'Filtrar a agenda: só os meus compromissos, 2 agendas escondidas', filtrosAtivos: 3, abrir: '/treinador/agenda?visao=semana&meus=true' });
    expect(bloco('agenda', fontes(), ctxCom(), { agendasEscondidas: 1 }).filtrosAtivos).toBe(1);
  });
});

describe('Financeiro', () => {
  it('Vencidas, Vencendo em 7 dias e Recebido no mês: cores, texto sem centavos e valor completo para o leitor de tela', () => {
    const b = bloco('financeiro');
    const v = cartaoDe(b, 'financeiro.vencidas');
    // 2 alunos com 3 cobranças vencidas: o cartão conta cobranças (`cobrancas`), como o painel do Financeiro.
    expect(v).toMatchObject({ texto: 'R$\u00a0451', enfase: 'vermelho', moeda: true, detalhe: '3 cobranças', estado: 'valor' });
    expect(v.falado).toContain('R$\u00a0450,50');
    expect(v.falado).toContain('3 cobranças');
    const c = cartaoDe(b, 'financeiro.vencendo');
    expect(c).toMatchObject({ texto: 'R$\u00a01.241', enfase: 'ambar', detalhe: '4 cobranças' });
    expect(c.falado).toContain('R$\u00a01.240,60');
    expect(cartaoDe(b, 'financeiro.recebido')).toMatchObject({ texto: 'R$\u00a03.500', enfase: 'verde', largo: true, rotulo: 'Recebido no mês (bruto)' });
  });

  it('Recebido no mês vem do resultadoDoMes, nunca do cartão do período de 6 meses', () => {
    const b = bloco('financeiro');
    expect(cartaoDe(b, 'financeiro.recebido').valor).toBe(350000);
    expect(JSON.stringify(b)).not.toContain('99.999');
  });

  it('destinos: Vencidas, Vencendo e Recebido; meus=true em Meus', () => {
    const t = bloco('financeiro');
    expect(href(cartaoDe(t, 'financeiro.vencidas').destino)).toBe('/treinador/financeiro?aba=cobrancas&situacao=VENCIDA');
    expect(href(cartaoDe(t, 'financeiro.vencendo').destino)).toBe('/treinador/financeiro?aba=cobrancas&situacao=A_VENCER&vencimento=PROXIMOS_7_DIAS');
    const m = bloco('financeiro', fontes(), ctxCom(), { meus: true });
    expect(href(cartaoDe(m, 'financeiro.vencidas').destino)).toBe('/treinador/financeiro?aba=cobrancas&situacao=VENCIDA&meus=true');
    expect(href(cartaoDe(m, 'financeiro.vencendo').destino)).toBe('/treinador/financeiro?aba=cobrancas&situacao=A_VENCER&vencimento=PROXIMOS_7_DIAS&meus=true');
    expect(href(cartaoDe(m, 'financeiro.recebido').destino)).toContain('meus=true');
  });

  it('consulta válida e vazia (a API manda 0 com 0 cobranças) é zero em cinza, não "Não carregou"', () => {
    const b = bloco('financeiro', fontes({
      inadimplentes: fontePronta(inadimplentes({ total: 0, cobrancas: 0, valorTotalCentavos: 0 })),
      financeiro: fontePronta(financeiro({ proximosRecebimentos: { fonte: 'ABERTAS', em7Dias: { valorCentavos: 0, cobrancas: 0 }, em30Dias: { valorCentavos: 0, cobrancas: 0 } } })),
    }));
    expect(cartaoDe(b, 'financeiro.vencidas')).toMatchObject({ estado: 'valor', texto: 'R$\u00a00', enfase: 'zero', detalhe: null });
    expect(cartaoDe(b, 'financeiro.vencendo')).toMatchObject({ estado: 'valor', texto: 'R$\u00a00', enfase: 'zero' });
  });

  it('valor nulo é sem dado ("Não carregou"), mesmo com 0 cobranças: o app não converte nulo em zero', () => {
    const b = bloco('financeiro', fontes({
      inadimplentes: fontePronta(inadimplentes({ total: 0, cobrancas: 0, valorTotalCentavos: null })),
      financeiro: fontePronta(financeiro({ proximosRecebimentos: { fonte: 'ABERTAS', em7Dias: { valorCentavos: null, cobrancas: 0 }, em30Dias: { valorCentavos: null, cobrancas: 0 } } })),
    }));
    expect(cartaoDe(b, 'financeiro.vencidas')).toMatchObject({ estado: 'naoCarregou', valor: null });
    expect(cartaoDe(b, 'financeiro.vencendo')).toMatchObject({ estado: 'naoCarregou', valor: null });
  });

  it('o bloco diz que vencidas e vencendo só contam as cobranças já geradas', () => {
    expect(bloco('financeiro').nota).toBe('Vencidas e vencendo consideram só as cobranças já geradas.');
  });

  it('histórico parcial (25/11): o Início não traz ressalva em bloco nenhum nem nas notas do gráfico, e nenhum valor muda', () => {
    const parcial = fontes({ financeiro: fontePronta(financeiro({ historicoFinanceiroParcial: true })) });
    const normal = fontes({ financeiro: fontePronta(financeiro()) });
    for (const id of ['financeiro', 'recebido'] as const) {
      expect(bloco(id, parcial)).not.toHaveProperty('ressalva');
      expect(bloco(id, parcial)).toEqual(bloco(id, normal));
    }
    expect(bloco('financeiro', parcial).nota).toBe('Vencidas e vencendo consideram só as cobranças já geradas.');
    const recebido = bloco('recebido', parcial);
    expect(recebido.grafico?.tipo === 'barras' && recebido.grafico.notas.some((n) => n.includes('limpeza anterior'))).toBe(false);
  });

  it('financeiro desligado na plataforma (503): "Recurso desativado", distinto de zero, de "Não carregou" e de "Sem permissão"', () => {
    const b = bloco('financeiro', fontes({ financeiro: FONTE_DESLIGADA, inadimplentes: FONTE_DESLIGADA }));
    for (const chave of ['financeiro.vencidas', 'financeiro.vencendo', 'financeiro.recebido']) {
      expect(cartaoDe(b, chave)).toMatchObject({ estado: 'desativado', texto: 'Recurso desativado', valor: null, destino: null, enfase: 'indisponivel' });
      expect(cartaoDe(b, chave).falado).toContain('recurso desativado');
    }
    // Não pede "Atualizar" (repetir não liga o recurso) e não traz a nota de cobranças geradas.
    expect(b).toMatchObject({ falhou: false, nota: null });
    const r = bloco('recebido', fontes({ financeiro: FONTE_DESLIGADA }));
    expect(r).toMatchObject({ desativado: true, falhou: false, grafico: null });
    expect(bloco('recebido').desativado).toBe(false);
  });

  it('há cobranças mas o valor veio nulo: "Não carregou", nunca R$ 0', () => {
    const b = bloco('financeiro', fontes({ inadimplentes: fontePronta(inadimplentes({ total: 2, cobrancas: 2, valorTotalCentavos: null })) }));
    expect(cartaoDe(b, 'financeiro.vencidas')).toMatchObject({ estado: 'naoCarregou', valor: null });
  });

  // 13/11: a API manda 0 na consulta válida e vazia; nulo é sem dado e o cartão diz "Não carregou" (nunca zero inventado).
  it('recebido do mês nulo ou sem o resultado do mês: "Não carregou"', () => {
    const b = bloco('financeiro', fontes({ financeiro: fontePronta(financeiro({ resultadoDoMes: { rotulo: 'out/2026', mes: '2026-10', recebidoCentavos: null } })) }));
    expect(cartaoDe(b, 'financeiro.recebido')).toMatchObject({ estado: 'naoCarregou', valor: null, enfase: 'indisponivel' });
    const semResultado = bloco('financeiro', fontes({ financeiro: fontePronta(financeiro({ resultadoDoMes: undefined })) }));
    expect(cartaoDe(semResultado, 'financeiro.recebido')).toMatchObject({ estado: 'naoCarregou', valor: null, enfase: 'indisponivel' });
  });

  it('recebido igual a zero de verdade fica cinza', () => {
    const b = bloco('financeiro', fontes({ financeiro: fontePronta(financeiro({ resultadoDoMes: { rotulo: 'out/2026', mes: '2026-10', recebidoCentavos: 0 } })) }));
    expect(cartaoDe(b, 'financeiro.recebido')).toMatchObject({ estado: 'valor', texto: 'R$\u00a00', enfase: 'zero' });
  });

  it('consultas falharam: Vencidas e Vencendo "Não carregou" (caso b)', () => {
    const b = bloco('financeiro', fontes({ inadimplentes: FONTE_FALHOU, financeiro: FONTE_FALHOU }));
    expect(b.cartoes.every((c) => c.estado === 'naoCarregou')).toBe(true);
    expect(b.falhou).toBe(true);
  });

  it('sem ALUNO_LER o cartão Vencidas some (a API pede a permissão), os outros ficam', () => {
    const ctx = ctxCom(TODAS.filter((c) => c !== 'ALUNO_LER'));
    const b = bloco('financeiro', fontes(), ctx);
    expect(b.cartoes.map((c) => c.chave)).toEqual(['financeiro.vencendo', 'financeiro.recebido']);
    expect(consultasDoBloco('financeiro', ctx, opcoes()).map((c) => c.fonte)).toEqual(['financeiro']);
  });

  it('consultas: Financeiro e Recebido compartilham a mesma chamada de 6 meses', () => {
    const f = consultasDoBloco('financeiro', ctxCom(), opcoes())[0];
    const r = consultasDoBloco('recebido', ctxCom(), opcoes())[0];
    expect(chaveDaConsulta(f)).toBe(chaveDaConsulta(r));
    expect(f).toMatchObject({ fonte: 'financeiro', ...periodoDoFinanceiroNoPainel(HOJE) });
    expect(periodoDoFinanceiroNoPainel(HOJE).ate >= HOJE.slice(0, 7)).toBe(true);
  });
});

describe('reaisSemCentavos', () => {
  it('arredonda, separa milhar com ponto e trata zero e negativo', () => {
    expect(reaisSemCentavos(0)).toBe('R$\u00a00');
    expect(reaisSemCentavos(124060)).toBe('R$\u00a01.241');
    expect(reaisSemCentavos(99)).toBe('R$\u00a01');
    expect(reaisSemCentavos(49)).toBe('R$\u00a00');
    expect(reaisSemCentavos(123456789)).toBe('R$\u00a01.234.568');
    expect(reaisSemCentavos(-250000)).toBe('-R$\u00a02.500');
  });
});

describe('Recebido e lançamentos (barras)', () => {
  it('uma barra por mês, rótulos de mês, parcial marcado, recebido sem dado como "—" e lançamento sem lançamento como 0', () => {
    const b = bloco('recebido');
    const g = b.grafico;
    if (!g || g.tipo !== 'barras') throw new Error('esperava barras');
    expect(g.desenhar).toBe(true);
    expect(g.meses.map((m) => m.rotulo)).toEqual(['set/2026', 'out/2026']);
    expect(g.meses[0]).toMatchObject({ recebido: 500000, lancamentos: 20000, recebidoTexto: 'R$\u00a05.000', parcial: false });
    expect(g.meses[1]).toMatchObject({ recebido: null, lancamentos: 0, recebidoTexto: '—', parcial: true });
    expect(g.maximo).toBe(500000);
    expect(g.semDados).toBe(false);
    expect(g.notas.join(' ')).toContain('em andamento');
    expect(g.descricao).toContain('set/2026: recebido R$\u00a05.000,00');
    expect(g.descricao).toContain('out/2026: recebido sem dado');
  });

  it('séries sem azul nem roxo (25/11): recebido das cobranças verde, entradas avulsas verde mais claro', () => {
    expect(barrasDoRecebido(financeiro().serie, false, true).series.map((s) => [s.chave, s.cor])).toEqual([['recebido', 'verde'], ['lancamentos', 'verdeClaro']]);
  });

  it('o gráfico começa no primeiro mês com valor, com no mínimo 3 meses, e o mês em andamento sempre fica', () => {
    const mes = (m: string, recebido: number | null, entradas: number | null, parcial = false) =>
      ({ mes: m, parcial, recebidoCentavos: recebido, entradasAvulsasCentavos: entradas, saidasAvulsasCentavos: entradas }) as never;
    const meses = (g: ReturnType<typeof barrasDoRecebido>) => g.meses.map((m) => m.mes);
    // Seis meses, os dois primeiros sem nada (nulo e zero): começa em 2026-07.
    const seis = [mes('2026-05', null, null), mes('2026-06', 0, 0), mes('2026-07', 1000, 0), mes('2026-08', 0, 0), mes('2026-09', 5000, 200), mes('2026-10', 700, 0, true)];
    expect(meses(barrasDoRecebido(seis, false, true))).toEqual(['2026-07', '2026-08', '2026-09', '2026-10']);
    // Só lançamento também é valor.
    expect(meses(barrasDoRecebido([mes('2026-06', 0, 0), mes('2026-07', 0, 300), mes('2026-08', 0, 0), mes('2026-09', 0, 0), mes('2026-10', 0, 0, true)], false, true)))
      .toEqual(['2026-07', '2026-08', '2026-09', '2026-10']);
    // Dado só no mês corrente: o mínimo de 3 meses segura os dois anteriores vazios.
    expect(meses(barrasDoRecebido([mes('2026-07', 0, 0), mes('2026-08', 0, 0), mes('2026-09', 0, 0), mes('2026-10', 900, 0, true)], false, true))).toEqual(['2026-08', '2026-09', '2026-10']);
    // Nenhum valor: os 3 últimos (mês atual incluído); com tudo nulo continua "sem dados".
    const nada = barrasDoRecebido([mes('2026-05', 0, 0), mes('2026-06', 0, 0), mes('2026-07', 0, 0), mes('2026-08', 0, 0), mes('2026-09', 0, 0), mes('2026-10', 0, 0, true)], false, true);
    expect(meses(nada)).toEqual(['2026-08', '2026-09', '2026-10']);
    // Série curta (menos de 3 meses) não perde nada; a descrição e as notas falam só dos meses mostrados.
    expect(meses(barrasDoRecebido(financeiro().serie, false, true))).toEqual(['2026-09', '2026-10']);
    expect(barrasDoRecebido(seis, false, true).descricao).not.toContain('mai/2026');
    expect(barrasDoRecebido(seis, false, true).maximo).toBe(5000);
    // "Meus": o lançamento vem nulo e só o recebido decide onde começa.
    expect(meses(barrasDoRecebido([mes('2026-08', 0, null), mes('2026-09', 500, null), mes('2026-10', 0, null, true)], true, true))).toEqual(['2026-08', '2026-09', '2026-10']);
  });

  it('com Meus avisa que os lançamentos avulsos ficam de fora', () => {
    const g = barrasDoRecebido(financeiro().serie, true, true);
    expect(g.notas.join(' ')).toMatch(/Meus/);
    expect(barrasDoRecebido(financeiro().serie, false, true).notas.join(' ')).not.toMatch(/Meus/);
  });

  it('gráficos desligados (preferência): os dados vêm, sem desenho', () => {
    const b = bloco('recebido', fontes(), ctxCom(), { graficos: false });
    expect(b.grafico).toMatchObject({ tipo: 'barras', desenhar: false });
    if (b.grafico?.tipo === 'barras') expect(b.grafico.meses).toHaveLength(2);
  });

  it('todos os meses sem valor: semDados; /financeiro/painel falhou: bloco falhou, carregando: carregando', () => {
    const vazio = barrasDoRecebido([{ mes: '2026-10', parcial: true, recebidoCentavos: null, entradasAvulsasCentavos: null, saidasAvulsasCentavos: null }] as never, false, true);
    expect(vazio).toMatchObject({ semDados: true, maximo: 0 });
    // Como a API manda desde o N14 (D9): mês sem lançamento é 0, não nulo; o Início passa a mostrar as barras zeradas em vez da tabela "—".
    const zerado = barrasDoRecebido([{ mes: '2026-10', parcial: true, recebidoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0 }] as never, false, true);
    expect(zerado).toMatchObject({ semDados: false, maximo: 0 });
    // Meses antes da criação da consultoria (D19, Gustavo 03/11): a API manda nulo, e o Início mostra "—" sem barra,
    // nunca um zero de mentira; da criação em diante, 0.
    const comCriacao = barrasDoRecebido([
      { mes: '2026-08', parcial: false, recebidoCentavos: null, entradasAvulsasCentavos: null, saidasAvulsasCentavos: null },
      { mes: '2026-09', parcial: false, recebidoCentavos: null, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0 },
    ] as never, false, true);
    expect(comCriacao.semDados).toBe(false);
    expect(comCriacao.meses[0]).toMatchObject({ lancamentos: null, lancamentosTexto: '—', recebidoTexto: '—' });
    expect(comCriacao.meses[1]).toMatchObject({ lancamentos: 0, lancamentosTexto: reaisSemCentavos(0), recebidoTexto: '—' });
    expect(comCriacao.descricao).toContain('sem dado');
    expect(bloco('recebido', fontes({ financeiro: FONTE_FALHOU })).falhou).toBe(true);
    expect(bloco('recebido', fontes({ financeiro: FONTE_FALHOU })).grafico).toBeNull();
    expect(bloco('recebido', fontes({ financeiro: FONTE_CARREGANDO })).carregando).toBe(true);
  });
});

describe('Alunos (rosca)', () => {
  it('ativos com acesso, ativos sem acesso e inativos; nenhum aluno conta duas vezes', () => {
    const g = roscaDosAlunos({ alunosAtivos: 10, alunosInativos: 4, alunosSemAcesso: 3 }, true);
    expect(g.total).toBe(14);
    // Rosca neutra (25/11): graduação de cinza, sem azul nem verde.
    expect(g.fatias.map((f) => [f.chave, f.valor, f.cor])).toEqual([['comAcesso', 7, 'forte'], ['semAcesso', 3, 'medio'], ['inativos', 4, 'suave']]);
    expect(g.fatias.reduce((s, f) => s + f.fracao, 0)).toBeCloseTo(1);
    expect(g.fatias[1].inicio).toBeCloseTo(0.5);
    expect(g.vazia).toBe(false);
    expect(g.descricao).toContain('Ativos com acesso, 7');
    expect(g.resumo).toBe('10 ativos, 3 sem acesso ao app · 4 inativos');
  });

  it('cada fatia abre a lista de alunos filtrada, com o Meus/Todos do bloco', () => {
    expect(roscaDosAlunos({ alunosAtivos: 1, alunosInativos: 1, alunosSemAcesso: 0 }, true).fatias.map((f) => f.href)).toEqual([
      '/treinador/alunos?acesso=COM&meus=false', '/treinador/alunos?acesso=SEM&meus=false', '/treinador/alunos?situacao=INATIVO&meus=false',
    ]);
    expect(roscaDosAlunos({ alunosAtivos: 1, alunosInativos: 1, alunosSemAcesso: 0 }, true, true).fatias[1].href).toBe('/treinador/alunos?acesso=SEM&meus=true');
  });

  it('sem acesso nunca passa dos ativos; sem alunos é vazia', () => {
    expect(roscaDosAlunos({ alunosAtivos: 2, alunosInativos: 0, alunosSemAcesso: 5 }, true).fatias.map((f) => f.valor)).toEqual([0, 2, 0]);
    const v = roscaDosAlunos({ alunosAtivos: 0, alunosInativos: 0, alunosSemAcesso: 0 }, true);
    expect(v).toMatchObject({ vazia: true, total: 0 });
    expect(v.fatias.every((f) => f.fracao === 0)).toBe(true);
  });

  it('gráficos desligados: os números continuam, sem desenhar', () => {
    const b = bloco('alunos', fontes(), ctxCom(), { graficos: false });
    expect(b.grafico).toMatchObject({ tipo: 'rosca', desenhar: false, total: 14 });
  });

  it('só falha se o /painel falhar (os campos nunca são nulos)', () => {
    expect(bloco('alunos', fontes({ painel: FONTE_FALHOU })).falhou).toBe(true);
    expect(bloco('alunos', fontes({ painel: FONTE_FALHOU })).grafico).toBeNull();
    expect(bloco('alunos', fontes({ painel: FONTE_CARREGANDO })).carregando).toBe(true);
    expect(bloco('alunos').falhou).toBe(false);
  });

  it('resposta sem as contagens (campo faltando) não vira rosca com NaN: o bloco falha', () => {
    const incompleto = fontePronta({ atualizacoesParaRevisar: 0 } as unknown as PainelTreinador);
    const b = bloco('alunos', fontes({ painel: incompleto }));
    expect(b.falhou).toBe(true);
    expect(b.grafico).toBeNull();
  });
});

describe('faixa de cada bloco (Todos/Meus e abrir)', () => {
  it('todos os blocos têm o filtro Todos/Meus; o rótulo do leitor de tela diz o estado e a ação', () => {
    // Os aniversários não têm cartões (`montarBloco` devolve null): a tela monta a lista. O funil da Agenda abre o filtro
    // de agendas (testado em "Agenda").
    for (const id of BLOCOS_DO_PAINEL.filter((b) => b !== 'aniversarios' && b !== 'agenda' && b !== 'notas' && b !== 'satisfacao')) {
      const t = bloco(id);
      const m = bloco(id, fontes(), ctxCom(), { meus: true });
      expect(t.temFiltro && m.temFiltro).toBe(true);
      expect(t.rotuloDoFiltro.startsWith(`Filtro de ${t.titulo}: `)).toBe(true);
      expect(t.rotuloDoFiltro).toContain('Mostrar só os meus');
      expect(m.rotuloDoFiltro).toContain('Mostrar todos');
      expect(m.escopo).toBe('Só os meus alunos');
    }
  });

  it('endereços de "abrir a tela"', () => {
    expect(enderecoDoBloco('interessados', true)).toBe('/treinador/interessados?meus=true');
    expect(enderecoDoBloco('agenda', false)).toBe('/treinador/agenda?visao=semana');
    expect(enderecoDoBloco('financeiro', true)).toBe('/treinador/financeiro?meus=true');
    expect(enderecoDoBloco('treinos', false)).toBe('/treinador/alunos?meus=false');
    expect(enderecoDoBloco('alunos', true)).toBe('/treinador/alunos?meus=true');
    expect(enderecoDoBloco('recebido', false)).toBe('/treinador/financeiro?aba=visao');
    expect(enderecoDoBloco('recebido', true)).toBe('/treinador/financeiro?aba=visao&meus=true');
  });

  it('consultas do /painel são compartilhadas entre os blocos que usam o mesmo escopo e dias', () => {
    const chaves = (['atualizacoes', 'pastas', 'alunos', 'treinos'] as const).map((id) => chaveDaConsulta(consultasDoBloco(id, ctxCom(), opcoes())[0]));
    expect(new Set(chaves).size).toBe(1);
    expect(chaveDaConsulta(consultasDoBloco('alunos', ctxCom(), opcoes({ dias: 14 }))[0])).not.toBe(chaves[0]);
  });
});

describe('Folhas', () => {
  const muitos = Array.from({ length: 20 }, (_, i) => ({ id: `a${i}`, nome: `Aluno ${i}`, ultimoRegistro: '2026-10-01' }));

  it('Sem registro: "Mostrando 20 de 34 alunos." e ficha de cada aluno', () => {
    const f = folhaSemRegistro({ alunosSemRegistro: muitos, alunosSemRegistroTotal: 34 }, { dias: 7, meus: false, hoje: HOJE })!;
    expect(f.resumo).toBe('Mostrando 20 de 34 alunos.');
    expect(f.itens).toHaveLength(20);
    expect(f.itens[0]).toMatchObject({ href: '/treinador/alunos/a0', direita: '30 dias', descricao: 'Último registro em 01/10' });
    expect(f.titulo).toBe('Sem registro há 7 dias');
    expect(f.escopo).toBeNull();
  });

  it('lista completa: só o total; nunca registrou; Meus mostra o escopo; vazia traz a frase', () => {
    const f = folhaSemRegistro(painel(), { dias: 14, meus: true, hoje: HOJE })!;
    expect(f.resumo).toBe('2 alunos.');
    expect(f.escopo).toBe('Só os meus alunos');
    expect(f.itens[1]).toMatchObject({ descricao: 'Nunca registrou', direita: null });
    const vazia = folhaSemRegistro({ alunosSemRegistro: [], alunosSemRegistroTotal: 0 }, { dias: 7, meus: false, hoje: HOJE })!;
    expect(vazia).toMatchObject({ resumo: null, vazio: 'Nenhum aluno sem registro há 7 dias.' });
  });

  it('Sem registro: "Aviso enviado em dd/mm" quando o push de reengajamento saiu, também no nome falado', () => {
    const f = folhaSemRegistro({
      alunosSemRegistro: [
        { id: 'a1', nome: 'Aluno Um', ultimoRegistro: '2026-10-20', avisoEnviadoEm: '2026-10-28T13:00:00Z' },
        { id: 'a2', nome: 'Aluno Dois', ultimoRegistro: null, avisoEnviadoEm: null },
        { id: 'a3', nome: 'Aluno Três', ultimoRegistro: '2026-10-01' },
      ],
      alunosSemRegistroTotal: 3,
    }, { dias: 7, meus: false, hoje: HOJE })!;
    expect(f.itens[0].detalhes).toEqual(['Aviso enviado em 28/10']);
    expect(f.itens[0].falado).toBe('Aluno Um, sem registro há 11 dias, aviso enviado em 28/10. Abrir a ficha');
    expect(f.itens[1].detalhes).toEqual([]);
    expect(f.itens[1].falado).toBe('Aluno Dois, nunca registrou. Abrir a ficha');
    expect(f.itens[2].detalhes).toEqual([]);
  });

  it('total nulo: sem Folha (o cartão está "Não carregou")', () => {
    expect(folhaSemRegistro({ alunosSemRegistro: [], alunosSemRegistroTotal: null }, { dias: 7, meus: false, hoje: HOJE })).toBeNull();
    expect(folhaPastasARenovar({ pastasParaRenovar: [], pastasARenovar: null }, { meus: false, hoje: HOJE })).toBeNull();
  });

  it('Pastas a renovar: aluno, pasta e fim; "Mostrando" quando passa do teto; singular', () => {
    const f = folhaPastasARenovar(painel(), { meus: false, hoje: HOJE })!;
    expect(f.itens[0]).toMatchObject({ nome: 'Aluno Um', descricao: 'Hipertrofia · termina em 03/11', href: '/treinador/alunos/a1' });
    expect(f.resumo).toBe('Mostrando 1 de 2 pastas.');
    const muitas = painel({ pastasARenovar: 25, pastasParaRenovar: Array.from({ length: 20 }, (_, i) => ({ pasta: { id: `p${i}`, titulo: 'T' }, aluno: { id: `a${i}`, nome: 'N' }, fim: '2026-11-02' })) });
    expect(folhaPastasARenovar(muitas, { meus: false, hoje: HOJE })!.resumo).toBe('Mostrando 20 de 25 pastas.');
    expect(folhaPastasARenovar(painel({ pastasARenovar: 1 }), { meus: false, hoje: HOJE })!.resumo).toBe('1 pasta.');
  });

  it('Recordes: lista as séries com o recorde batido; o total vem da API', () => {
    const f = folhaRecordes(recordes(2), { meus: true, hoje: HOJE })!;
    expect(f.itens[0]).toMatchObject({ nome: 'Aluno Um', descricao: 'Supino', detalhes: ['Maior carga · 70 kg'], href: '/treinador/alunos/a1?aba=acompanhamento' });
    expect(f.resumo).toBe('Mostrando 1 de 2 séries com recorde.');
    expect(f.escopo).toBe('Só os meus alunos');
    expect(folhaRecordes({ total: 0, series: [] }, { meus: false, hoje: HOJE }).vazio).toBe('Nenhum recorde nos últimos 7 dias.');
  });

  it('resumoDaFolha: total nunca abaixo do mostrado e milhar com ponto', () => {
    expect(resumoDaFolha(1, 1, ['aluno', 'alunos'])).toBe('1 aluno.');
    expect(resumoDaFolha(3, 5, ['aluno', 'alunos'])).toBe('5 alunos.');
    expect(resumoDaFolha(1234, 20, ['aluno', 'alunos'])).toBe('Mostrando 20 de 1.234 alunos.');
  });
});

describe('cartões não vazam nomes de alunos', () => {
  it('só contagens nos blocos: nenhum nome fictício aparece nos cartões nem nos gráficos', () => {
    const todos = BLOCOS_DO_PAINEL.filter((id) => id !== 'aniversarios' && id !== 'notas' && id !== 'satisfacao').map((id) => bloco(id));
    const json = JSON.stringify(todos);
    for (const nome of ['Aluno Um', 'Aluno Dois', 'Supino', 'Hipertrofia']) expect(json).not.toContain(nome);
  });
});

describe('listas com nomes na tela alta e larga (D7 de 08/12)', () => {
  const devedor = { alunoId: 'a9', alunoNome: 'Aluno Nove', totalCentavos: 45050, cobrancasEmAberto: 3, maiorAtrasoDias: 12, cobrancaMaisAntigaId: 'c9', ultimoLembreteEm: null };
  const revisar = fontePronta({ total: 3, itens: [{ id: 'at1', pastaId: 'p1', alunoId: 'a1', nomeAluno: 'Aluno Um', dataAtualizacao: '2026-10-28', fase: 'ENVIADA' as const, diasParaData: 0, diasDeAtraso: 0, atrasoAte: null }] });
  const comLista = fontes({ revisar, inadimplentes: fontePronta(inadimplentes({ itens: [devedor], total: 1 })) });

  it('sem linhas (1280, 1920, celular): nenhuma lista e o pedido de "Para revisar" não sai', () => {
    expect(consultasDoBloco('atualizacoes', ctxCom(), opcoes()).map((c) => c.fonte)).toEqual(['painel']);
    expect(consultasDoBloco('atualizacoes', ctxCom(), opcoes({ linhas: 0 })).map((c) => c.fonte)).toEqual(['painel']);
    for (const id of ['atualizacoes', 'treinos', 'pastas', 'financeiro'] as const) expect(bloco(id, comLista).lista).toBeNull();
  });

  it('com linhas: "Para revisar" pede a página no Todos/Meus do bloco', () => {
    expect(consultasDoBloco('atualizacoes', ctxCom(), opcoes({ linhas: 5, meus: true }))).toEqual([{ fonte: 'painel', meus: true, dias: 7 }, { fonte: 'revisar', meus: true }]);
    expect(chaveDaConsulta({ fonte: 'revisar', meus: false })).toBe('revisar:todos');
    // Sem a permissão das atualizações o bloco nem existe, e nada sai.
    expect(consultasDoBloco('atualizacoes', ctxCom(TODAS.filter((p) => p !== 'ATUALIZACAO_LER')), opcoes({ linhas: 5 }))).toEqual([]);
  });

  it('os blocos com lista mostram os nomes, com "Ver todos (N)" só quando sobra', () => {
    const o = { linhas: 1 };
    const at = bloco('atualizacoes', comLista, ctxCom(), o).lista!;
    expect(at.itens.map((i) => i.nome)).toEqual(['Aluno Um']);
    expect(at.verTodos).toEqual({ rotulo: 'Ver todos (3)', destino: { tipo: 'endereco', href: '/treinador/atualizacoes?situacao=PARA_REVISAR' } });
    // Os alunos sem registro saíram do Treinos (14/12): a lista mora no bloco "Sem registro" (`CartaoSemRegistro`).
    expect(bloco('treinos', comLista, ctxCom(), o).lista).toBeNull();
    expect(bloco('pastas', comLista, ctxCom(), o).lista).toMatchObject({ rotulo: 'A renovar em 7 dias', verTodos: { rotulo: 'Ver todos (2)', destino: { tipo: 'folha', folha: 'pastasARenovar' } } });
    const fi = bloco('financeiro', comLista, ctxCom(), o).lista!;
    expect(fi).toMatchObject({ rotulo: 'Com cobrança vencida', verTodos: null });
    expect(fi.itens).toEqual([expect.objectContaining({ nome: 'Aluno Nove', direita: '12 dias' })]);
    // Sem valor por aluno na lista do Início.
    expect(JSON.stringify(fi)).not.toContain('450');
  });

  it('o cartão segue só com contagens: os nomes ficam só na lista', () => {
    const b = bloco('treinos', comLista, ctxCom(), { linhas: 5 });
    expect(JSON.stringify(b.cartoes)).not.toContain('Aluno Um');
    // Os nomes saíram do Treinos (14/12): moram no bloco Sem registro, com a lista própria.
    expect(b.lista).toBeNull();
  });

  it('sem ALUNO_LER não há o cartão Vencidas nem a lista de quem deve', () => {
    expect(bloco('financeiro', comLista, ctxCom(TODAS.filter((p) => p !== 'ALUNO_LER')), { linhas: 5 }).lista).toBeNull();
  });

  it('"Para revisar" carregando segura o bloco (a altura medida já inclui a lista); falhou não derruba os cartões', () => {
    expect(bloco('atualizacoes', fontes({ revisar: FONTE_CARREGANDO }), ctxCom(), { linhas: 5 })).toMatchObject({ carregando: true, lista: null });
    const falhou = bloco('atualizacoes', fontes({ revisar: FONTE_FALHOU }), ctxCom(), { linhas: 5 });
    expect(falhou).toMatchObject({ carregando: false, falhou: false, lista: { falhou: true, itens: [] } });
    expect(cartaoDe(falhou, 'atualizacoes.paraRevisar').estado).toBe('valor');
    // Ninguém para revisar: sem lista (o cartão já diz 0).
    expect(bloco('atualizacoes', fontes({ revisar: fontePronta({ total: 0, itens: [] }) }), ctxCom(), { linhas: 5 }).lista).toBeNull();
  });
});

describe('inicioSemAlunos', () => {
  it('sem alunos ativos nem inativos no painel de Todos', () => {
    expect(inicioSemAlunos({ alunosAtivos: 0, alunosInativos: 0 })).toBe(true);
  });

  it('com qualquer aluno, ativo ou inativo, não é "sem alunos"', () => {
    expect(inicioSemAlunos({ alunosAtivos: 1, alunosInativos: 0 })).toBe(false);
    expect(inicioSemAlunos({ alunosAtivos: 0, alunosInativos: 2 })).toBe(false);
  });

  it('/painel que falhou, carregando ou nulo nunca é "sem alunos"', () => {
    expect(inicioSemAlunos(null)).toBe(false);
    expect(inicioSemAlunos(undefined)).toBe(false);
  });
});

describe('motivoDoEditar (Editar liberado sem internet)', () => {
  it('só a consultoria sem alunos desliga o Editar; sem internet não existe motivo', () => {
    expect(motivoDoEditar(true)).toBe(MOTIVO_EDITAR_SEM_ALUNOS);
    expect(motivoDoEditar(false)).toBeUndefined();
  });

  it('a lista que a edição oferece sai só do perfil salvo (permissões e chaves do /eu), sem consulta de rede', () => {
    const lista = (ctx: ContextoDoPainel) => blocosParaEditar(ctx, PAINEL_DO_INICIO_PADRAO).map((b) => b.id);
    expect(lista(ctxCom())).toEqual(blocosPermitidos(ctxCom(), PAINEL_DO_INICIO_PADRAO));
    // pagamentos desligados no perfil salvo: Financeiro e Recebido não são oferecidos
    expect(lista(ctxCom(TODAS, { pagamentosHabilitados: false }))).not.toContain('financeiro');
    expect(lista(ctxCom(TODAS, { pagamentosHabilitados: false }))).not.toContain('recebido');
    // sem permissão: o bloco não aparece nem na edição
    expect(lista(ctxCom(['PAINEL_VER']))).toEqual([]);
  });
});

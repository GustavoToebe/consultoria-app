import type { ItemDoSino } from '../api/tipos';
import type { Novidade } from '../novidades/leitura';
import {
  agruparPorPeriodo, contagemParaTela, corpoSemImagens, destinoValido, iconeDoTipo, interruptoresDoSino, linhasDasNovidades, linhasDosAvisos, rotuloDoContador,
} from './notificacoes';

// "Agora" fixo: quarta, 23/12/2026 15:00 em Brasília (18:00 UTC).
const AGORA = new Date('2026-12-23T18:00:00Z');
/** Um instante pelo relógio de Brasília. */
const em = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`).toISOString();

const item = (id: string, criadaEm: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => ({
  id, origem: 'NOTIFICACAO', tipo: 'PLANO_LIBERADO', titulo: 'Plano liberado', texto: 'Texto fixo.', corpo: null, destino: null, urgente: false,
  criadaEm, lida: false, ...extra,
});

const novidade = (extra: Partial<Novidade> = {}): Novidade => ({
  id: 'agenda-2026-12', data: '2026-12-18', titulo: 'Agenda nova', tipo: 'novidade', destaque: true, area: 'Agenda', para: [], publico: 'treinador', status: 'publicado',
  link: '/treinador/agenda', video: null, capitulos: [], resumo: 'Resumo.', corpo: 'Corpo.', prs: [], ...extra,
});

describe('contador', () => {
  it('some sem não lidas, mostra o número e vira 99+ acima de 99', () => {
    expect(contagemParaTela(0)).toBe('');
    expect(contagemParaTela(-3)).toBe('');
    expect(contagemParaTela(Number.NaN)).toBe('');
    expect(contagemParaTela(1)).toBe('1');
    expect(contagemParaTela(99)).toBe('99');
    expect(contagemParaTela(100)).toBe('99+');
    expect(contagemParaTela(2500)).toBe('99+');
  });

  it('diz ao leitor de tela quantas não lidas há', () => {
    expect(rotuloDoContador(0)).toBe('Nenhuma notificação não lida');
    expect(rotuloDoContador(1)).toBe('1 notificação não lida');
    expect(rotuloDoContador(3)).toBe('3 notificações não lidas');
    expect(rotuloDoContador(250)).toBe('Mais de 99 notificações não lidas');
  });
});

describe('destino', () => {
  it('aceita só rota interna do app', () => {
    for (const bom of ['/', '/aluno', '/treinador/novidades', '/treinador/atualizacoes?comAtencao=true', '/treinador/financeiro?aba=cobrancas&situacao=VENCIDA']) {
      expect(destinoValido(bom)).toBe(bom);
    }
  });

  it('recusa URL externa, esquema, host, relativo, espaço, ../ e o que não é texto', () => {
    for (const ruim of ['https://evil.app/x', 'http://x', '//evil.app', 'javascript:alert(1)', 'treinador/novidades', '/a/../b', '/a b', '/a//b', '/x?y=<z>', '/x#frag', '', '\\\\evil', '/' + 'a'.repeat(200)]) {
      expect(destinoValido(ruim)).toBeNull();
    }
    expect(destinoValido(null)).toBeNull();
    expect(destinoValido(undefined)).toBeNull();
    expect(destinoValido(42 as unknown as string)).toBeNull();
  });
});

describe('ícone por tipo', () => {
  it('um por tipo conhecido e sino para o resto', () => {
    expect(iconeDoTipo('COMPROMISSO')).toBe('calendario');
    expect(iconeDoTipo('PLANO_LIBERADO')).toBe('treino');
    expect(iconeDoTipo('ATUALIZACAO_ATENCAO')).toBe('alerta');
    expect(iconeDoTipo('NOTA_NO_TREINO')).toBe('nota');
    expect(iconeDoTipo('COBRANCA_ATRASADA')).toBe('cobranca');
    expect(iconeDoTipo('ACESSO_PAUSADO')).toBe('pausa');
    expect(iconeDoTipo('TESTE_GRATIS')).toBe('cobranca');
    expect(iconeDoTipo('REENGAJAMENTO')).toBe('retorno');
    expect(iconeDoTipo('SATISFACAO')).toBe('satisfacao');
    expect(iconeDoTipo('EMBLEMAS')).toBe('conquista');
    expect(iconeDoTipo('EXAME_ENVIADO')).toBe('exame');
    expect(iconeDoTipo('DESAFIO_RESULTADO')).toBe('desafio');
    expect(iconeDoTipo('COMUNICADO')).toBe('comunicado');
    expect(iconeDoTipo('NOVIDADE')).toBe('novidade');
    expect(iconeDoTipo('TIPO_NOVO_DA_API')).toBe('sino');
    expect(iconeDoTipo('toString')).toBe('sino');
  });
});

describe('linhas de "Para você"', () => {
  it('a hora em hoje e ontem, "16/12" antes disso e o ano só em outro ano; o dia é o de Brasília', () => {
    const quando = (criadaEm: string) => linhasDosAvisos([item('a', criadaEm)], AGORA)[0].quando;
    expect(quando(em('2026-12-23', '09:05'))).toBe('09:05');
    // 02:30 UTC do dia 23 ainda é dia 22 em Brasília.
    expect(linhasDosAvisos([item('a', '2026-12-23T02:30:00Z')], AGORA)[0]).toMatchObject({ dia: '2026-12-22', quando: '23:30' });
    expect(quando(em('2026-12-16', '10:00'))).toBe('16/12');
    expect(quando(em('2025-10-05', '10:00'))).toBe('05/10/2025');
  });

  it('avisos da equipe iguais no mesmo dia viram uma linha, não lida enquanto faltar um', () => {
    const linhas = linhasDosAvisos([
      item('a', em('2026-12-23', '14:00'), { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Ponto de atenção', destino: '/treinador/atualizacoes/1' }),
      item('p', em('2026-12-23', '13:00'), { tipo: 'COBRANCA_ATRASADA', titulo: 'Pagamento atrasado', destino: '/treinador/financeiro?aba=cobrancas' }),
      item('b', em('2026-12-23', '09:00'), { tipo: 'ATUALIZACAO_ATENCAO', lida: true, destino: '/treinador/atualizacoes/2' }),
      item('c', em('2026-12-22', '09:00'), { tipo: 'ATUALIZACAO_ATENCAO', titulo: 'Ponto de atenção', destino: '/treinador/atualizacoes/3' }),
    ], AGORA);
    expect(linhas.map((l) => [l.titulo, l.quando, l.lida, l.ids, l.naoLidas])).toEqual([
      ['2 atualizações com pontos de atenção', '14:00', false, ['a', 'b'], ['a']],
      ['Pagamento atrasado', '13:00', false, ['p'], ['p']],
      ['Ponto de atenção', '09:00', false, ['c'], ['c']],
    ]);
    // Sozinho vai direto ao lugar; vários, à lista já filtrada.
    expect(linhas.map((l) => l.destino)).toEqual(['/treinador/atualizacoes?comAtencao=true', '/treinador/financeiro?aba=cobrancas', '/treinador/atualizacoes/3']);
  });

  it('avisos do aluno e comunicados não se juntam', () => {
    const linhas = linhasDosAvisos([item('a', em('2026-12-23', '14:00')), item('b', em('2026-12-23', '13:00')),
      item('c', em('2026-12-23', '12:00'), { tipo: 'COMUNICADO', origem: 'COMUNICADO' }), item('d', em('2026-12-23', '11:00'), { tipo: 'COMUNICADO', origem: 'COMUNICADO' })], AGORA);
    expect(linhas.map((l) => l.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('comunicado abre o texto; aviso vai ao destino interno; sem destino válido só marca; instante inválido fica de fora', () => {
    const abre = (extra: Partial<ItemDoSino>) => linhasDosAvisos([item('a', em('2026-12-23', '14:00'), extra)], AGORA)[0].abre;
    expect(abre({ origem: 'COMUNICADO', tipo: 'COMUNICADO' })).toBe('comunicado');
    expect(abre({ destino: '/aluno/treino' })).toBe('destino');
    expect(abre({ destino: 'https://fora.exemplo' })).toBeNull();
    expect(abre({ destino: null })).toBeNull();
    expect(linhasDosAvisos([item('x', 'lixo')], AGORA)).toEqual([]);
  });
});

describe('linhas de "Novidades"', () => {
  const lista = [
    novidade({ id: 'grande', data: '2026-12-22', titulo: 'Agenda nova' }),
    novidade({ id: 'b', data: '2026-12-21', destaque: false }),
    novidade({ id: 'c', data: '2026-12-20', destaque: false }),
    novidade({ id: 'd', data: '2026-12-14', destaque: false }),
  ];

  it('uma linha por semana (segunda a domingo) e uma por destaque', () => {
    const linhas = linhasDasNovidades(lista, new Set(['b', 'c']), AGORA);
    expect(linhas.map((l) => [l.titulo, l.texto, l.lida, l.ids])).toEqual([
      ['Agenda nova', 'Resumo.', false, ['grande']],
      ['Novidades da semana', '21 a 27/12 · 1 melhoria', true, ['b']],
      ['Novidades da semana', '14 a 20/12 · 2 melhorias', false, ['c', 'd']],
    ]);
    expect(linhas.map((l) => [l.abre, l.destino])).toEqual([
      ['novidade', null], ['destino', '/treinador/novidades?semana=2026-12-21'], ['destino', '/treinador/novidades?semana=2026-12-14'],
    ]);
  });

  it('a data aparece só onde nem o período nem o texto a dizem', () => {
    const quando = (data: string) => linhasDasNovidades([novidade({ data })], new Set(), AGORA)[0].quando;
    expect(quando('2026-12-22')).toBe('');
    expect(quando('2026-12-16')).toBe('16/12');
    expect(linhasDasNovidades(lista, new Set(), AGORA)[2].quando).toBe('');
  });

  it('com o estado desconhecido nada aparece como não lido', () => {
    expect(linhasDasNovidades(lista, null, AGORA).every((l) => l.lida)).toBe(true);
  });
});

it('períodos: hoje, ontem, esta semana (desde segunda) e mais antigas; o vazio não aparece', () => {
  const dias = ['2026-12-23', '2026-12-22', '2026-12-21', '2026-12-20', '2026-10-01'].map((dia) => ({ dia }));
  expect(agruparPorPeriodo(dias, AGORA).map((g) => [g.rotulo, g.linhas.length])).toEqual([['Hoje', 1], ['Ontem', 1], ['Esta semana', 1], ['Mais antigas', 2]]);
  // Na segunda, o domingo é "Ontem" e o sábado já é da semana passada.
  expect(agruparPorPeriodo([{ dia: '2026-12-20' }, { dia: '2026-12-19' }], new Date('2026-12-21T15:00:00Z')).map((g) => g.rotulo)).toEqual(['Ontem', 'Mais antigas']);
  expect(agruparPorPeriodo([], AGORA)).toEqual([]);
});

describe('corpo do comunicado', () => {
  it('tira as imagens do corpo sem sobrar "!" nem linhas vazias a mais', () => {
    expect(corpoSemImagens('Antes\n\n![Foto](https://img.exemplo/a.png)\n\nDepois [link](https://exemplo.app)')).toBe('Antes\n\nDepois [link](https://exemplo.app)');
    expect(corpoSemImagens('Sem imagem.')).toBe('Sem imagem.');
  });
});

describe('avisos que dá para desligar no sino', () => {
  const tudo = { contratosHabilitados: true, cobrancaOnline: true };
  const com = (permissoes: string[], chaves = tudo) => interruptoresDoSino((p) => permissoes.includes(p), chaves).map((i) => i.campo);
  const TODAS = ['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_LER', 'REGISTRO_LER', 'CONTRATO_LER', 'FINANCEIRO_LER', 'INSCRICAO_LER'];

  it('cada um só aparece para quem pode ver aquilo', () => {
    expect(com(TODAS)).toEqual(['atraso', 'mensagem', 'contrato', 'cobrancaPaga', 'interessado']);
    expect(com(['ALUNO_LER', 'CONTRATO_LER'])).toEqual(['contrato']);
    expect(com(['INSCRICAO_LER'])).toEqual(['interessado']);
    expect(com([])).toEqual([]);
  });

  it('o que não existe na consultoria não aparece', () => {
    expect(com(TODAS, { contratosHabilitados: false, cobrancaOnline: false })).toEqual(['atraso', 'mensagem', 'interessado']);
  });

  it('os tipos novos têm ícone, e vários do mesmo dia viram uma linha que abre a lista', () => {
    expect(['ATRASO_AVISADO', 'CONTRATO_ASSINADO', 'COBRANCA_PAGA', 'AUTOMACAO_RESPOSTA'].map(iconeDoTipo))
      .toEqual(['calendario', 'contrato', 'pago', 'mensagem']);
    for (const tipo of ['ATRASO_AVISADO', 'CONTRATO_ASSINADO', 'COBRANCA_PAGA']) {
      const avisos = ['a', 'b'].map((id) => item(id, em('2026-12-23', '09:00'), { tipo, destino: `/treinador/alunos/${id}` }));
      const [linha, sobra] = linhasDosAvisos(avisos, AGORA);
      expect(sobra).toBeUndefined();
      expect(linha.titulo).toMatch(/^2 /);
      expect(linha.destino).not.toContain('/alunos/a');
    }
  });
});

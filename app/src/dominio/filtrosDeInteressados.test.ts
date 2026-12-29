import {
  chaveDosFiltros, chipsDosFiltros, ehSoMeus, filtrosDaFila, filtrosVisiveis, grupoDaSituacao, gruposDaFaixa, lerDoEndereco, limpos, MEUS, opcoesDeResponsavel, ordemDoEndereco, paraEndereco,
  paraEnderecoSemSituacao, SEM_FILTROS, SEM_RESPONSAVEL, semOFiltro, temOutrosFiltros,
  comRespostasDaPergunta, opcoesDoDestaque, soDestaquesEscolhidos,
} from './filtrosDeInteressados';

const ID = 'u0000000-0000-4000-8000-000000000007';
const EU = 'e0000000-0000-4000-8000-000000000001';
const OUTUBRO = { de: '2026-10-01', ate: '2026-10-31' };

describe('filtros de Interessados', () => {
  test('endereço: situação, meus, pessoas e nenhum, origens, períodos; o desconhecido é ignorado', () => {
    expect(lerDoEndereco({})).toEqual(SEM_FILTROS);
    expect(lerDoEndereco({ situacao: 'NOVA', meus: 'true', responsavel: ID, origem: 'INSTAGRAM' }))
      .toEqual({ ...SEM_FILTROS, situacao: 'NOVA', responsaveis: [MEUS], origens: ['INSTAGRAM'] });
    expect(lerDoEndereco({ responsavel: `Nenhum,${ID}` }).responsaveis).toEqual([SEM_RESPONSAVEL, ID]);
    expect(lerDoEndereco({ origem: 'nao_informada,GOOGLE,TV' }).origens).toEqual(['NAO_INFORMADA', 'GOOGLE']);
    expect(lerDoEndereco({ situacao: 'X', responsavel: '../x', origem: 'TV' })).toEqual(SEM_FILTROS);
    expect(lerDoEndereco({ de: '2026-10-01', atividadeAte: '2026-10-31' }))
      .toEqual({ ...SEM_FILTROS, entrada: { de: '2026-10-01', ate: null }, atividade: { de: null, ate: '2026-10-31' } });
    // Fim antes do início não vale.
    expect(lerDoEndereco({ atividadeDe: '2026-10-31', atividadeAte: '2026-10-01' }).atividade).toEqual({ de: null, ate: null });
  });

  test('ida e volta; trocar de visão leva tudo menos a situação', () => {
    const f = { situacao: 'ACEITA' as const, responsaveis: [SEM_RESPONSAVEL, ID], origens: ['GOOGLE' as const, 'NAO_INFORMADA' as const], profissoes: ['Personal, professor', 'NAO_INFORMADA'],
      entrada: OUTUBRO, atividade: { de: '2026-10-15', ate: null }, semRetorno: false, esfriando: false,
      destaques: ['p1:sim', 'p2:a,b'], passoPendente: true };
    expect(paraEndereco(f)).toEqual({ destaque: 'p1:sim,p2:a~1b', passoPendente: 'true', situacao: 'ACEITA', responsavel: `nenhum,${ID}`, origem: 'GOOGLE,NAO_INFORMADA', profissao: 'Personal~1 professor,NAO_INFORMADA',
      de: '2026-10-01', ate: '2026-10-31', atividadeDe: '2026-10-15' });
    expect(lerDoEndereco(paraEndereco(f))).toEqual(f);
    expect(paraEnderecoSemSituacao(f)).not.toHaveProperty('situacao');
    expect(paraEnderecoSemSituacao(f)).not.toHaveProperty('passoPendente');
    expect(paraEndereco({ ...SEM_FILTROS, responsaveis: [MEUS] })).toEqual({ meus: 'true' });
  });

  test('filtros da fila: só Meus = meus; Meus com outros vira o id; períodos e origens vão juntos', () => {
    expect(filtrosDaFila(SEM_FILTROS, ' ', EU)).toEqual({ meus: false, busca: undefined, responsavel: undefined, origem: undefined,
      de: undefined, ate: undefined, atividadeDe: undefined, atividadeAte: undefined });
    expect(filtrosDaFila({ ...SEM_FILTROS, responsaveis: [MEUS] }, 'ana', EU)).toMatchObject({ meus: true, busca: 'ana', responsavel: undefined });
    expect(filtrosDaFila({ ...SEM_FILTROS, responsaveis: [MEUS, SEM_RESPONSAVEL], origens: ['NAO_INFORMADA'], entrada: OUTUBRO }, '', EU))
      .toMatchObject({ meus: false, responsavel: [EU, SEM_RESPONSAVEL], origem: ['NAO_INFORMADA'], de: '2026-10-01', ate: '2026-10-31' });
    expect(ehSoMeus({ ...SEM_FILTROS, responsaveis: [MEUS] })).toBe(true);
    expect(ehSoMeus({ ...SEM_FILTROS, responsaveis: [MEUS, ID] })).toBe(false);
  });

  test('profissão: vai à API como está, vira um chip, conta como filtro e o ✕ tira', () => {
    const f = { ...SEM_FILTROS, profissoes: ['Dentista', 'NAO_INFORMADA'] };
    expect(filtrosDaFila(f, '', EU).profissao).toEqual(['Dentista', 'NAO_INFORMADA']);
    expect(chipsDosFiltros(f, 'kanban')).toEqual([{ chave: 'profissao', texto: 'Profissão: Dentista, Não informada' }]);
    expect(temOutrosFiltros(f)).toBe(true);
    expect(semOFiltro(f, 'profissao')).toEqual(SEM_FILTROS);
    expect(chaveDosFiltros(f, '')).not.toBe(chaveDosFiltros(SEM_FILTROS, ''));
  });

  test('a situação só aparece na Lista; Limpar na Kanban mantém a situação da Lista', () => {
    expect(filtrosVisiveis('lista')).toEqual(['situacao', 'responsavel', 'origem', 'profissao', 'semRetorno', 'esfriando', 'entrada', 'atividade']);
    expect(filtrosVisiveis('kanban')).toEqual(['responsavel', 'origem', 'profissao', 'semRetorno', 'esfriando', 'entrada', 'atividade']);
    const f = { ...SEM_FILTROS, situacao: 'NOVA' as const, responsaveis: [ID, MEUS], origens: ['GOOGLE' as const, 'INSTAGRAM' as const],
      entrada: OUTUBRO, atividade: { de: '2026-10-20', ate: null } };
    expect(chipsDosFiltros(f, 'lista', () => 'Bia').map((c) => c.texto)).toEqual([
      'Situação: Novas', 'Responsável: Meus, Bia', 'Origem: Instagram, Google', 'Entrada: 01/10/2026 a 31/10/2026',
      'Última atividade: a partir de 20/10/2026',
    ]);
    expect(chipsDosFiltros(f, 'kanban', () => 'Bia').map((c) => c.chave)).toEqual(['responsavel', 'origem', 'entrada', 'atividade']);
    expect(limpos(f, 'lista')).toEqual(SEM_FILTROS);
    expect(limpos(f, 'kanban')).toEqual({ ...SEM_FILTROS, situacao: 'NOVA' });
  });

  test('faixa da Lista: a situação fina marca o grupo dela, e o chip e o Limpar voltam ao grupo', () => {
    expect((['ABERTAS', 'NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO', 'ACEITA', 'ENCERRADAS', 'RECUSADA', 'DESISTIU', 'TODAS'] as const).map(grupoDaSituacao))
      .toEqual(['ABERTAS', 'ABERTAS', 'ABERTAS', 'ABERTAS', 'ACEITA', 'ENCERRADAS', 'ENCERRADAS', 'ENCERRADAS', 'TODAS']);
    expect(lerDoEndereco({ situacao: 'ENCERRADAS' }).situacao).toBe('ENCERRADAS');
    for (const situacao of ['ACEITA', 'ENCERRADAS', 'TODAS'] as const) expect(chipsDosFiltros({ ...SEM_FILTROS, situacao }, 'lista')).toEqual([]);
    const recusadas = { ...SEM_FILTROS, situacao: 'RECUSADA' as const, responsaveis: [ID] };
    expect(chipsDosFiltros(recusadas, 'lista', () => 'Bia').map((c) => c.texto)).toEqual(['Situação: Recusadas', 'Responsável: Bia']);
    expect(semOFiltro(recusadas, 'situacao').situacao).toBe('ENCERRADAS');
    expect(limpos(recusadas, 'lista')).toEqual({ ...SEM_FILTROS, situacao: 'ENCERRADAS' });
  });

  test('faixa da Lista: contagens do servidor; antes delas, só os rótulos', () => {
    const porSituacao = { NOVA: 2, EM_CONTATO: 1, EM_NEGOCIACAO: 0, ACEITA: 4, RECUSADA: 1, DESISTIU: 2 };
    const c = { porSituacao, abertas: 3, encerradas: 3, todas: 10, retornosAtrasados: 0, retornosHoje: 0, valorPropostasPorSituacao: porSituacao };
    expect(gruposDaFaixa(c).map((g) => `${g.rotulo} ${g.contagem}`)).toEqual(['Em atendimento 3', 'Aceitos 4', 'Encerrados 3', 'Todos 10']);
    expect(gruposDaFaixa(undefined).every((g) => g.contagem === undefined)).toBe(true);
  });

  test('sem retorno e esfriando: endereço, API, chips e ✕; ordem desconhecida = padrão', () => {
    const f = lerDoEndereco({ semRetorno: 'true', esfriando: 'true' });
    expect(paraEndereco(f)).toEqual({ semRetorno: 'true', esfriando: 'true' });
    expect(filtrosDaFila(f, '', EU)).toMatchObject({ semRetorno: true, esfriando: true });
    expect(chipsDosFiltros(f, 'kanban').map((c) => c.texto)).toEqual(['Sem retorno marcado', 'Esfriando']);
    expect(semOFiltro(semOFiltro(f, 'semRetorno'), 'esfriando')).toEqual(SEM_FILTROS);
    expect(temOutrosFiltros(f)).toBe(true);
    expect(ordemDoEndereco('RETORNO')).toBe('RETORNO');
    expect(ordemDoEndereco('NOME')).toBe('FILA');
  });

  test('✕, outros filtros e opções', () => {
    const f = { ...SEM_FILTROS, situacao: 'NOVA' as const, responsaveis: [ID], origens: ['GOOGLE' as const], entrada: OUTUBRO, atividade: OUTUBRO };
    expect(semOFiltro(f, 'situacao').situacao).toBe('ABERTAS');
    expect(semOFiltro(f, 'responsavel').responsaveis).toEqual([]);
    expect(semOFiltro(f, 'origem').origens).toEqual([]);
    expect(semOFiltro(f, 'entrada').entrada).toEqual({ de: null, ate: null });
    expect(semOFiltro(f, 'atividade').atividade).toEqual({ de: null, ate: null });
    expect(temOutrosFiltros({ ...SEM_FILTROS, responsaveis: [MEUS] })).toBe(false);
    expect(temOutrosFiltros({ ...SEM_FILTROS, origens: ['GOOGLE'] })).toBe(true);
    expect(temOutrosFiltros({ ...SEM_FILTROS, atividade: OUTUBRO })).toBe(true);
    expect(opcoesDeResponsavel([{ id: 'eu-0000000', nome: 'Eu' }, { id: ID, nome: 'Bia' }], 'eu-0000000').map((o) => o.rotulo))
      .toEqual(['Meus', 'Bia', 'Sem responsável']);
  });

  test('perguntas em destaque: endereço, um chip por pergunta, ✕ só dela e o link antigo que não derruba a lista', () => {
    const pergunta = { perguntaId: 'p1', rotulo: 'Já treinou?', tipo: 'SIM_NAO' as const, noFormulario: true, opcoes: [{ valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }] };
    expect(opcoesDoDestaque(pergunta).map((o) => o.valor)).toEqual(['p1:sim', 'p1:nao', 'p1:SEM_RESPOSTA']);
    const f = lerDoEndereco({ destaque: 'p1:sim,p1:SEM_RESPOSTA,p2:x,semvalor' });
    expect(f.destaques).toEqual(['p1:sim', 'p1:SEM_RESPOSTA', 'p2:x']);
    expect(filtrosDaFila(f, '', EU).destaque).toEqual(f.destaques);
    expect(chipsDosFiltros(f, 'kanban', undefined, [pergunta])).toEqual([
      { chave: 'destaque:p1', texto: 'Já treinou?: Sim, Não respondeu' }, { chave: 'destaque:p2', texto: 'Resposta em destaque' },
    ]);
    expect(semOFiltro(f, 'destaque:p1').destaques).toEqual(['p2:x']);
    expect(comRespostasDaPergunta(f.destaques, 'p1', ['p1:nao'])).toEqual(['p2:x', 'p1:nao']);
    expect(soDestaquesEscolhidos(f, [pergunta]).destaques).toEqual(['p1:sim', 'p1:SEM_RESPOSTA']);
    const valido = semOFiltro(f, 'destaque:p2');
    expect(soDestaquesEscolhidos(valido, [pergunta])).toBe(valido);
    expect(temOutrosFiltros(f)).toBe(true);
  });

  test('passo pendente só existe em Aceitos: não vai para outro grupo, outra visão nem para a API', () => {
    const f = lerDoEndereco({ situacao: 'ACEITA', passoPendente: 'true' });
    expect(f.passoPendente).toBe(true);
    expect(filtrosDaFila(f, '', EU).passoPendente).toBe(true);
    expect(chipsDosFiltros(f, 'lista')).toEqual([{ chave: 'passoPendente', texto: 'Com passo pendente' }]);
    expect(semOFiltro(f, 'passoPendente').passoPendente).toBe(false);
    expect(lerDoEndereco({ situacao: 'TODAS', passoPendente: 'true' }).passoPendente).toBe(false);
    const outroGrupo = { ...f, situacao: 'ABERTAS' as const };
    expect(filtrosDaFila(outroGrupo, '', EU).passoPendente).toBeUndefined();
    expect(paraEndereco(outroGrupo)).toEqual({});
    // As outras contagens viriam zeradas pelo filtro: melhor sem número do que com zero falso.
    const c = { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 2, RECUSADA: 0, DESISTIU: 0 }, abertas: 0, encerradas: 0, todas: 2, retornosAtrasados: 0, retornosHoje: 0,
      valorPropostasPorSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 } };
    expect(gruposDaFaixa(c, true).map((g) => g.contagem)).toEqual([undefined, 2, undefined, undefined]);
  });
});

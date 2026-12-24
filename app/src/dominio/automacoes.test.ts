import {
  codigosDaMensagem, comEvento, corpoDaRegra, inserirNoTexto, MODELOS, motivoDaEntrega, previaDaMensagem, problemaDoTexto,
  quandoDoProximo, quandoRecebe, quemRecebe, rascunhoVazio, resumoDoRascunho, salvarDesliga, textoDeQuemFica,
} from './automacoes';

describe('automações', () => {
  it('cada modelo pronto salva como abre; o "Do zero" só pede a mensagem', () => {
    const comum = { dias: null, diaDaSemana: null, hora: 9, modo: 'AUTOMATICO', publico: 'TODOS', tagId: null, alunos: [], versao: null };
    expect(MODELOS.map((m) => [m.rotulo, corpoDaRegra(m.rascunho, null)])).toEqual([
      ['Aluno sumido', { corpo: { ...comum, nome: 'Aluno sem treinar', evento: 'SEM_TREINO', dias: 7, modo: 'REVISAR',
        texto: 'Oi, {primeiro_nome}! Não vi treino seu nos últimos {dias} dias. Está tudo bem? Me conta se posso ajustar alguma coisa.' } }],
      ['Chamar de volta', { corpo: { ...comum, nome: 'Chamar de volta', evento: 'SEM_TREINO', dias: 14,
        texto: 'Oi, {primeiro_nome}! Sentimos sua falta. Quando quiser voltar, é só abrir o app.' } }],
      ['Boas-vindas', { corpo: { ...comum, nome: 'Boas-vindas', evento: 'BOAS_VINDAS',
        texto: 'Oi, {primeiro_nome}! Que bom ter você aqui na {consultoria}. Qualquer dúvida, é só responder por aqui.' } }],
      ['Elogio por treino', { corpo: { ...comum, nome: 'Treino concluído', evento: 'TREINO_CONCLUIDO',
        texto: 'Boa, {primeiro_nome}! Treino concluído. Continue assim.' } }],
      ['Pergunta da semana', { corpo: { ...comum, nome: 'Pergunta da semana', evento: 'PERGUNTA_SEMANAL', diaDaSemana: 5, hora: 18,
        texto: '{primeiro_nome}, como foi sua semana de treino? Responda por aqui: só a equipe vê.' } }],
      ['Aniversário', { corpo: { ...comum, nome: 'Aniversário', evento: 'ANIVERSARIO',
        texto: 'Feliz aniversário, {primeiro_nome}! Um abraço da equipe {consultoria}.' } }],
      ['Do zero', { erros: { texto: 'Escreva a mensagem.' } }],
    ]);
  });

  it('no "Do zero" o nome segue o evento até a pessoa escrever o dela', () => {
    const zero = MODELOS.at(-1)!.rascunho;
    expect(zero.nome).toBe('Sem treinar');
    expect(comEvento(zero, 'ANIVERSARIO', true)).toEqual({ ...zero, evento: 'ANIVERSARIO', nome: 'Aniversário' });
    expect(comEvento({ ...zero, nome: 'Meu aviso' }, 'ANIVERSARIO', true).nome).toBe('Meu aviso');
    expect(comEvento({ ...zero, nome: 'Sem treinar' }, 'ANIVERSARIO', false).nome).toBe('Sem treinar');
  });

  it('coloca o código onde está o cursor ou no lugar da seleção, e {dias} só em "Sem treinar"', () => {
    expect(inserirNoTexto('Oi, ! Tudo bem?', '{primeiro_nome}', 4, 4)).toEqual({ texto: 'Oi, {primeiro_nome}! Tudo bem?', cursor: 19 });
    expect(inserirNoTexto('Oi, Fulano!', '{primeiro_nome}', 4, 10)).toEqual({ texto: 'Oi, {primeiro_nome}!', cursor: 19 });
    expect(codigosDaMensagem('SEM_TREINO').map((c) => c.rotulo)).toEqual(['Primeiro nome', 'Consultoria', 'Dias sem treinar']);
    expect(codigosDaMensagem('ANIVERSARIO').map((c) => c.rotulo)).toEqual(['Primeiro nome', 'Consultoria']);
  });

  it('o resumo da prévia acompanha as escolhas e diz o que falta', () => {
    const r = rascunhoVazio();
    expect(resumoDoRascunho(r)).toEqual(['Quando: 7 dias sem treinar, a partir das 9h', 'Para quem: todos os alunos ativos', 'Como sai: você revisa antes']);
    expect(resumoDoRascunho({ ...r, evento: 'PERGUNTA_SEMANAL', hora: 18, publico: 'TAG', tagId: 't', modo: 'AUTOMATICO' }, 'Manhã'))
      .toEqual(['Quando: toda sexta, a partir das 18h', 'Para quem: turma Manhã', 'Como sai: envia sozinho']);
    expect(resumoDoRascunho({ ...r, evento: 'PERGUNTA_SEMANAL', diaDaSemana: 6 })[0]).toBe('Quando: todo sábado, a partir das 9h');
    expect(resumoDoRascunho({ ...r, dias: '', publico: 'TAG' }).slice(0, 2)).toEqual(['Quando: informe os dias sem treinar, a partir das 9h', 'Para quem: escolha a turma']);
    expect(resumoDoRascunho({ ...r, dias: '1', publico: 'ALUNOS', alunos: ['a'] }).slice(0, 2)).toEqual(['Quando: 1 dia sem treinar, a partir das 9h', 'Para quem: 1 aluno']);
    expect(resumoDoRascunho({ ...r, publico: 'ALUNOS' })[1]).toBe('Para quem: escolha os alunos');
  });

  it('só aceita os marcadores conhecidos, e {dias} só em quem está sem treinar', () => {
    expect(problemaDoTexto('Oi {primeiro_nome}, {dias} dias, {consultoria}', 'SEM_TREINO')).toBeNull();
    expect(problemaDoTexto('Oi {dias}', 'ANIVERSARIO')).toBe('{dias} só vale para quem está sem treinar.');
    expect(problemaDoTexto('Oi {telefone}', 'SEM_TREINO')).toBe('Use só {primeiro_nome}, {consultoria} e {dias}.');
    expect(problemaDoTexto('<b>oi</b>', 'SEM_TREINO')).toBe('Não use < nem >.');
    expect(problemaDoTexto('  ', 'SEM_TREINO')).toBe('Escreva a mensagem.');
  });

  it('a prévia usa o aluno fictício', () => {
    expect(previaDaMensagem('Oi, {primeiro_nome}! {dias} dias na {consultoria}.', 'Time X', '10')).toBe('Oi, Ana! 10 dias na Time X.');
  });

  it('aponta o que falta e só manda o que vale para o evento e o público', () => {
    expect(corpoDaRegra({ ...rascunhoVazio(), publico: 'ALUNOS', dias: '0' }, null)).toEqual({
      erros: { nome: 'Dê um nome à automação.', dias: 'Informe de 1 a 365 dias.', alunos: 'Escolha pelo menos um aluno.', texto: 'Escreva a mensagem.' },
    });
    const feito = corpoDaRegra({ ...rascunhoVazio(), nome: ' Niver ', evento: 'ANIVERSARIO', tagId: 't', alunos: ['a'], texto: 'Parabéns' }, 3);
    expect(feito).toEqual({
      corpo: {
        nome: 'Niver', evento: 'ANIVERSARIO', dias: null, diaDaSemana: null, hora: 9, modo: 'REVISAR', publico: 'TODOS', tagId: null,
        alunos: [], texto: 'Parabéns', versao: 3,
      },
    });
  });

  it('só desliga a automação ligada quando muda quem recebe, quando ou o quê', () => {
    const antes = { ...rascunhoVazio(), publico: 'ALUNOS' as const, alunos: ['a', 'b'], texto: 'oi' };
    expect(salvarDesliga(antes, { ...antes, nome: 'x', hora: 10, alunos: ['b', 'a'], texto: ' oi ', tagId: 't' })).toBe(false);
    for (const parte of [{ modo: 'AUTOMATICO' as const }, { publico: 'TODOS' as const }, { alunos: ['a'] }, { dias: '8' }, { texto: 'olá' }]) {
      expect(salvarDesliga(antes, { ...antes, ...parte })).toBe(true);
    }
  });

  it('responde quem recebe e quando', () => {
    expect(quemRecebe({ publico: 'TAG', alunos: [] }, 'Manhã')).toBe('Turma Manhã');
    expect(quemRecebe({ publico: 'ALUNOS', alunos: ['a'] })).toBe('1 aluno escolhido');
    expect(quandoRecebe({ evento: 'PERGUNTA_SEMANAL', dias: null, diaDaSemana: 5, hora: 18 }))
      .toBe('Toda semana: sexta, das 18h às 21h (Brasília)');
    expect(quandoDoProximo('2026-10-20', 'SEM_TREINO')).toBe('20/10/2026, se não treinar até lá');
    expect(quandoDoProximo(null, 'BOAS_VINDAS')).toBe('no primeiro acesso');
    expect(textoDeQuemFica('JA_ENTROU', 2)).toBe('2 já entraram no app');
  });

  it('todo aviso que não saiu diz o motivo; o enviado, não', () => {
    expect(motivoDaEntrega({ situacao: 'ENVIADA', motivo: null })).toBeNull();
    expect(motivoDaEntrega({ situacao: 'CANCELADA', motivo: 'VOLTOU_A_TREINAR' })).toContain('a ausência foi encerrada');
    for (const situacao of ['PENDENTE', 'MANUAL', 'DESCARTADA', 'CANCELADA'] as const) {
      expect(motivoDaEntrega({ situacao, motivo: null })).toBeTruthy();
    }
  });
});

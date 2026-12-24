import {
  corpoDaRegra, MODELOS, motivoDaEntrega, previaDaMensagem, problemaDoTexto, quandoDoProximo, quandoRecebe, quemRecebe, rascunhoVazio,
  salvarDesliga, textoDeQuemFica,
} from './automacoes';

describe('automações', () => {
  it('todo modelo pronto é uma regra válida', () => {
    for (const modelo of MODELOS) expect('corpo' in corpoDaRegra(modelo.rascunho, null)).toBe(true);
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

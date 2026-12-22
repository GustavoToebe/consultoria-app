import { corpoDaRegra, MODELOS, previaDaMensagem, problemaDoTexto, rascunhoVazio, resumoDaRegra } from './automacoes';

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

  it('resume a regra numa linha', () => {
    const regra = { id: '1', ativa: false, versao: 0, nome: 'x', evento: 'PERGUNTA_SEMANAL', dias: null, diaDaSemana: 5, hora: 18,
      modo: 'AUTOMATICO', publico: 'TAG', tagId: 't', alunos: [], texto: 'oi' } as const;
    expect(resumoDaRegra({ ...regra, alunos: [] }, 'Manhã')).toBe('Toda semana: sexta · turma Manhã · envia sozinho · a partir das 18h');
  });
});

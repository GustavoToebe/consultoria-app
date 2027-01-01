import type { AlunoSemRegistroCompleto } from '../api/semRegistro';
import {
  ajudaDaTela, contagemPorMotivo, csvDoSemRegistro, doMotivo, mensagemDoLembrete, faixasDoSemRegistro, FILTROS_VAZIOS, gruposDoSemRegistro, itensDaTela, limiteDoSemRegistroNoBloco, linkDoLembrete,
  linhasDoSemRegistro, NENHUM_RESPONSAVEL, regraDoSemRegistro, rotuloDoLembrete, soOsMeus, vazioDoSemRegistro, voltaramDaTela,
} from './semRegistro';

const aluno = (o: Partial<AlunoSemRegistroCompleto> & Pick<AlunoSemRegistroCompleto, 'id' | 'nome' | 'dias'>): AlunoSemRegistroCompleto => ({
  ultimoRegistro: null, ultimaSessao: null, planoDesde: null, motivo: 'PAROU', avisoEnviadoEm: null, telefone: null, pasta: null, responsavel: null, tags: [], ...o,
});

describe('semRegistro', () => {
  it('a regra e o vazio levam o N da preferência', () => {
    expect(regraDoSemRegistro(3)).toBe('Alunos sem treino registrado há mais de 3 dias');
    expect(regraDoSemRegistro(1)).toBe('Alunos sem treino registrado há mais de 1 dia');
    expect(vazioDoSemRegistro(7)).toBe('Todos os alunos registraram treino nos últimos 7 dias ✓');
  });

  it('faixas fixas de 7 e 14 dias: a primeira começa no N e encolhe ou some', () => {
    expect(faixasDoSemRegistro(3)).toEqual([
      { id: 'd4', min: 4, rotulo: '4 a 6 dias', tom: 'atencao' },
      { id: 'd7', min: 7, rotulo: '7 a 13 dias', tom: 'laranja' },
      { id: 'd14', min: 14, rotulo: '14 dias ou mais', tom: 'perigo' },
    ]);
    expect(faixasDoSemRegistro(7).map((f) => [f.rotulo, f.tom])).toEqual([['8 a 13 dias', 'laranja'], ['14 dias ou mais', 'perigo']]);
    expect(faixasDoSemRegistro(14).map((f) => f.rotulo)).toEqual(['15 dias ou mais']);
    expect(faixasDoSemRegistro(30).map((f) => [f.rotulo, f.tom])).toEqual([['31 dias ou mais', 'perigo']]);
  });

  it('linhas: dias da API, último treino com a sessão, nunca registrou com o plano, aviso e faixa', () => {
    const faixas = faixasDoSemRegistro(3);
    const l = linhasDoSemRegistro([
      { id: 'a', nome: 'Ana', ultimoRegistro: '2026-11-24', avisoEnviadoEm: '2026-12-01T13:00:00Z', dias: 20, ultimaSessao: 'Treino A' },
      { id: 'c', nome: 'Caio', ultimoRegistro: null, planoDesde: '2026-12-04', dias: 10 },
      { id: 'b', nome: 'Bia', ultimoRegistro: '2026-12-09', avisoEnviadoEm: null, dias: 5 },
    ], { hoje: '2026-12-14', faixas });
    expect(l.map((x) => [x.dias, x.diasTexto, x.ultimo, x.faixa?.id])).toEqual([
      [20, 'há 20 dias', 'Último treino: 24/11 · Treino A', 'd14'],
      [10, 'há 10 dias', 'Nunca registrou · plano desde 04/12', 'd7'],
      [5, 'há 5 dias', 'Último treino: 09/12', 'd4'],
    ]);
    expect(l[0].aviso).toBe('Aviso enviado em 01/12');
    expect(l[1].falado).toBe('Caio, sem registro há 10 dias, nunca registrou · plano desde 04/12. Abrir a ficha');
    expect(l[0].href).toBe('/treinador/alunos/a');
  });

  it('limite de linhas pelo tamanho do bloco', () => {
    expect([1, 2, 3].map((t) => limiteDoSemRegistroNoBloco(t as 1 | 2 | 3))).toEqual([3, 5, 10]);
  });

  it('WhatsApp com o primeiro nome no texto do aviso; sem telefone, nada', () => {
    const link = linkDoLembrete({ nome: 'Ana Souza', telefone: '(45) 99999-8888' }, 'Oi, {primeiro_nome}!');
    expect(link).toContain('wa.me/5545999998888');
    expect(decodeURIComponent(link!)).toContain('Oi, Ana!');
    expect(linkDoLembrete({ nome: 'Ana', telefone: null }, 'Oi')).toBeNull();
  });

  it('busca sem acento, filtros (responsável, tag e aviso) e ordem por dias ou nome', () => {
    const itens = [
      aluno({ id: '1', nome: 'Bia', dias: 5, ultimoRegistro: '2026-12-09', responsavel: { id: 'r', nome: 'Rui' } }),
      aluno({ id: '2', nome: 'Ána', dias: 20, ultimoRegistro: '2026-11-24', avisoEnviadoEm: '2026-12-01T13:00:00Z', tags: [{ id: 't', nome: 'VIP', cor: '#000000' }] }),
      aluno({ id: '3', nome: 'Caio', dias: 10, planoDesde: '2026-12-04', responsavel: { id: 'eu', nome: 'Eu' } }),
    ];
    const dias = { ordem: 'dias' as const, busca: '' };
    expect(itensDaTela(itens, FILTROS_VAZIOS, dias).map((a) => a.id)).toEqual(['2', '3', '1']);
    expect(itensDaTela(itens, FILTROS_VAZIOS, { ordem: 'nome', busca: '' }).map((a) => a.id)).toEqual(['2', '1', '3']);
    expect(itensDaTela(itens, FILTROS_VAZIOS, { ...dias, busca: 'ana' }).map((a) => a.id)).toEqual(['2']);
    expect(itensDaTela(itens, { ...FILTROS_VAZIOS, tags: ['t'] }, dias).map((a) => a.id)).toEqual(['2']);
    expect(itensDaTela(itens, { ...FILTROS_VAZIOS, responsaveis: [NENHUM_RESPONSAVEL] }, dias).map((a) => a.id)).toEqual(['2']);
    expect(itensDaTela(itens, { ...FILTROS_VAZIOS, responsaveis: ['meus', 'r'] }, { ...dias, usuarioId: 'eu' }).map((a) => a.id)).toEqual(['3', '1']);
    expect(itensDaTela(itens, { ...FILTROS_VAZIOS, aviso: 'enviado' }, dias).map((a) => a.id)).toEqual(['2']);
    expect(itensDaTela(itens, { ...FILTROS_VAZIOS, aviso: 'nao' }, dias).map((a) => a.id)).toEqual(['3', '1']);
    expect(soOsMeus({ ...FILTROS_VAZIOS, responsaveis: ['meus'] })).toBe(true);
    expect(soOsMeus({ ...FILTROS_VAZIOS, responsaveis: ['meus', 'r'] })).toBe(false);
  });

  it('grupos por faixa, do mais urgente; grupo vazio some; o resumo conta os alunos', () => {
    const faixas = faixasDoSemRegistro(3);
    const grupos = gruposDoSemRegistro([aluno({ id: '1', nome: 'A', dias: 20 }), aluno({ id: '2', nome: 'B', dias: 15 }), aluno({ id: '3', nome: 'C', dias: 5 })], faixas);
    expect(grupos.map((g) => [g.faixa.rotulo, g.faixa.tom, g.itens.map((a) => a.id)])).toEqual([
      ['14 dias ou mais', 'perigo', ['1', '2']], ['4 a 6 dias', 'atencao', ['3']],
    ]);
    expect(grupos[0].resumo).toBe('2 alunos · Sem registrar há duas semanas ou mais.');
    expect(grupos[1].resumo).toBe('1 aluno · Sem registrar há poucos dias.');
    expect(ajudaDaTela(faixas)[1]).toBe('Faixas de dias sem registro: 4 a 6, 7 a 13 e 14 ou mais. Entram alunos ativos, com acesso e treino publicado.');
  });

  it('voltaram: a mesma busca e a mesma ordem', () => {
    const v = [{ id: '1', nome: 'Duda', diasParado: 5, voltouEm: '2026-12-01' }, { id: '2', nome: 'Caio', diasParado: 12, voltouEm: '2026-12-02' }];
    expect(voltaramDaTela(v, { ordem: 'dias', busca: '' }).map((x) => x.id)).toEqual(['2', '1']);
    expect(voltaramDaTela(v, { ordem: 'nome', busca: '' }).map((x) => x.id)).toEqual(['2', '1']);
    expect(voltaramDaTela(v, { ordem: 'dias', busca: 'du' }).map((x) => x.id)).toEqual(['1']);
  });

  it('exporta CSV sem telefone, com ; e aspas quando precisa', () => {
    const csv = csvDoSemRegistro([aluno({ id: '1', nome: 'Ana; Souza', dias: 9, telefone: '(45) 99999-8888', avisoEnviadoEm: '2026-12-01T13:00:00Z' })]);
    expect(csv.split('\n')[0]).toBe('aluno;dias_sem_registro;ultimo_treino;sessao;plano_desde;pasta;responsavel;aviso_enviado_em;motivo');
    expect(csv.split('\n')[1]).toBe('"Ana; Souza";9;;;;;;2026-12-01;Parou');
    expect(csv).not.toContain('99999');
  });
});

describe('rotuloDoLembrete', () => {
  it('sem telefone, o motivo vai no nome do botão', () => {
    expect(rotuloDoLembrete('Ana', true)).toBe('Lembrar Ana no WhatsApp');
    expect(rotuloDoLembrete('Ana', false)).toBe('Lembrar Ana no WhatsApp (sem telefone no cadastro)');
  });
});

describe('semRegistro por motivo', () => {
  const itens = [
    aluno({ id: '1', nome: 'Ana', dias: 30, motivo: 'NUNCA_ENTROU', planoDesde: '2026-11-14' }),
    aluno({ id: '2', nome: 'Bia', dias: 20, motivo: 'NAO_REGISTROU', planoDesde: '2026-11-24' }),
    aluno({ id: '3', nome: 'Caio', dias: 10, ultimoRegistro: '2026-12-04' }),
    aluno({ id: '4', nome: 'Duda', dias: 9, motivo: 'NUNCA_ENTROU', ultimoRegistro: '2026-12-05' }),
  ];

  it('cada linha diz o motivo', () => {
    expect(linhasDoSemRegistro(itens, { hoje: '2026-12-14', faixas: faixasDoSemRegistro(3) }).map((l) => l.ultimo)).toEqual([
      'Nunca entrou no app · plano desde 14/11',
      'Entrou, nunca registrou · plano desde 24/11',
      'Último treino: 04/12',
      'Nunca entrou no app · último treino 05/12',
    ]);
  });

  it('filtra e conta por motivo', () => {
    expect(doMotivo(itens, 'NUNCA_ENTROU').map((a) => a.id)).toEqual(['1', '4']);
    expect(doMotivo(itens, '')).toHaveLength(4);
    expect(contagemPorMotivo(itens).map((o) => [o.valor, o.rotulo])).toEqual([
      ['', 'Todos · 4'], ['NUNCA_ENTROU', 'Nunca entrou · 2'], ['NAO_REGISTROU', 'Entrou e não registrou · 1'], ['PAROU', 'Parou · 1'],
    ]);
  });

  it('cada motivo tem o próprio texto de WhatsApp; o de quem parou é o do Aviso para quem sumiu', () => {
    const textos = (['NUNCA_ENTROU', 'NAO_REGISTROU', 'PAROU'] as const).map((m) => mensagemDoLembrete(m, 'Aviso da consultoria'));
    expect(new Set(textos).size).toBe(3);
    expect(textos[2]).toBe('Aviso da consultoria');
    const link = linkDoLembrete({ nome: 'Ana Souza', telefone: '(45) 99999-8888', motivo: 'NUNCA_ENTROU' }, 'Aviso da consultoria');
    expect(decodeURIComponent(link!)).toContain('Oi, Ana! Seu treino já está no app, mas você ainda não entrou.');
  });
});

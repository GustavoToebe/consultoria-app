import type { AlunoDetalhe } from '../api/tipos';
import { chipsDoCabecalho, seloDaSituacao, tempoRelativo } from './cabecalhoDaFicha';

describe('tempoRelativo (14/12, chips do cabeçalho)', () => {
  const hoje = '2026-12-14';
  it('hoje, ontem, dias, meses e sem data', () => {
    expect(tempoRelativo('2026-12-14', hoje)).toBe('hoje');
    expect(tempoRelativo('2026-12-13', hoje)).toBe('ontem');
    expect(tempoRelativo('2026-12-03', hoje)).toBe('há 11 dias');
    expect(tempoRelativo('2026-11-15', hoje)).toBe('há 29 dias');
    expect(tempoRelativo('2026-11-14', hoje)).toBe('há 1 mês');
    expect(tempoRelativo('2026-09-14', hoje)).toBe('há 3 meses');
    expect(tempoRelativo(null, hoje)).toBeNull();
    expect(tempoRelativo(undefined, hoje)).toBeNull();
    expect(tempoRelativo('ontem', hoje)).toBeNull();
  });
  it('data futura (relógio do aparelho atrasado) vale hoje', () => {
    expect(tempoRelativo('2026-12-15', hoje)).toBe('hoje');
  });
});

describe('chipsDoCabecalho', () => {
  const hoje = '2026-12-14';
  it('login, plano e cadastro, nessa ordem, com a data completa de Brasília na dica', () => {
    expect(chipsDoCabecalho({
      cadastroAlteradoEm: '2026-12-02T23:52:00Z',
      ultimoAcesso: { tipo: 'LOGIN', em: '2026-12-03T18:55:00Z' },
      ultimoPlanoPublicado: { em: '2026-12-09T13:00:00Z', porNome: 'Saraiva' },
    }, hoje, true)).toEqual([
      { id: 'acesso', texto: 'Login há 11 dias', dica: '03/12/2026 às 15:55', tom: 'neutro', icone: 'entrada' },
      { id: 'plano', texto: 'Plano publicado há 5 dias · por Saraiva', dica: '09/12/2026 às 10:00', tom: 'neutro', icone: 'documento', abre: 'planos' },
      { id: 'cadastro', texto: 'Cadastro alterado há 12 dias', dica: '02/12/2026 às 20:52', tom: 'apagado', icone: 'lapis' },
    ]);
  });
  it('nunca entrou (âmbar) e nenhum plano publicado', () => {
    expect(chipsDoCabecalho({ ultimoAcesso: null, ultimoPlanoPublicado: null }, hoje, true)).toEqual([
      { id: 'acesso', texto: 'Nunca entrou no app', dica: null, tom: 'atencao', icone: 'entrada' },
      { id: 'plano', texto: 'Nenhum plano publicado', dica: null, tom: 'neutro', icone: 'documento', abre: 'planos' },
    ]);
  });
  it('sem permissão de ler planos não afirma "Nenhum plano"; anonimizado não tem o chip do login', () => {
    expect(chipsDoCabecalho({ ultimoAcesso: null, ultimoPlanoPublicado: null, anonimizado: true }, hoje, false)).toEqual([]);
  });
  it('acesso ao app tem o próprio texto; tipo desconhecido e instante malformado tiram o chip', () => {
    expect(chipsDoCabecalho({ ultimoAcesso: { tipo: 'ACESSO', em: '2026-12-14T12:00:00Z' } }, hoje, false)[0].texto).toBe('Acesso ao app hoje');
    const desconhecido = { tipo: 'OUTRO', em: '2026-12-14T12:00:00Z' } as unknown as AlunoDetalhe['ultimoAcesso'];
    expect(chipsDoCabecalho({ ultimoAcesso: desconhecido, cadastroAlteradoEm: 'ontem' }, hoje, false)).toEqual([]);
  });
  it('perto da meia-noite UTC vale o dia de Brasília', () => {
    expect(chipsDoCabecalho({ cadastroAlteradoEm: '2026-12-14T02:30:00Z', ultimoAcesso: { tipo: 'LOGIN', em: '2026-12-14T02:30:00Z' } }, hoje, false)
      .find((c) => c.id === 'cadastro')).toMatchObject({ texto: 'Cadastro alterado ontem', dica: '13/12/2026 às 23:30' });
  });
});

describe('seloDaSituacao', () => {
  it('ativo em verde; inativo e anonimizado neutros, e anonimizado vale mais', () => {
    expect(seloDaSituacao({ ativo: true, anonimizado: false })).toEqual({ texto: 'Ativo', tipo: 'sucesso' });
    expect(seloDaSituacao({ ativo: false, anonimizado: false })).toEqual({ texto: 'Inativo', tipo: 'neutro' });
    expect(seloDaSituacao({ ativo: false, anonimizado: true })).toEqual({ texto: 'Anonimizado', tipo: 'neutro' });
  });

  it('acesso pausado (âmbar) e desativado (neutro com ●) só com o aluno ativo e não anonimizado', () => {
    expect(seloDaSituacao({ ativo: true, anonimizado: false, acessoDesativadoMotivo: 'ATRASO' })).toEqual({ texto: 'Acesso pausado', tipo: 'atencao' });
    expect(seloDaSituacao({ ativo: true, anonimizado: false, acessoDesativadoMotivo: 'MANUAL' })).toEqual({ texto: 'Acesso desativado', tipo: 'neutro', ponto: true });
    expect(seloDaSituacao({ ativo: false, anonimizado: false, acessoDesativadoMotivo: 'ATRASO' })).toEqual({ texto: 'Inativo', tipo: 'neutro' });
    expect(seloDaSituacao({ ativo: true, anonimizado: true, acessoDesativadoMotivo: 'MANUAL' })).toEqual({ texto: 'Anonimizado', tipo: 'neutro' });
  });
});

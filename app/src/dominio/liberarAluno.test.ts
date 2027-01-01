import { mensagemParaLiberar, partesDeLiberar } from './liberarAluno';

const com = (...codigos: string[]) => ({ pode: (c: string) => codigos.includes(c), pagamentosHabilitados: true });
const TUDO = ['ALUNO_CONVITE', 'MODELO_APLICAR', 'ALUNO_LER', 'TREINO_ALTERAR', 'PASTA_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'];

describe('partesDeLiberar', () => {
  it('cada parte pede a própria permissão; sem nenhuma, não há folha', () => {
    expect(partesDeLiberar(com(...TUDO))).toEqual({ acesso: true, pacote: true, plano: true });
    expect(partesDeLiberar(com('ALUNO_CONVITE'))).toEqual({ acesso: true, pacote: false, plano: false });
    expect(partesDeLiberar(com('FINANCEIRO_LER', 'ALUNO_CONVITE'))).toEqual({ acesso: true, pacote: false, plano: false });
    expect(partesDeLiberar(com('FINANCEIRO_LER'))).toBeNull();
  });
  it('sem poder criar pasta não oferece o pacote: o aluno novo não tem nenhuma para recebê-lo', () => {
    expect(partesDeLiberar(com(...TUDO.filter((c) => c !== 'PASTA_ALTERAR')))?.pacote).toBe(false);
  });
  it('sem o módulo de pagamentos não oferece o plano', () => {
    expect(partesDeLiberar({ ...com(...TUDO), pagamentosHabilitados: false })?.plano).toBe(false);
  });
});

describe('mensagemParaLiberar', () => {
  const aluno = { nome: 'Ana Fictícia', temAcesso: false, emailDeAcesso: null, temSenhaDefinida: false, acessoDesativadoMotivo: null };
  const convite = { link: 'https://app.exemplo.test/convite/abc', expiraEm: '2026-10-26T12:00:00Z' };
  it('com o acesso liberado, a mensagem de entrar pelo e-mail', () => {
    const m = mensagemParaLiberar({ ...aluno, temAcesso: true, emailDeAcesso: 'ana@exemplo.test' }, null, 'Equipe Teste');
    expect(m).toContain('ana@exemplo.test');
    expect(m).toContain('Equipe Teste');
  });
  it('sem acesso só há mensagem depois do convite, com o link e a validade', () => {
    expect(mensagemParaLiberar(aluno, null, 'Equipe Teste')).toBeNull();
    const m = mensagemParaLiberar(aluno, convite, 'Equipe Teste');
    expect(m).toContain(convite.link);
    expect(m).toContain('26/10/2026');
  });
});

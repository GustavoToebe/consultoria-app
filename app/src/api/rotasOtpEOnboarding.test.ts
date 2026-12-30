import { requisicao } from './cliente';
import {
  aprovarInscricao, atribuirAnamnese, criarQuestionario, criarSenhaComCodigo, entrarComCodigo, excluirMinhaConta, linkDaAnamnese, pedirCodigoParaCriarSenha,
  pedirCodigoParaExcluirConta, solicitarCodigoDeAcesso,
} from './rotas';

jest.mock('./cliente', () => ({ requisicao: jest.fn((caminho: string) => Promise.resolve(caminho)) }));

describe('login por código, senha e exclusão', () => {
  it('pedir o código: e-mail sem espaços, token só quando há, sem renovar sessão', async () => {
    await solicitarCodigoDeAcesso({ email: ' ana@exemplo.test ' });
    expect(requisicao).toHaveBeenLastCalledWith('/auth/otp/solicitar', { metodo: 'POST', corpo: { email: 'ana@exemplo.test' }, semRenovar: true });
    await solicitarCodigoDeAcesso({ email: 'ana@exemplo.test', turnstileToken: 'tok' });
    expect(requisicao).toHaveBeenLastCalledWith('/auth/otp/solicitar', { metodo: 'POST', corpo: { email: 'ana@exemplo.test', turnstileToken: 'tok' }, semRenovar: true });
  });
  it('entrar com o código: tudo no corpo, nada no caminho', async () => {
    await entrarComCodigo({ email: ' ana@exemplo.test', codigo: '123456' });
    expect(requisicao).toHaveBeenLastCalledWith('/auth/otp/verificar', { metodo: 'POST', corpo: { email: 'ana@exemplo.test', codigo: '123456' }, semRenovar: true });
  });
  it('criar senha: pedir o código (POST sem corpo) e criar com código e senha nova', async () => {
    await pedirCodigoParaCriarSenha();
    expect(requisicao).toHaveBeenLastCalledWith('/eu/senha/codigo', { metodo: 'POST' });
    await criarSenhaComCodigo({ codigo: '123456', senhaNova: 'senha-nova-1' });
    expect(requisicao).toHaveBeenLastCalledWith('/eu/senha/criar', { metodo: 'POST', corpo: { codigo: '123456', senhaNova: 'senha-nova-1' } });
  });
  it('excluir a conta: senha (forma antiga), `{senha}` ou `{codigoOtp}`, sempre com a confirmação', async () => {
    await excluirMinhaConta('segredo', 'EXCLUIR');
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/conta/excluir', { metodo: 'POST', corpo: { senha: 'segredo', confirmacao: 'EXCLUIR' }, valeSemSessao: true });
    await excluirMinhaConta({ codigoOtp: '123456' }, 'EXCLUIR');
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/conta/excluir', { metodo: 'POST', corpo: { codigoOtp: '123456', confirmacao: 'EXCLUIR' }, valeSemSessao: true });
    await pedirCodigoParaExcluirConta();
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/conta/excluir/codigo', { metodo: 'POST' });
  });
});

describe('aprovar, anamnese com link e modelos prontos', () => {
  it('aprovar: id codificado e o corpo como veio', async () => {
    const corpo = { versao: 2, modoFinanceiro: 'CORTESIA' as const, anamneseQuestionarioId: 'q1' };
    await aprovarInscricao('a/b', corpo);
    expect(requisicao).toHaveBeenLastCalledWith('/inscricoes/a%2Fb/aprovar', { metodo: 'POST', corpo });
  });
  it('anamnese: atribuir (POST do aluno) e gerar o link (POST sem corpo), ids codificados', async () => {
    await atribuirAnamnese('a/b', 'q1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/anamneses', { metodo: 'POST', corpo: { questionarioId: 'q1' } });
    await linkDaAnamnese('../x');
    expect(requisicao).toHaveBeenLastCalledWith('/anamneses/..%2Fx/link', { metodo: 'POST' });
  });
  it('criar questionário leva o modelo de fábrica', async () => {
    const corpo = { nome: 'Anamnese', descricao: null, origem: 'FABRICA' as const, finalidade: 'ANAMNESE' as const, modeloFabrica: 'ANAMNESE_ESSENCIAL' as const };
    await criarQuestionario(corpo);
    expect(requisicao).toHaveBeenLastCalledWith('/questionarios', { metodo: 'POST', corpo });
  });
});

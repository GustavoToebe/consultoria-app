import type { AlunoDetalhe } from '../api/tipos';
import {
  acessoPorEmail, formaDeEntrada, linkDeAcessoNoWhatsApp, mensagemDeAcessoNoWhatsApp, NOTA_DO_EMAIL_EM_USO, NOTA_SEM_ACESSO, TEXTO_ACESSO_LIBERADO,
} from './acessoAoApp';

type Aluno = Pick<AlunoDetalhe, 'temAcesso' | 'emailDeAcesso' | 'temSenhaDefinida' | 'acessoDesativadoMotivo'>;
const liberado: Aluno = { temAcesso: true, emailDeAcesso: 'ana@exemplo.test', temSenhaDefinida: false, acessoDesativadoMotivo: null };

describe('acesso pelo e-mail', () => {
  it('liberado: selo verde e como entra (só código x código ou senha)', () => {
    const a = acessoPorEmail(liberado);
    expect(a).toMatchObject({ situacao: 'LIBERADO', selo: { texto: TEXTO_ACESSO_LIBERADO, tipo: 'sucesso' }, forma: 'SO_CODIGO', podeEnviarAcesso: true });
    // 10/12: a falta de senha fica na linha Senha; a nota diz só como entrar.
    expect(a.nota).toBe('Entra digitando o e-mail e o código de 6 dígitos que chega nele.');
    const c = acessoPorEmail({ ...liberado, temSenhaDefinida: true });
    expect(c.forma).toBe('CODIGO_OU_SENHA');
    expect(c.nota).toMatch(/ou com a senha/);
    expect(acessoPorEmail({ ...liberado, temSenhaDefinida: undefined }).forma).toBe('DESCONHECIDA');
  });
  it('só `false` quer dizer conta sem senha; ausente não se sabe', () => {
    expect(formaDeEntrada({ temSenhaDefinida: false })).toBe('SO_CODIGO');
    expect(formaDeEntrada({ temSenhaDefinida: true })).toBe('CODIGO_OU_SENHA');
    expect(formaDeEntrada({})).toBe('DESCONHECIDA');
  });
  it('sem conta: sem acesso, ou e-mail em uso (âmbar) quando a API acusou', () => {
    const sem: Aluno = { temAcesso: false, emailDeAcesso: null, acessoDesativadoMotivo: null };
    expect(acessoPorEmail(sem)).toMatchObject({ situacao: 'SEM_ACESSO', selo: { texto: 'Sem acesso', tipo: 'neutro' }, nota: NOTA_SEM_ACESSO, podeEnviarAcesso: false });
    expect(acessoPorEmail(sem, true)).toMatchObject({ situacao: 'EMAIL_EM_USO', selo: { tipo: 'atencao' }, nota: NOTA_DO_EMAIL_EM_USO, podeEnviarAcesso: false });
  });
  it('conta com e-mail de acesso mas sem `emailDeAcesso` (sem ALUNO_LER) não oferece enviar acesso', () => {
    expect(acessoPorEmail({ ...liberado, emailDeAcesso: null }).podeEnviarAcesso).toBe(false);
  });
  it('desativado ou pausado vence o resto e não oferece enviar acesso', () => {
    expect(acessoPorEmail({ ...liberado, acessoDesativadoMotivo: 'MANUAL' })).toMatchObject({ situacao: 'DESATIVADO', selo: { texto: 'Acesso desativado' }, podeEnviarAcesso: false });
    expect(acessoPorEmail({ ...liberado, acessoDesativadoMotivo: 'ATRASO' })).toMatchObject({ situacao: 'PAUSADO', selo: { texto: 'Acesso pausado' }, podeEnviarAcesso: false });
  });
});

describe('mensagem "Enviar acesso" no WhatsApp', () => {
  it('traz o link do app, o e-mail e as instruções do código de 6 dígitos, sem emoji', () => {
    const m = mensagemDeAcessoNoWhatsApp({ nome: 'Ana Paula Souza', consultoria: 'Equipe Fictícia', email: ' ana@exemplo.test ' });
    expect(m).toBe(
      'Oi, Ana! Seu acesso ao app da Equipe Fictícia está liberado.\n\n'
      + 'Para entrar: abra https://overtraining.app/aluno/entrar, digite o e-mail ana@exemplo.test e toque em receber o código. '
      + 'Enviamos um código de 6 dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.',
    );
    expect(m).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('sem nome ou consultoria não inventa; com senha avisa que ela também serve', () => {
    const m = mensagemDeAcessoNoWhatsApp({ nome: null, consultoria: ' ', email: 'a@exemplo.test', comSenha: true });
    expect(m.startsWith('Oi! Seu acesso ao app da sua consultoria está liberado.')).toBe(true);
    expect(m).toMatch(/também pode entrar com a senha/);
  });
  it('wa.me/55 com o texto codificado; sem telefone válido não há link', () => {
    expect(linkDeAcessoNoWhatsApp('(45) 99999-8888', 'Oi, Ana!')).toBe('https://wa.me/5545999998888?text=Oi%2C%20Ana!');
    expect(linkDeAcessoNoWhatsApp(null, 'x')).toBeNull();
    expect(linkDeAcessoNoWhatsApp('123', 'x')).toBeNull();
  });
});

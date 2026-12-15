import { ErroApi } from '@plataforma/web';

import {
  CONTATOS_DO_CADASTRO, errosDoPedido, falhaDaConfirmacao, TEXTO_CADASTRO_FECHADO, TEXTO_SEM_INTERNET, textoDoEnvio, textoFixoDoPedido,
} from './cadastroDeTreinador';
import { codigoDoFragmento } from './linkDeConvite';

describe('cadastro de treinador com confirmação de e-mail', () => {
  it('confere os campos do pedido (sem senha)', () => {
    expect(errosDoPedido({ nomeConsultoria: ' ', nome: '', email: '' })).toEqual({
      nomeConsultoria: 'Informe o nome da consultoria.', nome: 'Informe seu nome.', email: 'Informe o e-mail.',
    });
    expect(errosDoPedido({ nomeConsultoria: 'Equipe', nome: 'Ana', email: 'ana@' }).email).toMatch(/e-mail válido/);
    expect(errosDoPedido({ nomeConsultoria: 'Equipe', nome: 'Ana', email: ' ana@exemplo.test ' })).toEqual({});
    // Até 200 caracteres, como a API (a Central recusa mais no registro do teste grátis).
    const com = (n: number) => `${'a'.repeat(60)}@${'d'.repeat(60)}.${'e'.repeat(60)}.${'f'.repeat(n - 188)}.test`;
    expect(errosDoPedido({ nomeConsultoria: 'Equipe', nome: 'Ana', email: com(200) })).toEqual({});
    expect(errosDoPedido({ nomeConsultoria: 'Equipe', nome: 'Ana', email: com(201) }).email).toMatch(/e-mail válido/);
  });

  it('o texto do envio é o mesmo para qualquer e-mail, só muda o endereço, e diz a validade', () => {
    const a = textoDoEnvio(' ana@exemplo.test ');
    const b = textoDoEnvio('bia@exemplo.test');
    expect(a).toContain('ana@exemplo.test.');
    expect(a).toContain('48 horas');
    expect(a.replace('ana@exemplo.test', 'X')).toBe(b.replace('bia@exemplo.test', 'X'));
  });

  it('o código do link vem do fragmento (#codigo=); sem ele não há link', () => {
    expect(codigoDoFragmento('#codigo=abc_DEF-123')).toBe('abc_DEF-123');
    expect(codigoDoFragmento('#token=abc')).toBe('');
    expect(codigoDoFragmento('')).toBe('');
  });

  it('pedido: 404 é cadastro fechado, sem conexão tem texto fixo; 503, 429 e 422 usam o texto da API', () => {
    expect(textoFixoDoPedido(new ErroApi(404, 'NAO_ENCONTRADO', 'Não encontrado.'))).toBe(TEXTO_CADASTRO_FECHADO);
    expect(textoFixoDoPedido(new ErroApi(0, null, 'Falhou.'))).toBe(TEXTO_SEM_INTERNET);
    expect(textoFixoDoPedido(new ErroApi(503, 'CADASTRO_INDISPONIVEL', 'O cadastro está indisponível no momento.'))).toBeNull();
    expect(textoFixoDoPedido(new ErroApi(429, 'LOGIN_LIMITADO', 'Muitas tentativas.'))).toBeNull();
    expect(textoFixoDoPedido(new ErroApi(422, 'VALIDACAO', 'Dados inválidos.'))).toBeNull();
  });

  it('confirmação: qualquer 404 é link inválido; 409 da contratação tem tela própria; o resto fica no formulário', () => {
    expect(falhaDaConfirmacao(new ErroApi(404, 'CADASTRO_LINK_INVALIDO', 'x'))).toBe('link-invalido');
    expect(falhaDaConfirmacao(new ErroApi(404, null, 'x'))).toBe('link-invalido');
    expect(falhaDaConfirmacao(new ErroApi(409, 'CADASTRO_CONVITE_DA_CONTRATACAO', 'x'))).toBe('convite-da-contratacao');
    expect(falhaDaConfirmacao(new ErroApi(400, null, 'A senha é curta.'))).toBe('formulario');
    expect(falhaDaConfirmacao(new ErroApi(429, 'LOGIN_LIMITADO', 'x'))).toBe('formulario');
    expect(falhaDaConfirmacao(new ErroApi(0, null, 'x'))).toBe('formulario');
  });

  it('com o cadastro fechado, os dois WhatsApps levam a mensagem pronta da demonstração', () => {
    const texto = encodeURIComponent('Oi! Quero marcar uma demonstração do Overtraining.');
    expect(CONTATOS_DO_CADASTRO).toEqual([
      { rotulo: 'Falar com o Gustavo', link: `https://wa.me/5545998108716?text=${texto}` },
      { rotulo: 'Falar com o Saraiva', link: `https://wa.me/5516994388112?text=${texto}` },
    ]);
  });
});

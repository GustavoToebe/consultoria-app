import { ErroApi } from '@plataforma/web';

import {
  avisoDoCep, CADASTRO_VAZIO, cadastroComCep, CAMPOS_DO_CADASTRO, CONTATOS_DO_CADASTRO, corpoDoPedido, errosDoPasso, errosDoPedido, falhaDaConfirmacao, saudacaoDoCadastro,
  LINK_TESTE_JA_USADO, mascaraDoDocumentoDoTipo, passoComErro, rotuloDoNomeCobranca, TEXTO_CADASTRO_FECHADO, TEXTO_SEM_INTERNET, textoDoEnvio, textoDoLinkInvalido,
  textoFixoDoPedido, type PedidoDeCadastro,
} from './cadastroDeTreinador';
import { codigoDoFragmento } from './linkDeConvite';

describe('cadastro de treinador com confirmação de e-mail', () => {
  const OK: PedidoDeCadastro = {
    ...CADASTRO_VAZIO, nomeConsultoria: 'Equipe', nome: 'Ana', email: 'ana@exemplo.test',
    tipoPessoa: 'PF', documento: '529.982.247-25', nomeCobranca: 'Ana Fictícia', whatsapp: '(45) 99999-8888',
    cep: '85800-000', logradouro: 'Rua Fictícia', numero: '100', bairro: 'Centro', cidade: 'Cascavel', uf: 'PR',
  };

  it('passo Conta: consultoria, nome e e-mail obrigatórios; só o passo atual é conferido', () => {
    expect(errosDoPasso(1, CADASTRO_VAZIO)).toEqual({
      nomeConsultoria: 'Informe o nome da consultoria.', nome: 'Informe seu nome.', email: 'Informe o e-mail.',
    });
    expect(errosDoPasso(1, { ...OK, email: 'ana@' }).email).toMatch(/e-mail válido/);
    expect(errosDoPasso(1, { ...OK, email: ' ana@exemplo.test ' })).toEqual({});
    // Até 200 caracteres, como a API (a Central recusa mais no registro do teste grátis).
    const com = (n: number) => `${'a'.repeat(60)}@${'d'.repeat(60)}.${'e'.repeat(60)}.${'f'.repeat(n - 188)}.test`;
    expect(errosDoPasso(1, { ...OK, email: com(200) })).toEqual({});
    expect(errosDoPasso(1, { ...OK, email: com(201) }).email).toBeDefined();
    // O passo 1 não olha os campos dos outros passos.
    expect(errosDoPasso(1, { ...CADASTRO_VAZIO, nomeConsultoria: 'Equipe', nome: 'Ana', email: 'ana@exemplo.test' })).toEqual({});
  });

  it('passo Dados: tipo, documento pelo tipo, nome da cobrança e WhatsApp obrigatórios, sem repetir o valor', () => {
    expect(errosDoPasso(2, CADASTRO_VAZIO)).toEqual({
      tipoPessoa: 'Escolha pessoa física ou jurídica.', documento: 'Informe o CPF ou o CNPJ.',
      nomeCobranca: 'Informe o nome completo ou a razão social.', whatsapp: 'Informe o WhatsApp.',
    });
    expect(errosDoPasso(2, OK)).toEqual({});
    expect(errosDoPasso(2, { ...OK, documento: '529.982.247-26' }).documento).toBe('CPF inválido. Confira os 11 números.');
    expect(errosDoPasso(2, { ...OK, documento: '' }).documento).toBe('Informe o CPF.');
    // CNPJ em pessoa física, CPF em pessoa jurídica.
    expect(errosDoPasso(2, { ...OK, documento: '11.222.333/0001-81' }).documento).toMatch(/^CPF inválido/);
    expect(errosDoPasso(2, { ...OK, tipoPessoa: 'PJ', documento: '529.982.247-25' }).documento).toMatch(/^CNPJ inválido/);
    expect(errosDoPasso(2, { ...OK, tipoPessoa: 'PJ', documento: '11.222.333/0001-80' }).documento).toBe('CNPJ inválido. Confira os 14 caracteres.');
    expect(errosDoPasso(2, { ...OK, tipoPessoa: 'PJ', documento: '11.222.333/0001-81' })).toEqual({});
    // CNPJ alfanumérico (a API aceita).
    expect(errosDoPasso(2, { ...OK, tipoPessoa: 'PJ', documento: '12.abc.345/01de-35' })).toEqual({});
    expect(errosDoPasso(2, { ...OK, tipoPessoa: 'PJ', nomeCobranca: ' ' }).nomeCobranca).toBe('Informe a razão social.');
    expect(errosDoPasso(2, { ...OK, nomeCobranca: '' }).nomeCobranca).toBe('Informe o nome completo.');
    expect(errosDoPasso(2, { ...OK, whatsapp: '(45) 9999' }).whatsapp).toBeDefined();
    expect(errosDoPasso(2, { ...OK, whatsapp: '+351 912345678' })).toEqual({});
    expect(errosDoPasso(2, { ...OK, whatsapp: '+351 12' }).whatsapp).toMatch(/código do país/);
    for (const erro of Object.values(errosDoPasso(2, { ...OK, documento: '529.982.247-26', whatsapp: '(45) 9999' }))) {
      expect(erro).not.toMatch(/529|9999/);
    }
  });

  it('passo Endereço: tudo obrigatório menos o complemento; CEP e UF no formato', () => {
    expect(errosDoPasso(3, CADASTRO_VAZIO)).toEqual({
      cep: 'Informe o CEP.', logradouro: 'Informe a rua ou avenida.', numero: 'Informe o número (ou s/n).', bairro: 'Informe o bairro.',
      cidade: 'Informe a cidade.', uf: 'Escolha a UF.',
    });
    expect(errosDoPasso(3, OK)).toEqual({});
    expect(errosDoPasso(3, { ...OK, cep: '8580-00' }).cep).toBe('CEP inválido. Use 8 dígitos.');
    expect(errosDoPasso(3, { ...OK, uf: 'XX' }).uf).toBe('Escolha a UF.');
    expect(errosDoPasso(3, { ...OK, complemento: 'x'.repeat(101) }).complemento).toBe('Use no máximo 100 caracteres.');
  });

  it('o envio confere os três passos e o erro (local ou da API) leva ao primeiro passo dele', () => {
    expect(errosDoPedido(OK)).toEqual({});
    expect(Object.keys(errosDoPedido({ ...OK, email: '', cidade: '' })).sort()).toEqual(['cidade', 'email']);
    expect(passoComErro({ cidade: 'x', documento: 'y' })).toBe(2);
    expect(passoComErro({ email: 'x' })).toBe(1);
    expect(passoComErro({ uf: 'x' })).toBe(3);
    expect(passoComErro({ turnstileToken: 'x' })).toBeNull();
    expect(CAMPOS_DO_CADASTRO).toHaveLength(14);
  });

  it('máscaras: CPF e CNPJ pelo tipo (o alfanumérico em maiúsculas)', () => {
    expect(mascaraDoDocumentoDoTipo('PF', '52998224725999')).toBe('529.982.247-25');
    expect(mascaraDoDocumentoDoTipo('PJ', '12abc34501de35')).toBe('12.ABC.345/01DE-35');
    expect(mascaraDoDocumentoDoTipo('', '52998224725')).toBe('529.982.247-25');
    expect(rotuloDoNomeCobranca('PF')).toBe('Nome completo');
    expect(rotuloDoNomeCobranca('PJ')).toBe('Razão social');
  });

  it('corpo do pedido: "Seu nome" é o contato; documento só letras e dígitos, CEP com máscara, UF maiúscula, complemento vazio não vai', () => {
    const corpo = corpoDoPedido({ ...OK, nome: ' Ana ', cep: '85800000', uf: 'pr', complemento: '  ' }, 'tok');
    expect(corpo).toEqual({
      nomeConsultoria: 'Equipe', nome: 'Ana', email: 'ana@exemplo.test', turnstileToken: 'tok', whatsapp: '(45) 99999-8888', tipoPessoa: 'PF',
      documento: '52998224725', nomeCobranca: 'Ana Fictícia', cep: '85800-000', logradouro: 'Rua Fictícia', numero: '100', bairro: 'Centro',
      cidade: 'Cascavel', uf: 'PR',
    });
    expect(corpoDoPedido({ ...OK, complemento: ' Sala 2 ' }, null)).toMatchObject({ complemento: 'Sala 2' });
    expect('turnstileToken' in corpoDoPedido(OK, null)).toBe(false);
  });

  it('CEP achado preenche rua, bairro, cidade e UF; o que não veio fica como estava', () => {
    const d = cadastroComCep({ ...OK, logradouro: 'digitada', numero: '7' }, { logradouro: '', bairro: 'Novo', cidade: 'Toledo', uf: 'pr' });
    expect(d).toMatchObject({ logradouro: 'digitada', numero: '7', bairro: 'Novo', cidade: 'Toledo', uf: 'PR' });
    expect(avisoDoCep(404)).toMatch(/não encontrado/);
    expect(avisoDoCep(503)).toMatch(/Preencha/);
  });

  it('teste já usado: WhatsApp da equipe com a mensagem pronta', () => {
    expect(LINK_TESTE_JA_USADO).toBe(`https://wa.me/5545998108716?text=${encodeURIComponent('Oi! Já usei o teste do Overtraining e quero continuar.')}`);
  });

  it('o texto do envio é o mesmo para qualquer e-mail, só muda o endereço, e diz a validade configurada', () => {
    const a = textoDoEnvio(' ana@exemplo.test ', 72);
    const b = textoDoEnvio('bia@exemplo.test', 72);
    expect(a).toContain('ana@exemplo.test.');
    expect(a).toContain('Ele vale por 72 horas.');
    expect(a.replace('ana@exemplo.test', 'X')).toBe(b.replace('bia@exemplo.test', 'X'));
  });

  it('o prazo vem da configuração: singular em 1 hora e nenhum número sem ela', () => {
    expect(textoDoLinkInvalido(1)).toContain('O link vale por 1 hora e só o mais recente funciona.');
    expect(textoDoEnvio('ana@exemplo.test')).not.toMatch(/vale por/);
    expect(textoDoLinkInvalido()).toBe('Só o mais recente funciona. Faça o cadastro de novo para receber outro.');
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
    expect(falhaDaConfirmacao(new ErroApi(409, 'TERMOS_DESATUALIZADOS', 'x'))).toBe('termos-desatualizados');
    expect(falhaDaConfirmacao(new ErroApi(400, null, 'A senha é curta.'))).toBe('formulario');
    expect(falhaDaConfirmacao(new ErroApi(429, 'LOGIN_LIMITADO', 'x'))).toBe('formulario');
    expect(falhaDaConfirmacao(new ErroApi(0, null, 'x'))).toBe('formulario');
  });

  it('a saudação leva só a primeira palavra do nome, e nenhuma com dígito, barra, dois-pontos ou arroba', () => {
    expect(saudacaoDoCadastro('  Pessoa Fictícia ')).toBe('Olá, Pessoa');
    for (const nome of ['', 'Pessoa2 Fictícia', 'exemplo.test/x', 'https:exemplo', 'pessoa@exemplo.test']) {
      expect(saudacaoDoCadastro(nome)).toBe('Olá');
    }
  });

  it('com o cadastro fechado, os dois WhatsApps levam a mensagem pronta da demonstração', () => {
    const texto = encodeURIComponent('Oi! Quero marcar uma demonstração do Overtraining.');
    expect(CONTATOS_DO_CADASTRO).toEqual([
      { rotulo: 'Falar com o Gustavo', link: `https://wa.me/5545998108716?text=${texto}` },
      { rotulo: 'Falar com o Saraiva', link: `https://wa.me/5516994388112?text=${texto}` },
    ]);
  });
});

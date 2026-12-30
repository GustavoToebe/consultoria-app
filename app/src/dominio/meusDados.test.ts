import { ErroApi } from '@plataforma/web';

import type { MeusDadosResponse } from '../api/tipos';
import { CPF_EM_USO, ENDERECO_VAZIO, MENSAGEM_CPF_EM_USO } from './cadastroDoAluno';
import {
  corpoDoPut, cpfEditavel, dataNascimentoEditavel, ehConflitoDeEdicao, errosDoForm, emailParaLeitura, errosDoServidor, formDeMeusDados, houveMudanca, MENSAGEM_ANONIMIZADO,
  MENSAGEM_CAMPOS_INVALIDOS, MENSAGEM_CONFLITO, MENSAGEM_CPF_SO_PELO_TREINADOR, mensagemDeErroMeusDados, subtituloDasRedes, temErros, TEXTO_SO_LEITURA,
} from './meusDados';

// Só dados de teste: 529.982.247-25 é um CPF válido de exemplo (dígitos verificadores corretos), sem dono.
const CPF_DE_TESTE = '529.982.247-25';
const ENDERECO = { cep: '01310-100', logradouro: 'Rua Exemplo', numero: '100', complemento: 'Sala 2', bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'SP' };

const RESP: MeusDadosResponse = {
  nome: 'Aluno Exemplo', email: 'aluno@exemplo.test', emailDeAcesso: 'acesso@exemplo.test',
  telefone: '(45) 99999-8888', cpf: null, endereco: ENDERECO, sexo: 'FEMININO', instagram: 'aluno.exemplo', tiktok: null, versao: 3,
};
const SEM_NADA: MeusDadosResponse = { nome: 'Aluno Exemplo', email: 'aluno@exemplo.test', versao: 0 };
const LINKS = { youtube: 'https://www.youtube.com/@canal.exemplo', facebook: 'https://www.facebook.com/aluno.exemplo', linkedin: 'https://www.linkedin.com/in/aluno-exemplo', telegram: 'https://t.me/aluno_exemplo' };
const SEIS_VAZIAS = { instagram: '', tiktok: '', youtube: '', facebook: '', linkedin: '', telegram: '' };

const erroApi = (status: number, codigo: string | null, campos: { field: string; message: string }[] = []) =>
  new ErroApi(status, codigo, 'Mensagem do servidor com 529.982.247-25', campos);

describe('texto de só leitura', () => {
  it('é o mesmo para nome, e-mail e e-mail de acesso', () => {
    expect(TEXTO_SO_LEITURA).toBe('Para mudar, fale com o seu treinador.');
  });
});

describe('emailParaLeitura', () => {
  it('o de acesso é o principal; a nota só aparece quando o do cadastro é outro', () => {
    expect(emailParaLeitura(RESP)).toEqual({ rotulo: 'E-mail de acesso', valor: 'acesso@exemplo.test', nota: `E-mail no cadastro do seu treinador: ${RESP.email}. Para mudar, fale com ele.` });
    expect(emailParaLeitura({ email: 'A@exemplo.test', emailDeAcesso: 'a@exemplo.test' }).nota).toBeNull();
  });

  it('sem e-mail de acesso, mostra o do cadastro; sem nenhum, valor nulo (vira "—")', () => {
    expect(emailParaLeitura(SEM_NADA)).toEqual({ rotulo: 'E-mail do cadastro', valor: 'aluno@exemplo.test', nota: null });
    expect(emailParaLeitura({ email: '', emailDeAcesso: null }).valor).toBeNull();
  });
});

describe('formDeMeusDados', () => {
  it('traz os dados com máscara', () => {
    expect(formDeMeusDados({ ...RESP, telefone: '45999998888', cpf: '52998224725' })).toEqual({
      telefone: '(45) 99999-8888', cpf: CPF_DE_TESTE, dataNascimento: '', endereco: ENDERECO, sexo: 'FEMININO', profissao: '', redes: { instagram: '@aluno.exemplo' }, mostrarRedes: false,
    });
  });
  it('ausente e nulo viram vazio; sexo inválido vira "Não informado"', () => {
    expect(formDeMeusDados(SEM_NADA)).toEqual({ telefone: '', cpf: '', dataNascimento: '', endereco: ENDERECO_VAZIO, sexo: '', profissao: '', redes: {}, mostrarRedes: false });
    expect(formDeMeusDados({ ...RESP, sexo: 'XYZ', endereco: null }).sexo).toBe('');
  });
  it('só as redes com valor entram: usuário com @, as outras como o link', () => {
    expect(formDeMeusDados({ ...RESP, tiktok: 'tt.exemplo', youtube: LINKS.youtube, telegram: '  ', facebook: LINKS.facebook }).redes).toEqual({
      instagram: '@aluno.exemplo', tiktok: '@tt.exemplo', youtube: LINKS.youtube, facebook: LINKS.facebook,
    });
  });
});

describe('cpfEditavel', () => {
  it('só quando o CPF está vazio no servidor', () => {
    expect(cpfEditavel(SEM_NADA)).toBe(true);
    expect(cpfEditavel({ ...RESP, cpf: null })).toBe(true);
    expect(cpfEditavel({ ...RESP, cpf: '  ' })).toBe(true);
    expect(cpfEditavel({ ...RESP, cpf: CPF_DE_TESTE })).toBe(false);
  });
});

describe('corpoDoPut', () => {
  it('leva a versão da resposta e os campos do formulário', () => {
    const form = { ...formDeMeusDados(RESP), telefone: '45988887777', sexo: 'MASCULINO' };
    expect(corpoDoPut(form, RESP)).toEqual({
      telefone: '(45) 98888-7777', cpf: null, endereco: ENDERECO, sexo: 'MASCULINO', ...SEIS_VAZIAS, instagram: '@aluno.exemplo', versao: 3,
    });
  });
  it('telefone em branco apaga, endereço vazio apaga, sexo vazio = não informado, redes em branco apagam', () => {
    const form = { telefone: '  ', cpf: '', dataNascimento: '', endereco: ENDERECO_VAZIO, sexo: '', profissao: ' ', redes: { instagram: ' ' }, mostrarRedes: false };
    expect(corpoDoPut(form, RESP)).toEqual({ telefone: null, cpf: null, endereco: null, sexo: null, ...SEIS_VAZIAS, versao: 3 });
  });
  it('leva sempre as seis redes: removida ou nunca adicionada vai em branco', () => {
    const base = formDeMeusDados(RESP);
    const corpo = corpoDoPut({ ...base, redes: { youtube: LINKS.youtube } }, RESP);
    expect(corpo).toMatchObject({ ...SEIS_VAZIAS, youtube: LINKS.youtube });
    expect(Object.keys(corpo).filter((k) => k in SEIS_VAZIAS).sort()).toEqual(Object.keys(SEIS_VAZIAS).sort());
  });
  it('as quatro redes de link vão como digitadas, aparadas', () => {
    const redes = { youtube: ` ${LINKS.youtube} `, facebook: LINKS.facebook, linkedin: LINKS.linkedin, telegram: '@aluno_exemplo' };
    expect(corpoDoPut({ ...formDeMeusDados(RESP), redes }, RESP)).toMatchObject({ ...LINKS, telegram: '@aluno_exemplo' });
  });
  it('endereço sai normalizado (espaços, CEP com máscara, UF em maiúsculas)', () => {
    const form = { ...formDeMeusDados(RESP), endereco: { ...ENDERECO, cep: '01310100', logradouro: ' Rua Exemplo ', uf: 'sp', bairro: '   ' } };
    expect(corpoDoPut(form, RESP).endereco).toEqual({ ...ENDERECO, logradouro: 'Rua Exemplo', bairro: null });
  });
  it('CPF só vai se editável e preenchido', () => {
    const vazio = { ...formDeMeusDados(SEM_NADA), cpf: '52998224725' };
    expect(corpoDoPut(vazio, SEM_NADA).cpf).toBe(CPF_DE_TESTE);
    expect(corpoDoPut({ ...vazio, cpf: '' }, SEM_NADA).cpf).toBeNull();
    // Preenchido no servidor: o que estiver no campo é ignorado.
    const preenchido = { ...RESP, cpf: CPF_DE_TESTE };
    expect(corpoDoPut({ ...formDeMeusDados(preenchido), cpf: '111.444.777-35' }, preenchido).cpf).toBeNull();
  });
  it('Instagram e TikTok vão como digitados, aparados (a API normaliza)', () => {
    const form = { ...formDeMeusDados(RESP), redes: { instagram: ' https://www.instagram.com/outro ', tiktok: '@tt.exemplo' } };
    expect(corpoDoPut(form, RESP)).toMatchObject({ instagram: 'https://www.instagram.com/outro', tiktok: '@tt.exemplo' });
  });
  it('profissão: vai aparada, em branco apaga, só a mudança liga o Salvar e ausente mantém', () => {
    const com = { ...RESP, profissao: 'Dentista' };
    const form = formDeMeusDados(com);
    expect(form.profissao).toBe('Dentista');
    expect(houveMudanca({ ...form, profissao: ' Dentista ' }, com)).toBe(false);
    expect(houveMudanca({ ...form, profissao: '' }, com)).toBe(true);
    expect('profissao' in corpoDoPut(form, com)).toBe(false);
    expect(corpoDoPut({ ...form, profissao: ' Médica ' }, com).profissao).toBe('Médica');
    expect(corpoDoPut({ ...form, profissao: '' }, com).profissao).toBe('');
  });
  it('sexo desconhecido não vai', () => {
    expect(corpoDoPut({ ...formDeMeusDados(RESP), sexo: 'XYZ' }, RESP).sexo).toBeNull();
  });
  it('redes na Comunidade (V129): só vão quando mudam (o PUT mantém o ausente)', () => {
    expect('mostrarRedesNaComunidade' in corpoDoPut(formDeMeusDados(RESP), RESP)).toBe(false);
    expect(corpoDoPut({ ...formDeMeusDados(RESP), mostrarRedes: true }, RESP).mostrarRedesNaComunidade).toBe(true);
    const ligado = { ...RESP, mostrarRedesNaComunidade: true };
    expect(formDeMeusDados(ligado).mostrarRedes).toBe(true);
    expect('mostrarRedesNaComunidade' in corpoDoPut(formDeMeusDados(ligado), ligado)).toBe(false);
    expect(corpoDoPut({ ...formDeMeusDados(ligado), mostrarRedes: false }, ligado).mostrarRedesNaComunidade).toBe(false);
  });
  it('o subtítulo das redes segue o interruptor', () => {
    expect(subtituloDasRedes(false)).toBe('Só a sua consultoria vê.');
    expect(subtituloDasRedes(true)).toBe('A sua consultoria e os colegas da Comunidade veem.');
  });
});

describe('errosDoForm', () => {
  it('formulário certo não tem erro', () => {
    const erros = errosDoForm(formDeMeusDados(RESP), RESP);
    expect(erros).toEqual({ endereco: {} });
    expect(temErros(erros)).toBe(false);
    expect(temErros(errosDoForm(formDeMeusDados(SEM_NADA), SEM_NADA))).toBe(false);
  });
  it('telefone sem DDD', () => {
    const erros = errosDoForm({ ...formDeMeusDados(RESP), telefone: '9999' }, RESP);
    expect(erros.telefone).toMatch(/Telefone inválido/);
    expect(temErros(erros)).toBe(true);
  });
  it('CPF inválido só conta quando editável', () => {
    const form = { ...formDeMeusDados(SEM_NADA), cpf: '529.982.247-26' };
    expect(errosDoForm(form, SEM_NADA).cpf).toBe('CPF inválido.');
    expect(errosDoForm(form, { ...SEM_NADA, cpf: CPF_DE_TESTE }).cpf).toBeUndefined();
  });
  it('Instagram ou TikTok que não dá para entender', () => {
    const erros = errosDoForm({ ...formDeMeusDados(RESP), redes: { instagram: 'nome com espaço', tiktok: 'https://www.tiktok.com/sem-arroba' } }, RESP);
    expect(erros.instagram).toBe('Use @usuario ou o link do perfil no Instagram.');
    expect(erros.tiktok).toBe('Use @usuario ou o link do perfil no TikTok.');
    expect(temErros(erros)).toBe(true);
  });
  it('as outras redes só recusam espaço no meio; rede ausente ou em branco não tem erro', () => {
    const erros = errosDoForm({ ...formDeMeusDados(RESP), redes: { youtube: 'canal com espaço', linkedin: '', telegram: LINKS.telegram } }, RESP);
    expect(erros.youtube).toBe('Use @usuario ou o link do perfil no YouTube.');
    expect(erros.linkedin).toBeUndefined();
    expect(erros.telegram).toBeUndefined();
    expect(erros.facebook).toBeUndefined();
    expect(temErros(erros)).toBe(true);
    expect(temErros({ endereco: {}, linkedin: 'x' })).toBe(true);
  });
  it('endereço parcial pede os campos obrigatórios', () => {
    const erros = errosDoForm({ ...formDeMeusDados(RESP), endereco: { ...ENDERECO_VAZIO, bairro: 'Centro' } }, RESP);
    expect(Object.keys(erros.endereco).sort()).toEqual(['cep', 'cidade', 'logradouro', 'numero', 'uf']);
    expect(temErros(erros)).toBe(true);
  });
});

describe('houveMudanca', () => {
  it('sem mexer, não há mudança', () => {
    expect(houveMudanca(formDeMeusDados(RESP), RESP)).toBe(false);
    expect(houveMudanca(formDeMeusDados(SEM_NADA), SEM_NADA)).toBe(false);
  });
  it('ligar ou desligar as redes na Comunidade é mudança', () => {
    expect(houveMudanca({ ...formDeMeusDados(RESP), mostrarRedes: true }, RESP)).toBe(true);
    expect(houveMudanca(formDeMeusDados({ ...RESP, mostrarRedesNaComunidade: true }), { ...RESP, mostrarRedesNaComunidade: true })).toBe(false);
  });
  it('máscara e espaços não contam', () => {
    const form = { ...formDeMeusDados(RESP), telefone: '45999998888', endereco: { ...ENDERECO, cep: '01310100', logradouro: ' Rua Exemplo ' } };
    expect(houveMudanca(form, RESP)).toBe(false);
  });
  it('telefone, sexo e endereço mudados', () => {
    const base = formDeMeusDados(RESP);
    expect(houveMudanca({ ...base, telefone: '' }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, telefone: '(45) 98888-7777' }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, sexo: '' }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, sexo: 'OUTRO' }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, endereco: { ...ENDERECO, numero: '101' } }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, endereco: ENDERECO_VAZIO }, RESP)).toBe(true);
  });
  it('Instagram: @usuario, usuario e o link do perfil são a mesma coisa; apagar ou trocar conta', () => {
    const base = formDeMeusDados(RESP);
    expect(houveMudanca({ ...base, redes: { instagram: 'aluno.exemplo' } }, RESP)).toBe(false);
    expect(houveMudanca({ ...base, redes: { instagram: 'https://www.instagram.com/aluno.exemplo/' } }, RESP)).toBe(false);
    expect(houveMudanca({ ...base, redes: { instagram: '' } }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, redes: {} }, RESP)).toBe(true);
    expect(houveMudanca({ ...base, redes: { ...base.redes, tiktok: '@novo' } }, RESP)).toBe(true);
  });
  it('redes de link: remover, trocar e adicionar contam; adicionar em branco ou repetir o texto não', () => {
    const resp = { ...RESP, youtube: LINKS.youtube };
    const base = formDeMeusDados(resp);
    expect(houveMudanca(base, resp)).toBe(false);
    expect(houveMudanca({ ...base, redes: { ...base.redes, youtube: ` ${LINKS.youtube} ` } }, resp)).toBe(false);
    expect(houveMudanca({ ...base, redes: { ...base.redes, telegram: '' } }, resp)).toBe(false);
    expect(houveMudanca({ ...base, redes: { instagram: '@aluno.exemplo' } }, resp)).toBe(true);
    expect(houveMudanca({ ...base, redes: { ...base.redes, youtube: LINKS.facebook } }, resp)).toBe(true);
    expect(houveMudanca({ ...base, redes: { ...base.redes, telegram: LINKS.telegram } }, resp)).toBe(true);
  });
  it('CPF digitado conta só quando editável', () => {
    expect(houveMudanca({ ...formDeMeusDados(SEM_NADA), cpf: '5' }, SEM_NADA)).toBe(true);
    const preenchido = { ...RESP, cpf: CPF_DE_TESTE };
    expect(houveMudanca({ ...formDeMeusDados(preenchido), cpf: '111.444.777-35' }, preenchido)).toBe(false);
  });
});

describe('errosDoServidor', () => {
  it('mapeia os campos do 422 ALUNO_INVALIDO para as chaves do formulário', () => {
    const erro = erroApi(422, 'ALUNO_INVALIDO', [
      { field: 'telefone', message: 'Telefone inválido.' },
      { field: 'cpf', message: 'CPF inválido.' },
      { field: 'sexo', message: 'Sexo inválido.' },
      { field: 'instagram', message: 'Usuário do Instagram inválido.' },
      { field: 'telegram', message: 'Link do Telegram inválido.' },
      { field: 'endereco.cep', message: 'CEP inválido.' },
      { field: 'endereco.uf', message: 'Escolha a UF.' },
      { field: 'outro', message: 'ignorado' },
    ]);
    expect(errosDoServidor(erro)).toEqual({
      telefone: 'Telefone inválido.', cpf: 'CPF inválido.', sexo: 'Sexo inválido.', instagram: 'Usuário do Instagram inválido.', telegram: 'Link do Telegram inválido.', endereco: { cep: 'CEP inválido.', uf: 'Escolha a UF.' },
    });
  });
  it('erro sem campos, ou que nem é da API, não tem erro de campo', () => {
    expect(errosDoServidor(erroApi(409, 'CONFLITO_EDICAO'))).toEqual({ endereco: {} });
    expect(errosDoServidor(new Error('x'))).toEqual({ endereco: {} });
    expect(errosDoServidor(null)).toEqual({ endereco: {} });
  });
});

describe('mensagemDeErroMeusDados', () => {
  it('textos em português para cada código, sem o valor digitado nem a mensagem do servidor', () => {
    expect(mensagemDeErroMeusDados(erroApi(409, 'CONFLITO_EDICAO'))).toBe(MENSAGEM_CONFLITO);
    expect(MENSAGEM_CONFLITO).toBe('Seus dados foram atualizados por outra pessoa. Mostramos os dados mais recentes.');
    expect(mensagemDeErroMeusDados(erroApi(409, CPF_EM_USO))).toBe(MENSAGEM_CPF_EM_USO);
    expect(mensagemDeErroMeusDados(erroApi(409, 'CPF_SO_PELO_TREINADOR'))).toBe(MENSAGEM_CPF_SO_PELO_TREINADOR);
    expect(MENSAGEM_CPF_SO_PELO_TREINADOR).toBe('Este CPF só pode ser alterado pelo seu treinador.');
    expect(mensagemDeErroMeusDados(erroApi(409, 'ALUNO_ANONIMIZADO'))).toBe(MENSAGEM_ANONIMIZADO);
    expect(mensagemDeErroMeusDados(erroApi(422, 'ALUNO_INVALIDO', [{ field: 'cpf', message: 'CPF inválido.' }]))).toBe(MENSAGEM_CAMPOS_INVALIDOS);
  });
  it('fallback fixo; sem conexão usa o texto de sem conexão', () => {
    const generico = mensagemDeErroMeusDados(erroApi(500, null));
    expect(generico).toBe('Não foi possível salvar seus dados. Tente de novo.');
    expect(generico).not.toContain('529');
    expect(mensagemDeErroMeusDados(new Error('x'))).toBe(generico);
    expect(mensagemDeErroMeusDados(new ErroApi(0, null, 'Sem conexão com o servidor. Confira a internet e tente de novo.'))).toMatch(/Sem conexão/);
  });
  it('nenhuma mensagem fixa traz o CPF de teste', () => {
    for (const e of [erroApi(409, 'CONFLITO_EDICAO'), erroApi(409, CPF_EM_USO), erroApi(409, 'CPF_SO_PELO_TREINADOR'), erroApi(409, 'ALUNO_ANONIMIZADO'), erroApi(500, null)]) {
      expect(mensagemDeErroMeusDados(e)).not.toContain('529');
    }
  });
});

describe('ehConflitoDeEdicao', () => {
  it('só o 409 CONFLITO_EDICAO', () => {
    expect(ehConflitoDeEdicao(erroApi(409, 'CONFLITO_EDICAO'))).toBe(true);
    expect(ehConflitoDeEdicao(erroApi(409, CPF_EM_USO))).toBe(false);
    expect(ehConflitoDeEdicao(new Error('x'))).toBe(false);
  });
});

describe('data de nascimento', () => {
  it('já gravada (409): a frase diz quem corrige', () => {
    expect(mensagemDeErroMeusDados(erroApi(409, 'DATA_NASCIMENTO_SO_PELO_TREINADOR'))).toContain('pelo seu treinador');
  });

  it('só com o cadastro vazio; vai em ISO e conta como mudança', () => {
    const form = { ...formDeMeusDados(RESP), dataNascimento: '12/03/1995' };
    expect(dataNascimentoEditavel(RESP)).toBe(true);
    expect(corpoDoPut(form, RESP).dataNascimento).toBe('1995-03-12');
    expect(houveMudanca(form, RESP)).toBe(true);
    expect('dataNascimento' in corpoDoPut(formDeMeusDados(RESP), RESP)).toBe(false);
    const gravada = { ...RESP, dataNascimento: '1990-01-31' };
    expect(dataNascimentoEditavel(gravada)).toBe(false);
    expect(formDeMeusDados(gravada).dataNascimento).toBe('31/01/1990');
    expect('dataNascimento' in corpoDoPut({ ...formDeMeusDados(gravada), dataNascimento: '12/03/1995' }, gravada)).toBe(false);
  });

  it('incompleta, impossível ou no futuro não salva', () => {
    const erro = (dataNascimento: string) => errosDoForm({ ...formDeMeusDados(RESP), dataNascimento }, RESP).dataNascimento;
    expect(erro('12/03')).toBe('Complete a data: DD/MM/AAAA.');
    expect(erro('31/02/1995')).toBe('Data inválida.');
    expect(erro('01/01/2999')).toContain('Data de nascimento');
    expect(erro('')).toBeUndefined();
    expect(temErros(errosDoForm({ ...formDeMeusDados(RESP), dataNascimento: '12/03' }, RESP))).toBe(true);
  });
});

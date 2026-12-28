import type { Atualizacao } from '../api/tipos';
import { avisoDeNaoEnviada, outraParaEnviar, rascunhoTemRespostas } from './envioDaAtualizacao';

describe('aviso de atualização não enviada', () => {
  it('sem internet e recusada dizem que não foi e deixam tentar de novo', () => {
    expect(avisoDeNaoEnviada({ motivo: 'SEM_INTERNET' })).toMatchObject({ titulo: 'Sua atualização ainda não foi enviada', tentarDeNovo: true });
    expect(avisoDeNaoEnviada({ motivo: 'RECUSADA', mensagem: 'O modelo mudou.' }).texto).toBe('O modelo mudou. Suas respostas estão salvas neste aparelho.');
  });
  it('sem resposta do servidor não afirma que não chegou', () => {
    expect(avisoDeNaoEnviada({ motivo: 'SEM_RESPOSTA' }).titulo).toBe('Não deu para confirmar o envio');
  });
  it('campo errado e rascunho pedem para conferir, sem repetir o envio', () => {
    expect(avisoDeNaoEnviada({ motivo: 'CAMPOS' }).tentarDeNovo).toBe(false);
    expect(avisoDeNaoEnviada({ motivo: 'CAMPOS', mensagem: 'O formulário libera um dia antes da atualização.' }).texto).toBe('O formulário libera um dia antes da atualização.');
    expect(avisoDeNaoEnviada({ motivo: 'RASCUNHO' }).tentarDeNovo).toBe(false);
  });
});

test('rascunho com resposta ou foto conta; vazio não', () => {
  expect(rascunhoTemRespostas(null)).toBe(false);
  expect(rascunhoTemRespostas({ respostas: {} })).toBe(false);
  expect(rascunhoTemRespostas({ respostas: { a: '', b: null, c: [] }, fotosLocais: { f: [] } })).toBe(false);
  expect(rascunhoTemRespostas({ respostas: { a: false } })).toBe(true);
  expect(rascunhoTemRespostas({ respostas: { a: 0 } })).toBe(true);
  expect(rascunhoTemRespostas({ respostas: {}, fotosLocais: { f: ['foto.jpg'] } })).toBe(true);
});

test('outra para enviar: só uma ocorrência diferente que já abriu', () => {
  const outra = { id: 'b', dataAtualizacao: '2026-10-20', fase: 'ABERTA' } as Atualizacao;
  expect(outraParaEnviar({ id: 'a' }, outra, '2026-10-19')).toEqual({ dia: '20/10' });
  expect(outraParaEnviar({ id: 'a' }, outra, '2026-10-18')).toBeNull();
  expect(outraParaEnviar({ id: 'b' }, outra, '2026-10-19')).toBeNull();
  expect(outraParaEnviar({ id: 'a' }, { ...outra, fase: 'ENVIADA' }, '2026-10-19')).toBeNull();
  expect(outraParaEnviar({ id: 'a' }, null, '2026-10-19')).toBeNull();
});

import { act, create } from 'react-test-renderer';

import { useVerificacaoHumana, type VerificacaoHumana } from './useVerificacaoHumana';

jest.mock('../api/rotas', () => ({
  configuracaoPublica: jest.fn(() => Promise.resolve({ verificacaoHumana: true, siteKey: '0x4AAAAAAAexemplo', cadastroAberto: false })),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

/** Monta o hook e devolve o valor do último render (com a configuração já lida: verificação exigida). */
async function montar() {
  const ultimo = { valor: null as unknown as VerificacaoHumana };
  function Sonda() {
    ultimo.valor = useVerificacaoHumana();
    return null;
  }
  await act(async () => { create(<Sonda />); });
  expect(ultimo.valor.exigida).toBe(true);
  return ultimo;
}

it('toque antes do token: fica carregando e envia uma vez só quando o token chega', async () => {
  const v = await montar();
  const acao = jest.fn();
  let adiou = false;
  act(() => { adiou = v.valor.adiarSemToken(null, acao); });
  expect(adiou).toBe(true);
  expect(v.valor.esperandoToken).toBe(true);
  expect(acao).not.toHaveBeenCalled();

  act(() => v.valor.aoReceberToken('token-1'));
  expect(acao).toHaveBeenCalledTimes(1);
  expect(acao).toHaveBeenCalledWith('token-1');
  expect(v.valor.esperandoToken).toBe(false);
  // Um token novo (renovação) não repete o envio.
  act(() => v.valor.aoReceberToken('token-2'));
  expect(acao).toHaveBeenCalledTimes(1);
});

it('com o token na mão não adia nada', async () => {
  const v = await montar();
  const acao = jest.fn();
  expect(v.valor.adiarSemToken('token-1', acao)).toBe(false);
  expect(v.valor.esperandoToken).toBe(false);
  expect(acao).not.toHaveBeenCalled();
});

it('duplo toque antes do token envia uma vez só, com a última ação', async () => {
  const v = await montar();
  const primeira = jest.fn();
  const segunda = jest.fn();
  act(() => { v.valor.adiarSemToken(null, primeira); });
  act(() => { v.valor.adiarSemToken(null, segunda); });
  act(() => v.valor.aoReceberToken('token-1'));
  expect(primeira).not.toHaveBeenCalled();
  expect(segunda).toHaveBeenCalledTimes(1);
});

it('token expirado antes do envio: continua esperando e envia com o token renovado', async () => {
  const v = await montar();
  act(() => v.valor.aoReceberToken('token-velho'));
  act(() => v.valor.aoReceberToken(null)); // expirou: o widget renova sozinho
  const acao = jest.fn();
  act(() => { v.valor.adiarSemToken(v.valor.token, acao); });
  expect(v.valor.esperandoToken).toBe(true);
  act(() => v.valor.aoReceberToken(null)); // erro passageiro no meio também não solta
  expect(v.valor.esperandoToken).toBe(true);
  act(() => v.valor.aoReceberToken('token-novo'));
  expect(acao).toHaveBeenCalledWith('token-novo');
});

it('widget desistiu: para de carregar, não envia e não guarda novo toque até voltar', async () => {
  const v = await montar();
  const acao = jest.fn();
  act(() => { v.valor.adiarSemToken(null, acao); });
  act(() => v.valor.aoFalhar(true));
  expect(v.valor.esperandoToken).toBe(false);
  expect(v.valor.falhou).toBe(true);

  const outra = jest.fn();
  let adiou = false;
  act(() => { adiou = v.valor.adiarSemToken(null, outra); });
  expect(adiou).toBe(true);
  expect(v.valor.esperandoToken).toBe(false);

  // "Tentar de novo": o widget volta e o token chega, mas nada sai sozinho; o próximo toque envia.
  act(() => v.valor.aoFalhar(false));
  act(() => v.valor.aoReceberToken('token-1'));
  expect(acao).not.toHaveBeenCalled();
  expect(outra).not.toHaveBeenCalled();
  expect(v.valor.falhou).toBe(false);
});

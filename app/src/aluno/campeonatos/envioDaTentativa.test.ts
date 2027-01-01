import { ErroApi } from '@plataforma/web';

import { confirmarTentativa, iniciarEnvioDaTentativa } from '../../api/comunidade';
import { enviarVideoCurto } from '../../offline/enviarMidia';
import type { Desafio } from '../../api/comunidadeTipos';
import { apagarDoDeposito } from '../../offline/depositoDeRascunhos';
import { chaveDaTentativa, guardarRascunho, lerRascunho, type RascunhoDaTentativa } from '../../offline/rascunhosDeTentativa';
import { enviandoAgora, enviarTentativa, textoDaFalhaDoEnvio } from './envioDaTentativa';

jest.mock('expo-file-system', () => ({ Paths: { cache: { uri: 'file:///cache/' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id-novo', getRandomBytes: () => new Uint8Array(16) }));
jest.mock('../../../modules/cortar-video', () => ({ apagarVideoCortado: jest.fn() }));
jest.mock('../../offline/arquivoDeMidia', () => ({ apagarMidiaLocal: jest.fn(), guardarSoNaAba: jest.fn() }));
jest.mock('../../offline/depositoDeRascunhos', () => ({ ...jest.requireActual('../../offline/depositoDeRascunhos'), apagarDoDeposito: jest.fn(() => Promise.resolve()) }));
jest.mock('../../offline/enviarMidia', () => ({ enviarVideoCurto: jest.fn() }));
jest.mock('../../api/comunidade', () => ({ iniciarEnvioDaTentativa: jest.fn(), confirmarTentativa: jest.fn() }));

const chave = chaveDaTentativa('u1', 'c1');
const DESAFIO = { id: 'c1', titulo: 'Supino fictício' } as Desafio;
const RASCUNHO: RascunhoDaTentativa = {
  id: 't1', cargaKg: 70, repeticoes: 1, video: { id: 'v1', tipo: 'VIDEO', uri: 'file:///cache/v.mp4', tamanho: 1000, duracaoSegundos: 21.4, arquivo: null },
};
const conflito = (codigo: string) => new ErroApi(409, codigo, 'Mensagem da API.');

beforeEach(() => {
  jest.clearAllMocks();
  guardarRascunho('u1', DESAFIO, RASCUNHO);
  (enviarVideoCurto as jest.Mock).mockImplementation((_v, iniciar) => iniciar({ tamanho: 1000, contentType: 'video/mp4', duracaoSegundos: 21 }));
});

test('terminou: confirma e esquece o rascunho; dois toques são um envio só', async () => {
  const primeiro = enviarTentativa('u1', 'c1', RASCUNHO);
  expect(enviandoAgora(chave)).toBe(true);
  await Promise.all([primeiro, enviarTentativa('u1', 'c1', RASCUNHO)]);
  expect(iniciarEnvioDaTentativa).toHaveBeenCalledTimes(1);
  expect(iniciarEnvioDaTentativa).toHaveBeenCalledWith('c1', 't1', { cargaKg: 70, repeticoes: 1, video: { tamanho: 1000, contentType: 'video/mp4', duracaoSegundos: 21 } });
  expect(confirmarTentativa).toHaveBeenCalledWith('c1', 't1');
  expect(enviandoAgora(chave)).toBe(false);
  expect(lerRascunho(chave)).toEqual({ id: 'id-novo', cargaKg: null, repeticoes: null, video: null });
});

test('a que já tinha chegado conta como enviada; outra falha guarda o rascunho com o mesmo id', async () => {
  (confirmarTentativa as jest.Mock).mockRejectedValueOnce(conflito('CAMPEONATO_ENVIOS_FECHADOS'));
  await expect(enviarTentativa('u1', 'c1', RASCUNHO)).rejects.toThrow();
  expect(lerRascunho(chave)).toBe(RASCUNHO);
  (iniciarEnvioDaTentativa as jest.Mock).mockRejectedValueOnce(conflito('TENTATIVA_JA_ENVIADA'));
  await enviarTentativa('u1', 'c1', RASCUNHO);
  expect(lerRascunho(chave).id).toBe('id-novo');
});

test('a falha da API vem com o texto dela; a queda diz que nada se perdeu', () => {
  expect(textoDaFalhaDoEnvio(conflito('CAMPEONATO_ENVIOS_FECHADOS'))).toBe('Mensagem da API.');
  expect(textoDaFalhaDoEnvio(new Error('Envio ao armazenamento recusado (503).'))).toContain('O que você preencheu continua aqui');
});

test('chegou ao servidor e o aparelho não apagou: a próxima tentativa começa com outro id', async () => {
  (apagarDoDeposito as jest.Mock).mockRejectedValueOnce(new Error('sem acesso'));
  await enviarTentativa('u1', 'c1', RASCUNHO);
  expect(lerRascunho(chave).id).toBe('id-novo');
});

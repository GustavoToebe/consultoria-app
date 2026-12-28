import { ErroApi } from '../api/cliente';
import { midiasDaSessaoDoAlunoLogado } from '../api/rotas';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import { type AnexosDoTreino, fotosDoTreino, guardarAnexosDoTreino, retirarAnexosDoTreino } from './anexosDoTreino';

/** O que a folha recebe do treino: a passagem em memória (uma vez, pela chave) e a lista das fotos do treino. */
jest.mock('../api/cliente', () => ({ ErroApi: jest.requireActual('@plataforma/web').ErroApi }));
jest.mock('../api/rotas', () => ({ midiasDaSessaoDoAlunoLogado: jest.fn(), arquivoDaFotoDaSessao: jest.fn() }));
jest.mock('../offline/arquivoDeMidia', () => ({ arquivoEmMemoria: () => null, carregarMidiaLocal: async () => undefined, midiaLocalDisponivel: () => true }));
let mockUid = 0;
jest.mock('../dominio/uid', () => ({ novoUid: () => `chave-${++mockUid}` }));

const local = (id: string, tipo: 'FOTO' | 'VIDEO' = 'FOTO'): MidiaPendente => ({
  id, sessaoConcluidaId: 's1', tipo, uriLocal: `file:///fotos/${id}.jpg`, tamanho: 1000, duracaoSegundos: null, estado: 'aguardando',
  tentativas: 0, proximaTentativaEm: null, motivo: null, criadaEm: `2026-10-19T10:0${id.length}:00Z`,
});
const anexos = (locais: MidiaPendente[], noServidor = true): AnexosDoTreino => ({ cartao: null, cartaoId: null, cartaoComFoto: false, sessaoId: 's1', locais, noServidor });
const listar = midiasDaSessaoDoAlunoLogado as jest.Mock;
const erro = (status: number) => new ErroApi(status, null, 'Falhou.');

beforeEach(() => listar.mockReset());

it('a passagem sai uma vez só e só com a chave certa', () => {
  const chave = guardarAnexosDoTreino(anexos([]));
  expect(retirarAnexosDoTreino('outra')).toBeNull();
  // A chave errada descarta a sobra.
  expect(retirarAnexosDoTreino(chave)).toBeNull();
  const nova = guardarAnexosDoTreino(anexos([]));
  expect(retirarAnexosDoTreino(nova)?.sessaoId).toBe('s1');
  expect(retirarAnexosDoTreino(nova)).toBeNull();
});

it('treino ainda na fila (404) e sem foto no aparelho: nenhuma foto, sem erro', async () => {
  listar.mockRejectedValue(erro(404));
  await expect(fotosDoTreino(anexos([]), true)).resolves.toEqual([]);
});

it('falha da lista sem foto no aparelho: o erro sobe (a folha mostra "Tentar de novo")', async () => {
  listar.mockRejectedValue(erro(500));
  await expect(fotosDoTreino(anexos([]), true)).rejects.toBeInstanceOf(ErroApi);
});

it('falha da lista com fotos no aparelho: mostra as do aparelho, nunca o vídeo', async () => {
  listar.mockRejectedValue(erro(500));
  await expect(fotosDoTreino(anexos([local('a'), local('v', 'VIDEO')]), true)).resolves.toEqual([{ id: 'a', uri: 'file:///fotos/a.jpg' }]);
});

it('sem internet: só as do aparelho, sem chamar a API', async () => {
  await expect(fotosDoTreino(anexos([local('a')]), false)).resolves.toEqual([{ id: 'a', uri: 'file:///fotos/a.jpg' }]);
  expect(listar).not.toHaveBeenCalled();
});

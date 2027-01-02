import type { DadosDoPost, Post } from '../api/posts';
import { novoPost, rascunhoDe } from './post';
import { postNoServidor, salvoHoje, situacaoDoPost } from './postNoServidor';

const MARCA = { nome: 'Consultoria Fictícia', corPrimaria: '#C8102E', fonteTitulo: 'PADRAO', logoUrl: null } as const;
const SEM_IA = { geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [] };
const DADOS = novoPost(MARCA, { titulo: 'Novo post' });
const gravado = (dados: DadosDoPost, versao: number): Post => ({ ...rascunhoDe(dados), ...SEM_IA, id: 'post-1', versao, atualizadoEm: '2026-12-24T15:28:00Z' });
const comLegenda = (legenda: string) => ({ ...DADOS, legenda });

function servidor() {
  return {
    criar: jest.fn(async (dados: DadosDoPost) => gravado(dados, 0)),
    salvar: jest.fn(async (_id: string, { versao, ...dados }: DadosDoPost & { versao: number }) => gravado(dados, versao + 1)),
    excluir: jest.fn(async () => undefined),
  };
}

test('abrir não vai ao servidor; clique duplo e ações juntas criam um post só', async () => {
  const rotas = servidor();
  const post = postNoServidor(rotas, null);
  expect(post.atual()).toBeNull();
  expect(rotas.criar).not.toHaveBeenCalled();
  const ids = await Promise.all([post.salvar(DADOS), post.salvar(DADOS), post.garantir(DADOS), post.garantir(DADOS)]);
  expect(new Set(ids.map((p) => p.id)).size).toBe(1);
  expect(rotas.criar).toHaveBeenCalledTimes(1);
  expect(rotas.salvar).not.toHaveBeenCalled();
});

test('um salvar espera o outro e usa a versão nova; sem mudança não vai à API', async () => {
  const rotas = servidor();
  const post = postNoServidor(rotas, gravado(DADOS, 3));
  await Promise.all([post.salvar(comLegenda('a')), post.salvar(comLegenda('b')), post.salvar(comLegenda('b'))]);
  expect(rotas.salvar.mock.calls.map(([, corpo]) => [corpo.legenda, corpo.versao])).toEqual([['a', 3], ['b', 4]]);
  await post.salvar(comLegenda('b'), 9);
  expect(rotas.salvar).toHaveBeenLastCalledWith('post-1', expect.objectContaining({ versao: 9 }));
});

test('a criação que falha pode ser repetida', async () => {
  const rotas = servidor();
  rotas.criar.mockRejectedValueOnce(new Error('sem conexão'));
  const post = postNoServidor(rotas, null);
  await expect(post.salvar(DADOS)).rejects.toThrow('sem conexão');
  await expect(post.salvar(DADOS)).resolves.toMatchObject({ id: 'post-1' });
});

test('descartar apaga o que existe ou está sendo criado, e nada o cria depois', async () => {
  const rotas = servidor();
  const post = postNoServidor(rotas, null);
  void post.garantir(DADOS);
  await post.descartar();
  expect(rotas.excluir).toHaveBeenCalledWith('post-1', 0);
  await expect(post.garantir(DADOS)).rejects.toThrow();
  const vazio = servidor();
  await postNoServidor(vazio, null).descartar();
  expect(vazio.excluir).not.toHaveBeenCalled();
});

test('a situação: novo até salvar ou baixar, e só pergunta com algo a perder', () => {
  const salvo = gravado(DADOS, 0);
  expect(situacaoDoPost({ rascunho: DADOS, base: DADOS, salvo: null, guardado: false })).toEqual({ situacao: 'novo', perdeAoSair: false });
  expect(situacaoDoPost({ rascunho: comLegenda('a'), base: DADOS, salvo: null, guardado: false })).toEqual({ situacao: 'novo', perdeAoSair: true });
  // Existe no servidor só por causa de uma imagem ou do texto com IA.
  expect(situacaoDoPost({ rascunho: DADOS, base: DADOS, salvo, guardado: false })).toEqual({ situacao: 'novo', perdeAoSair: true });
  expect(situacaoDoPost({ rascunho: DADOS, base: DADOS, salvo, guardado: true })).toEqual({ situacao: 'salvo', perdeAoSair: false });
  expect(situacaoDoPost({ rascunho: comLegenda('a'), base: DADOS, salvo, guardado: true })).toEqual({ situacao: 'pendente', perdeAoSair: true });
});

test('a hora do salvo só no próprio dia', () => {
  const agora = new Date(2026, 11, 24, 18, 0);
  expect(salvoHoje(new Date(2026, 11, 24, 12, 28).toISOString(), agora)?.getHours()).toBe(12);
  expect(salvoHoje(new Date(2026, 11, 23, 12, 28).toISOString(), agora)).toBeNull();
  expect(salvoHoje(undefined, agora)).toBeNull();
});

test('o trecho conferido só vai junto de texto de aluno e depois de a pessoa conferir', async () => {
  const comAluno = novoPost(MARCA, { titulo: 'Feedbacks', paginas: [{ tipo: 'FEEDBACKS', itens: ['Muito bom'], origens: ['x'] }] });
  const rotas = servidor();
  await postNoServidor(rotas, null, true).salvar(comAluno);
  expect(rotas.criar).toHaveBeenLastCalledWith(expect.objectContaining({ trechoConferido: true }));
  await postNoServidor(rotas, null, true).salvar(DADOS);
  expect(rotas.criar.mock.lastCall![0]).not.toHaveProperty('trechoConferido');
  const post = postNoServidor(rotas, gravado(DADOS, 1));
  await post.salvar(comAluno);
  expect(rotas.salvar.mock.lastCall![1]).not.toHaveProperty('trechoConferido');
  post.conferir();
  await post.salvar({ ...comAluno, legenda: 'outra' });
  expect(rotas.salvar.mock.lastCall![1]).toHaveProperty('trechoConferido', true);
});

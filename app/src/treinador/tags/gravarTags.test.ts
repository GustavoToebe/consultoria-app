import { ErroApi } from '@plataforma/web';

import { criarTagDeAluno, definirTagsDoAluno, listarTagsDeAlunos } from '../../api/tagsDeAlunos';
import type { TagDeAluno } from '../../api/tipos';
import { tagNova } from '../../dominio/tagsDeAluno';
import { gravarTags } from './gravarTags';

jest.mock('../../api/tagsDeAlunos', () => ({ criarTagDeAluno: jest.fn(), definirTagsDoAluno: jest.fn(() => Promise.resolve([])), listarTagsDeAlunos: jest.fn() }));

const antiga: TagDeAluno = { id: 't1', nome: 'Online', cor: '#6B7280' };
const nova = tagNova('Retorno', [antiga]);
const daApi = { ...nova, id: 't2', totalAlunos: 0, versao: 0 };

beforeEach(() => jest.clearAllMocks());

it('sem tag nova só troca as do aluno', async () => {
  await gravarTags('a1', [antiga]);
  expect(criarTagDeAluno).not.toHaveBeenCalled();
  expect(definirTagsDoAluno).toHaveBeenCalledWith('a1', ['t1']);
});

it('cria a nova antes e usa o id da API', async () => {
  jest.mocked(criarTagDeAluno).mockResolvedValue(daApi);
  await gravarTags('a1', [antiga, nova]);
  expect(criarTagDeAluno).toHaveBeenCalledWith({ nome: 'Retorno', cor: nova.cor });
  expect(definirTagsDoAluno).toHaveBeenCalledWith('a1', ['t1', 't2']);
});

it('nome que já existe: usa a que está lá, sem repetir o id; outro erro sobe e nada é trocado', async () => {
  jest.mocked(criarTagDeAluno).mockRejectedValue(new ErroApi(409, 'TAG_NOME_EM_USO', 'Já existe.'));
  jest.mocked(listarTagsDeAlunos).mockResolvedValue([{ ...daApi, nome: 'RETORNO' }]);
  await gravarTags('a1', [{ ...antiga, id: 't2' }, nova]);
  expect(definirTagsDoAluno).toHaveBeenCalledWith('a1', ['t2']);

  jest.mocked(criarTagDeAluno).mockRejectedValue(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'));
  await expect(gravarTags('a1', [nova])).rejects.toThrow('Sem conexão.');
  expect(definirTagsDoAluno).toHaveBeenCalledTimes(1);
});

/** "Sair e apagar deste aparelho" (e conta excluída): nada no localStorage nem no SQLite; a mídia da web tem o teste dela. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { emMemoria } from './armazenamento';
import { apagarDoDeposito } from './depositoDeRascunhos';
import { fabricaNode } from './bancoNode.apoioTeste';
import { limparDadosDoAluno } from './limparDadosDoAluno';
import { RepositorioChaveValor, type DadosRegistro } from './repositorioLocal';
import { RepositorioSqlite } from './repositorioSqlite';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../aluno/atualizacao/lembretes', () => ({ cancelarLembretesAtualizacao: jest.fn(async () => undefined) }));
jest.mock('../aluno/compromissos/lembretes', () => ({ encerrarLembretesDeCompromisso: jest.fn(async () => undefined) }));
jest.mock('../aluno/treinoForaDoApp/notificacoes', () => ({ removerNotificacoesDoTreino: jest.fn(async () => undefined) }));
jest.mock('../aluno/atualizacao/fotos/fotosLocais', () => ({ apagarTodasAsFotosLocais: jest.fn(async () => undefined) }));
jest.mock('../aluno/atualizacao/fotos/configuracaoSalva', () => ({ esquecerConfiguracaoDeFotos: jest.fn(async () => undefined) }));
jest.mock('./arquivoDeMidia', () => ({ apagarTodasAsMidiasLocais: jest.fn(async () => undefined) }));
jest.mock('./abrirRepositorio', () => ({ abrirRepositorio: jest.fn() }));
jest.mock('./depositoDeRascunhos', () => ({ gravarNoDeposito: jest.fn(), apagarDoDeposito: jest.fn(async () => undefined), lerDoDeposito: jest.fn(async () => []) }));

const serie: DadosRegistro = {
  planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid: 'serie', exercicioId: 'x1', trabalho: false,
  data: '2026-12-30', carga: 20, repeticoes: 8, concluida: true, observacao: 'observação fictícia', etapas: null, referenciaCarga: null, referenciaOrigem: null,
};
const TABELAS = ['kv', 'registro', 'registro_mobilidade', 'sessao_concluida', 'agua_do_dia', 'marcacao_da_dieta', 'registro_cardio', 'nota_de_exercicio', 'midia_pendente', 'carga_trabalho', 'inicio_do_treino'];

async function comDados(repositorio: RepositorioSqlite | RepositorioChaveValor) {
  await repositorio.registrar(serie);
  await repositorio.registrarAgua({ data: '2026-12-30', aguaMl: 500, registros: [] });
  await repositorio.salvarRascunhoDeSerie('chave', { carga: '20' } as never, '2026-12-30T10:00:00Z');
  await repositorio.salvarRascunhoAnamnese('a1', { questionarioVersaoId: 'q', respostas: {} as never });
}

it('localStorage: nenhuma chave com o aluno sobra (preferências, soltas, fila retida); o outro aluno fica', async () => {
  await AsyncStorage.clear();
  const kv = { ler: (c: string) => AsyncStorage.getItem(c), gravar: (c: string, v: string) => AsyncStorage.setItem(c, v), apagar: (c: string[]) => AsyncStorage.multiRemove(c), chaves: async () => [...(await AsyncStorage.getAllKeys())] };
  const repositorio = new RepositorioChaveValor(kv, 'aluno-a', () => 'id');
  await comDados(repositorio);
  for (const chave of ['treinos:aluno-a:preferencias', 'treinos:aluno-a:planoVisto', 'treinos:nomes-da-troca-livre:aluno-a', 'treinos:compromisso:aluno-a:1']) await AsyncStorage.setItem(chave, 'x');
  await AsyncStorage.setItem('treinos:filasRetidas', '["aluno-a","aluno-b"]');
  await AsyncStorage.setItem('treinos:aluno-b:registros', '[]');
  // A marca que faz o app de computador tentar apagar o banco de novo não pode sair.
  await AsyncStorage.setItem('treinos:banco_a_apagar:c1:aluno-a', '1');

  await limparDadosDoAluno('aluno-a', 'excluida', repositorio);

  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(['treinos:aluno-b:registros', 'treinos:banco_a_apagar:c1:aluno-a', 'treinos:filasRetidas']);
  expect(await AsyncStorage.getItem('treinos:filasRetidas')).toBe('["aluno-b"]');
});

it('localStorage que não apaga: rejeita e o repositório volta a gravar', async () => {
  const kv = emMemoria();
  const repositorio = new RepositorioChaveValor({ ...kv, apagar: async () => Promise.reject(new Error('preso')) }, 'aluno-a', () => 'id');
  await repositorio.registrar(serie);
  await expect(repositorio.apagarTudo()).rejects.toThrow('preso');
  expect(await repositorio.listar()).toHaveLength(1);
});

it('SQLite: as tabelas saem vazias mesmo quando o arquivo não se deixa apagar', async () => {
  const fabrica = fabricaNode();
  const presa = { ...fabrica, apagar: async () => undefined };
  const repositorio = new RepositorioSqlite(presa, 'aluno-a', () => 'id');
  await comDados(repositorio);

  await repositorio.apagarTudo();

  const banco = fabrica.banco(fabrica.nomes()[0]!);
  for (const tabela of TABELAS) expect([tabela, await banco.todos(`select * from ${tabela}`)]).toEqual([tabela, []]);
});

it('SQLite que não esvazia: rejeita (não diz que apagou)', async () => {
  const fabrica = fabricaNode();
  let preso = false;
  const repositorio = new RepositorioSqlite({
    ...fabrica,
    abrir: async (nome) => {
      const conexao = await fabrica.abrir(nome);
      return { ...conexao, banco: { ...conexao.banco, transacao: (tarefa) => (preso ? Promise.reject(new Error('preso')) : conexao.banco.transacao(tarefa)) } };
    },
  }, 'aluno-a', () => 'id');
  await comDados(repositorio);
  preso = true;
  await expect(repositorio.apagarTudo()).rejects.toThrow('preso');
});

it('rascunho do campeonato que não sai: a conta excluída rejeita (o resto sai mesmo assim); no "Sair" segue', async () => {
  const repositorio = new RepositorioChaveValor(emMemoria(), 'aluno-a', () => 'id');
  await repositorio.registrar(serie);
  jest.mocked(apagarDoDeposito).mockRejectedValueOnce(new Error('preso'));
  await expect(limparDadosDoAluno('aluno-a', 'excluida', repositorio)).rejects.toThrow('preso');
  expect(await repositorio.listar()).toEqual([]);
  jest.mocked(apagarDoDeposito).mockRejectedValueOnce(new Error('preso'));
  await expect(limparDadosDoAluno('aluno-a', 'sair', new RepositorioChaveValor(emMemoria(), 'aluno-a', () => 'id'))).resolves.toBeUndefined();
});

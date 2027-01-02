import { cancelarLembretesAtualizacao } from '../aluno/atualizacao/lembretes';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import { removerNotificacoesDoTreino } from '../aluno/treinoForaDoApp/notificacoes';
import { apagarTodasAsMidiasLocais } from './arquivoDeMidia';
import { esquecerFilaRetida, registrarFilaRetida } from './filasRetidas';
import { limparDadosDoAluno } from './limparDadosDoAluno';
import { apagarRascunhosDeTentativa } from './rascunhosDeTentativa';
import type { RepositorioLocal } from './repositorioLocal';

/** Fim da sessão (sair, recusada, conta excluída): os lembretes locais (atualização e compromisso) são cancelados, o resto vem das outras camadas. */
jest.mock('../aluno/atualizacao/lembretes', () => ({ cancelarLembretesAtualizacao: jest.fn(() => Promise.resolve()) }));
jest.mock('../aluno/compromissos/lembretes', () => ({ encerrarLembretesDeCompromisso: jest.fn(() => Promise.resolve()) }));
jest.mock('../aluno/treinoForaDoApp/notificacoes', () => ({ removerNotificacoesDoTreino: jest.fn(() => Promise.resolve()) }));
jest.mock('../aluno/atualizacao/fotos/fotosLocais', () => ({ apagarTodasAsFotosLocais: jest.fn(() => Promise.resolve()) }));
jest.mock('../aluno/atualizacao/fotos/configuracaoSalva', () => ({ esquecerConfiguracaoDeFotos: jest.fn(() => Promise.resolve()) }));
jest.mock('./arquivoDeMidia', () => ({ apagarTodasAsMidiasLocais: jest.fn() }));
jest.mock('./filasRetidas', () => ({ registrarFilaRetida: jest.fn(() => Promise.resolve()), esquecerFilaRetida: jest.fn(() => Promise.resolve()) }));
jest.mock('./armazenamento', () => ({ asyncStorage: { chaves: async () => [], apagar: async () => undefined } }));
jest.mock('./abrirRepositorio', () => ({ abrirRepositorio: jest.fn() }));
jest.mock('./rascunhosDeTentativa', () => ({ apagarRascunhosDeTentativa: jest.fn(() => Promise.resolve()) }));

function repositorioFalso() {
  return { apagarTudo: jest.fn(() => Promise.resolve()), reterSoAFila: jest.fn(() => Promise.resolve()), fechar: jest.fn(() => Promise.resolve()) };
}

beforeEach(() => jest.clearAllMocks());

describe('limparDadosDoAluno', () => {
  it.each(['sair', 'recusada', 'excluida'] as const)('cancela os lembretes de compromisso do usuário (%s)', async (motivo) => {
    const repo = repositorioFalso();
    await limparDadosDoAluno('u1', motivo, repo as unknown as RepositorioLocal);
    expect(cancelarLembretesAtualizacao).toHaveBeenCalledWith('u1');
    expect(encerrarLembretesDeCompromisso).toHaveBeenCalledWith('u1');
    // a fixa do treino em andamento e o aviso do descanso não sobram para o próximo usuário do aparelho
    expect(removerNotificacoesDoTreino).toHaveBeenCalledWith('u1');
    expect(motivo === 'excluida' ? repo.apagarTudo : repo.reterSoAFila).toHaveBeenCalledTimes(1);
    // O rascunho do campeonato não é fila de envio: sai em toda saída, como o da atualização.
    expect(apagarRascunhosDeTentativa).toHaveBeenCalledWith('u1');
  });

  it.each(['sair', 'recusada'] as const)('os arquivos de foto e vídeo por enviar ficam com a fila (%s)', async (motivo) => {
    await limparDadosDoAluno('u1', motivo, repositorioFalso() as unknown as RepositorioLocal);
    expect(apagarTodasAsMidiasLocais).not.toHaveBeenCalled();
  });

  it('conta excluída apaga a pasta das fotos e vídeos do treino e uma falha nela não impede o resto', async () => {
    const repo = repositorioFalso();
    await limparDadosDoAluno('u1', 'excluida', repo as unknown as RepositorioLocal);
    expect(apagarTodasAsMidiasLocais).toHaveBeenCalledWith('u1');
    jest.mocked(apagarTodasAsMidiasLocais).mockImplementationOnce(() => {
      throw new Error('sem acesso');
    });
    const outro = repositorioFalso();
    await expect(limparDadosDoAluno('u1', 'excluida', outro as unknown as RepositorioLocal)).rejects.toThrow('sem acesso');
    expect(outro.apagarTudo).toHaveBeenCalledTimes(1);
  });

  it('conta excluída: o repositório sai por último, para uma falha antes não o deixar encerrado com a pessoa logada', async () => {
    jest.mocked(esquecerFilaRetida).mockRejectedValueOnce(new Error('sem espaço'));
    const repo = repositorioFalso();
    await expect(limparDadosDoAluno('u1', 'excluida', repo as unknown as RepositorioLocal)).rejects.toThrow('sem espaço');
    expect(repo.apagarTudo).not.toHaveBeenCalled();
  });

  it('conta excluída: repositório que não apaga volta à lista das filas retidas, para a varredura ainda o achar', async () => {
    const repo = repositorioFalso();
    repo.apagarTudo.mockRejectedValueOnce(new Error('banco preso'));
    await expect(limparDadosDoAluno('u1', 'excluida', repo as unknown as RepositorioLocal)).rejects.toThrow('banco preso');
    expect(registrarFilaRetida).toHaveBeenCalledWith('u1');
  });

  it('só termina depois de apagada a mídia (a web recarrega logo depois)', async () => {
    let soltar!: () => void;
    jest.mocked(apagarTodasAsMidiasLocais).mockReturnValueOnce(new Promise<void>((ok) => (soltar = ok)));
    const repo = repositorioFalso();
    let terminou = false;
    const limpeza = limparDadosDoAluno('u1', 'excluida', repo as unknown as RepositorioLocal).then(() => (terminou = true));
    await new Promise((ok) => setTimeout(ok, 0));
    expect(terminou).toBe(false);
    soltar();
    await limpeza;
    expect(terminou).toBe(true);
  });

  it('falha ao cancelar os lembretes não impede de apagar o resto', async () => {
    jest.mocked(encerrarLembretesDeCompromisso).mockRejectedValueOnce(new Error('sem notificações'));
    jest.mocked(removerNotificacoesDoTreino).mockRejectedValueOnce(new Error('sem notificações'));
    const repo = repositorioFalso();
    await expect(limparDadosDoAluno('u1', 'sair', repo as unknown as RepositorioLocal)).resolves.toBeUndefined();
    expect(repo.reterSoAFila).toHaveBeenCalledTimes(1);
  });
});

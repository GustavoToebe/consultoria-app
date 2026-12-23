import { requisicao } from './cliente';
import { examesDaEquipe, examesDoProprioAluno } from './exames';

jest.mock('./cliente', () => ({ requisicao: jest.fn((caminho: string) => Promise.resolve(caminho)) }));
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('./anexarArquivoDoAparelho', () => ({ anexarArquivoDoAparelho: jest.fn() }));

const corpo = { dataColeta: '2026-10-19', laboratorio: null, marcadores: [] };

describe('rotas dos exames de sangue', () => {
  it('equipe: tudo sob /alunos/{id}/exames, com o id codificado', async () => {
    const f = examesDaEquipe('a/b');
    expect(f.daEquipe).toBe(true);
    await f.listar();
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames');
    await f.marcadores();
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames/marcadores');
    await f.criar(corpo);
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames', { metodo: 'POST', corpo });
    await f.alterar('e/1', corpo);
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames/e%2F1', { metodo: 'PUT', corpo });
    await f.remover('e1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames/e1', { metodo: 'DELETE' });
    await f.conferir?.('e1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/exames/e1/conferir', { metodo: 'POST' });
  });

  it('original: bytes com o token; a leitura responde na hora e sem repetir (o laudo vai ao provedor uma vez por toque)', async () => {
    const f = examesDaEquipe('a');
    await f.baixar('e1', 'q/1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a/exames/e1/arquivos/q%2F1', { binario: true, aceita: 'application/pdf,image/jpeg', limiteMs: 180000 });
    await f.lerExame('e1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a/exames/e1/ler', { metodo: 'POST', semRepetir: true });
    await f.leituras.buscar('l/1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a/exames/leituras/l%2F1');
    await f.lerArquivos([{ nome: 'exame.pdf', tipo: 'application/pdf', parte: new Blob(['%PDF-1.7']) }]);
    expect((requisicao as jest.Mock).mock.calls.at(-1)?.[0]).toBe('/alunos/a/exames/leituras');
  });

  it('cada arquivo é um POST multipart com o campo arquivo e sai um a um', async () => {
    const f = examesDaEquipe('a');
    await f.anexar('e1', { nome: 'exame.pdf', tipo: 'application/pdf', parte: new Blob(['%PDF-1.7']) });
    const chamada = (requisicao as jest.Mock).mock.calls.at(-1) as [string, { metodo: string; corpoBruto: FormData; limiteMs: number }];
    expect(chamada[0]).toBe('/alunos/a/exames/e1/arquivos');
    expect(chamada[1].metodo).toBe('POST');
    expect(chamada[1].corpoBruto.has('arquivo')).toBe(true);
    await f.removerArquivo('e1', 'q1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a/exames/e1/arquivos/q1', { metodo: 'DELETE' });
    await f.sugestoes?.();
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a/exames/sugestoes');
  });

  it('aluno: nenhuma rota leva id de aluno e ele não confere', async () => {
    const f = examesDoProprioAluno;
    expect(f.daEquipe).toBe(false);
    expect(f.conferir).toBeUndefined();
    expect(f.sugestoes).toBeUndefined();
    await f.listar();
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/exames');
    await f.criar(corpo);
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/exames', { metodo: 'POST', corpo });
    await f.marcadores();
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/exames/marcadores');
  });
});

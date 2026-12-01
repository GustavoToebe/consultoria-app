import { requisicao } from './cliente';
import {
  apagarMidiaDaSessao,
  arquivoDaFotoDaSessao,
  arquivoDaFotoParaTreinador,
  confirmarVideoDaSessao,
  enviarFotoDaSessao,
  enviarNotasDeExercicio,
  iniciarVideoDaSessao,
  linkDoVideoDaSessao,
  linkDoVideoParaTreinador,
  marcarNotasVistas,
  midiasDaSessaoDoAlunoLogado,
  midiasDaSessaoParaTreinador,
  notasDeExercicioDoAluno,
  notasDeExercicioDoAlunoParaTreinador,
  ultimasNotasDoAluno,
} from './rotas';

jest.mock('./cliente', () => ({ requisicao: jest.fn((caminho: string) => Promise.resolve(caminho)) }));

describe('notas do exercício (D5)', () => {
  it('o lote vai por POST e as leituras do aluno e do treinador têm o endereço do contrato', async () => {
    await enviarNotasDeExercicio([]);
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/notas-de-exercicio', { metodo: 'POST', corpo: { registros: [] } });
    await expect(notasDeExercicioDoAluno('2026-11-01', '2026-11-30')).resolves.toBe('/aluno/notas-de-exercicio?de=2026-11-01&ate=2026-11-30');
    await expect(ultimasNotasDoAluno()).resolves.toBe('/aluno/notas-de-exercicio/ultimas');
    await expect(notasDeExercicioDoAlunoParaTreinador('a/b', '2026-11-01', '2026-11-30')).resolves.toBe(
      '/alunos/a%2Fb/notas-de-exercicio?de=2026-11-01&ate=2026-11-30',
    );
  });

  it('o "Visto" das notas é um PUT próprio da sessão concluída, nunca efeito de GET', async () => {
    await marcarNotasVistas('a/b', 's/1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/a%2Fb/sessoes-concluidas/s%2F1/notas/visto', { metodo: 'PUT', corpo: {} });
  });
});

describe('mídia da sessão concluída (D6)', () => {
  it('foto: PUT multipart com o id da mídia; vídeo: iniciar e confirmar; ids sempre codificados', async () => {
    const dados = new FormData();
    await enviarFotoDaSessao('s/1', 'm1', dados);
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/sessoes-concluidas/s%2F1/midias/m1', { metodo: 'PUT', corpoBruto: dados, limiteMs: 60000 });
    await iniciarVideoDaSessao('s1', 'm2', { tamanho: 10, contentType: 'video/mp4', duracaoSegundos: 9 });
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/sessoes-concluidas/s1/midias/m2/video/iniciar', {
      metodo: 'POST',
      corpo: { tamanho: 10, contentType: 'video/mp4', duracaoSegundos: 9 },
    });
    await confirmarVideoDaSessao('s1', 'm2');
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/sessoes-concluidas/s1/midias/m2/video/confirmar', { metodo: 'POST', corpo: {} });
  });

  it('leitura e exclusão do aluno e leitura do treinador', async () => {
    await expect(midiasDaSessaoDoAlunoLogado('s1')).resolves.toBe('/aluno/sessoes-concluidas/s1/midias');
    await arquivoDaFotoDaSessao('s1', 'm1');
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/sessoes-concluidas/s1/midias/m1/arquivo', { binario: true, limiteMs: 60000 });
    await expect(linkDoVideoDaSessao('s1', 'm2')).resolves.toBe('/aluno/sessoes-concluidas/s1/midias/m2/link');
    await apagarMidiaDaSessao('s1', 'm1');
    expect(requisicao).toHaveBeenLastCalledWith('/aluno/sessoes-concluidas/s1/midias/m1', { metodo: 'DELETE' });
    await expect(midiasDaSessaoParaTreinador('al/1', 's1')).resolves.toBe('/alunos/al%2F1/sessoes-concluidas/s1/midias');
    await arquivoDaFotoParaTreinador('al1', 's1', 'm1');
    expect(requisicao).toHaveBeenLastCalledWith('/alunos/al1/sessoes-concluidas/s1/midias/m1/arquivo', { binario: true, limiteMs: 60000 });
    await expect(linkDoVideoParaTreinador('al1', 's1', 'm2')).resolves.toBe('/alunos/al1/sessoes-concluidas/s1/midias/m2/link');
  });
});

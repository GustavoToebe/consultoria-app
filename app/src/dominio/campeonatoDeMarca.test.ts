import type { Desafio, MarcaDoDesafio, TentativaDoCampeonato } from '../api/comunidadeTipos';
import {
  avisoAoParticipar, errosDaTentativa, foiCorrigida, formatoDeVideoAceito, meuResultado, motivoSemEnvio, oQueVale, placarDaCategoria, prazoDoEnvio, semCarga,
  textoDaMarca, textoDoMotivoDaRecusa, rascunhoJaEnviado, rascunhoVazio, retratoDoDesafio,
} from './campeonatoDeMarca';

const CARGA: MarcaDoDesafio = { exercicioId: 'e1', exercicioNome: 'Supino reto', criterio: 'CARGA', cargaDefinidaKg: null, tentativasMaximas: 3, placarEscondido: false, separaPorSexo: false };
const REPS: MarcaDoDesafio = { ...CARGA, criterio: 'REPETICOES', cargaDefinidaKg: 60 };
const CORPO: MarcaDoDesafio = { ...REPS, cargaDefinidaKg: 0 };
const tentativa = (extra: Partial<TentativaDoCampeonato> = {}): TentativaDoCampeonato => ({
  id: 't1', situacao: 'AGUARDANDO', cargaKg: 60, repeticoes: 1, cargaValidadaKg: null, repeticoesValidadas: null, motivo: null, observacao: null,
  enviadaEm: '2027-01-05T14:00:00Z', decididaEm: null, temVideo: true, ...extra,
});
const campeonato = (extra: Partial<Desafio> = {}): Desafio => ({
  id: 'd1', tipo: 'MARCA', titulo: 'Supino de janeiro', descricao: 'Pausa no peito.', premio: 'Camiseta', empate: '', inicio: '2027-01-04', fim: '2027-01-31',
  sincronizaAte: '2027-02-01T03:00:00Z', podId: null, podNome: null, situacao: 'EM_ANDAMENTO', participantes: 2, participando: true, placar: [],
  premioEntregueEm: null, revisao: null, paraConferir: [], marca: CARGA, podeParticipar: true, mostrarVideo: false, minhasTentativas: [], ...extra,
});

test('o prazo é a chegada ao servidor, no fim do último dia de Brasília', () => {
  expect(prazoDoEnvio(campeonato())).toBe('Até 31/01/2027, 23:59 (horário de Brasília). Vale a hora em que o vídeo chega ao servidor.');
});

test('antes de entrar, o aluno sabe o que os colegas veem', () => {
  expect(avisoAoParticipar(CARGA)).toContain('Os participantes veem o seu nome');
  expect(avisoAoParticipar({ placarEscondido: true, separaPorSexo: true })).toMatch(/^Depois do resultado.*feminino ou masculino/);
});

test('só envia no período, com tentativa sobrando; envio que não terminou não gasta', () => {
  const usadas = [tentativa({ situacao: 'RECUSADA' }), tentativa({ situacao: 'VALIDADA' })];
  expect(motivoSemEnvio(campeonato())).toBeNull();
  expect(motivoSemEnvio(campeonato({ minhasTentativas: [...usadas, tentativa({ situacao: 'ENVIANDO' })] }))).toBeNull();
  expect(motivoSemEnvio(campeonato({ minhasTentativas: [...usadas, tentativa()] }))).toBe('Você já usou as 3 tentativas.');
  expect(motivoSemEnvio(campeonato({ situacao: 'AGENDADO' }))).toBe('Os envios abrem em 04/01/2027.');
  expect(motivoSemEnvio(campeonato({ situacao: 'EM_VALIDACAO' }))).toBe('O prazo de envio acabou.');
  expect(motivoSemEnvio(campeonato({ podeParticipar: false }))).toContain('18 anos ou mais');
});

test('carga, repetições e vídeo são obrigatórios e respeitam o campeonato', () => {
  const vazio = { cargaKg: null, repeticoes: null, temVideo: false };
  expect([semCarga(CARGA), semCarga(REPS), semCarga(CORPO)]).toEqual([false, false, true]);
  expect(Object.keys(errosDaTentativa(vazio, CARGA, 'kg'))).toEqual(['cargaKg', 'repeticoes', 'video']);
  expect(Object.keys(errosDaTentativa(vazio, CORPO, 'kg'))).toEqual(['repeticoes', 'video']);
  expect(errosDaTentativa({ cargaKg: 60, repeticoes: 1, temVideo: true }, CARGA, 'kg')).toEqual({});
  expect(errosDaTentativa({ cargaKg: 59.5, repeticoes: 10, temVideo: true }, REPS, 'kg').cargaKg).toContain('60 kg');
  expect(errosDaTentativa({ cargaKg: 60.125, repeticoes: 1, temVideo: true }, CARGA, 'kg').cargaKg).toContain('2 casas');
  expect([formatoDeVideoAceito('video/mp4'), formatoDeVideoAceito('video/quicktime'), formatoDeVideoAceito('video/webm'), formatoDeVideoAceito(null)]).toEqual([true, true, false, true]);
});

test('o que vale e a marca dizem primeiro o que classifica, na unidade de quem lê', () => {
  expect([oQueVale(CARGA, 'kg'), oQueVale(REPS, 'kg'), oQueVale(CORPO, 'kg')]).toEqual(['Maior carga', 'Mais repetições com 60 kg', 'Mais repetições com o peso do corpo']);
  expect(textoDaMarca(62.5, 1, 'CARGA', 'kg')).toBe('62,5 kg · 1 repetição');
  expect(textoDaMarca(60, 12, 'REPETICOES', 'lb')).toBe('12 repetições · 132,3 lb');
  expect(textoDaMarca(0, 12, 'REPETICOES', 'kg')).toBe('12 repetições');
});

test('corrigida é a validada com valor diferente do enviado; motivo desconhecido não aparece cru', () => {
  expect(foiCorrigida(tentativa({ situacao: 'VALIDADA', cargaValidadaKg: 62.5, repeticoesValidadas: 1 }))).toBe(true);
  expect(foiCorrigida(tentativa({ situacao: 'VALIDADA', cargaValidadaKg: 60, repeticoesValidadas: 1 }))).toBe(false);
  expect([textoDoMotivoDaRecusa('TEVE_AJUDA'), textoDoMotivoDaRecusa('NOVO')]).toEqual(['Teve ajuda', 'Sem motivo informado']);
});

test('o placar da categoria usa a colocação dela, com empate', () => {
  const linha = { posicao: 1, nome: 'Ana', treinos: 0, voce: false, cargaKg: 60, repeticoes: 1 };
  const linhas = [
    { ...linha, nome: 'Beto', categoria: 'MASCULINO' as const, posicaoCategoria: 1 },
    { ...linha, posicao: 2, categoria: 'FEMININO' as const, posicaoCategoria: 1 },
    { ...linha, posicao: 2, nome: 'Bia', categoria: 'FEMININO' as const, posicaoCategoria: 1 },
    { ...linha, posicao: 4, nome: 'Sem categoria' },
  ];
  expect(placarDaCategoria(linhas, 'GERAL')).toHaveLength(4);
  expect(placarDaCategoria(linhas, 'FEMININO').map((l) => [l.nome, l.posicao])).toEqual([['Ana', 1], ['Bia', 1]]);
});

test('o resultado só depois de fechado, pela categoria quando há', () => {
  const eu = { posicao: 4, nome: 'Ana', treinos: 0, voce: true, cargaKg: 60, repeticoes: 1 };
  expect(meuResultado(campeonato({ placar: [eu] }))).toBeNull();
  expect(meuResultado(campeonato({ situacao: 'ENCERRADO', placar: [eu] }))).toBe('Você ficou em 4º lugar.');
  expect(meuResultado(campeonato({ situacao: 'ENCERRADO', placar: [{ ...eu, categoria: 'FEMININO', posicaoCategoria: 2 }] })))
    .toBe('Você ficou em 2º lugar no feminino e em 4º no geral. A medalha está no seu perfil da Comunidade.');
  expect(meuResultado(campeonato({ situacao: 'ENCERRADO' }))).toContain('nenhuma tentativa sua foi validada');
});

test('o rascunho guardado já foi enviado quando a tentativa dele saiu de "enviando"', () => {
  const d = campeonato({ minhasTentativas: [tentativa({ id: 'subindo', situacao: 'ENVIANDO' }), tentativa({ id: 'na-fila' })] });
  expect(rascunhoJaEnviado('na-fila', d)).toBe(true);
  expect(rascunhoJaEnviado('subindo', d)).toBe(false);
  expect(rascunhoJaEnviado('outra', d)).toBe(false);
});

test('o retrato guardado no aparelho não leva nada dos colegas nem texto da equipe, nem campo fora da lista', () => {
  const linha = { posicao: 1, nome: 'Colega', treinos: 0, voce: false };
  const recusada = tentativa({ situacao: 'RECUSADA', motivo: 'TEVE_AJUDA', observacao: 'texto da equipe', decididaEm: '2027-01-06T14:00:00Z' });
  const d = campeonato({ placar: [linha], revisao: 'anotação', minhasTentativas: [recusada], paraValidar: 2 });
  const comCampoNovo = <T extends object>(o: T) => ({ ...o, campoNovo: 'x' });
  const retrato = retratoDoDesafio(comCampoNovo({ ...d, marca: comCampoNovo(CARGA), minhasTentativas: [comCampoNovo(recusada)] }));
  expect(retrato).toEqual({
    ...d, paraValidar: undefined, placar: [], paraConferir: [], revisao: null,
    minhasTentativas: [{ ...recusada, motivo: null, observacao: null, decididaEm: null }],
  });
  expect(JSON.stringify(retrato)).not.toContain('campoNovo');
});

test('rascunho vazio não se guarda', () => {
  expect(rascunhoVazio({ cargaKg: null, repeticoes: null, video: null })).toBe(true);
  expect(rascunhoVazio({ cargaKg: 0, repeticoes: null, video: null })).toBe(false);
  expect(rascunhoVazio({ cargaKg: null, repeticoes: 1, video: null })).toBe(false);
});

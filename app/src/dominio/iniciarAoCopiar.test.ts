import type { PlanoResumo } from '../api/tipos';
import { ajudaDoIniciar, avisoDaPastaCopiada, motivoParaNaoIniciar, rotuloDaCopia, SEM_PLANO_PARA_INICIAR, textoDosTiposRepetidos } from './iniciarAoCopiar';

const HOJE = '2026-12-28';
const plano = (titulo: string, versaoPublicada = 1) => ({ id: titulo, titulo, versaoPublicada, rascunhoAlteradoDepoisDePublicar: false }) as PlanoResumo;
const tudo = () => true;
const semDieta = (codigo: string) => codigo !== 'DIETA_PUBLICAR';

it('o texto de apoio e o botão mudam com a data: hoje, passada e vazia são "agora"', () => {
  for (const inicio of [HOJE, '2026-12-01', null]) {
    expect(ajudaDoIniciar(inicio, HOJE)).toBe('O aluno passa a ver os planos novos agora.');
    expect(rotuloDaCopia('copiar', true, inicio, HOJE)).toBe('Copiar e iniciar');
  }
  expect(ajudaDoIniciar('2027-01-04', HOJE)).toBe('O aluno passa a ver em 04/01. Até lá, segue na pasta atual.');
  expect(rotuloDaCopia('copiar', true, '2027-01-04', HOJE)).toBe('Copiar e agendar');
  expect(rotuloDaCopia('copiar', false, '2027-01-04', HOJE)).toBe('Copiar');
  expect(rotuloDaCopia('renovar', true, '2027-01-04', HOJE)).toBe('Renovar e agendar');
  expect(rotuloDaCopia('renovar', false, null, HOJE)).toBe('Renovar para o próximo ciclo');
});

it('a permissão vale para cada tipo copiado, mesmo o já publicado; pasta vazia não inicia; lista desconhecida não trava', () => {
  const planos = { treino: [plano('A')], dieta: [plano('B')], mobilidade: [] };
  expect(motivoParaNaoIniciar(planos, tudo)).toBeNull();
  expect(motivoParaNaoIniciar(planos, semDieta)).toBe('Falta permissão para publicar a dieta.');
  expect(motivoParaNaoIniciar({ treino: [plano('A')], dieta: [], mobilidade: [] }, semDieta)).toBeNull();
  expect(motivoParaNaoIniciar({ treino: [], dieta: [], mobilidade: [] }, tudo)).toBe(SEM_PLANO_PARA_INICIAR);
  expect(motivoParaNaoIniciar({ treino: [], dieta: null, mobilidade: [] }, tudo)).toBeNull();
  expect(motivoParaNaoIniciar(null, tudo)).toBeNull();
});

it('diz qual tipo repetiu, com os nomes quando a lista chegou', () => {
  const planos = { treino: [plano('A'), plano('B')], dieta: [], mobilidade: [] };
  expect(textoDosTiposRepetidos([{ field: 'treino' }, { field: 'treino' }], planos))
    .toBe('Há mais de um treino nesta pasta (“A”, “B”). Para iniciar, só pode haver um plano de cada tipo.');
  expect(textoDosTiposRepetidos([{ field: 'dieta' }], null)).toBe('Há mais de uma dieta nesta pasta. Para iniciar, só pode haver um plano de cada tipo.');
});

it('o aviso diz iniciada, agendada ou rascunho, e cita a anterior só quando foi finalizada', () => {
  expect(avisoDaPastaCopiada({ titulo: '1.1', liberarEm: null }, true, true)).toBe('Pasta 1.1 iniciada. A anterior foi finalizada.');
  expect(avisoDaPastaCopiada({ titulo: '1.1', liberarEm: '2027-01-04' }, true, false)).toBe('Pasta 1.1 agendada para 04/01.');
  expect(avisoDaPastaCopiada({ titulo: '1.1', liberarEm: null }, false, false)).toBe('Pasta 1.1 criada como rascunho.');
});

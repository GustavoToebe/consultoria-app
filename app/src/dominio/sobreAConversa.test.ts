import type { SobreAConversa } from '../api/tipos';
import { alunoDesde, linhasDoSobre } from './sobreAConversa';

const base: SobreAConversa = { vinculo: 'ALUNO', alunoId: 'a1', inscricaoId: null, podeDesfazer: false, podeApagar: false, candidatos: [] };
const HOJE = '2026-12-30';

test('bloco ausente (sem permissão) não vira linha nenhuma', () => {
  expect(linhasDoSobre(base, HOJE)).toEqual([]);
});

test('blocos com dado', () => {
  expect(linhasDoSobre({
    ...base,
    ultimoTreino: { data: HOJE, sessao: 'Upper A', series: 24 },
    atualizacao: { id: 't1', data: '2026-12-21', esperandoRevisao: true },
    plano: { nome: 'Plano trimestral', proximoVencimento: '2027-01-30', diasDeAtraso: null },
    compromisso: { inicio: '2027-01-02T12:00:00Z', tipo: 'AVALIACAO' },
  }, HOJE)).toEqual([
    { id: 'treino', titulo: 'Último treino: hoje', detalhe: 'Upper A · 24 séries' },
    { id: 'atualizacao', titulo: 'Atualização de 21/12', selo: { texto: 'Esperando a sua revisão', tipo: 'atencao' } },
    { id: 'plano', titulo: 'Plano trimestral', selo: { texto: 'Em dia · vence em 30/01', tipo: 'sucesso' } },
    { id: 'compromisso', titulo: 'Próximo compromisso', detalhe: '02/01, 09:00 · Avaliação' },
  ]);
});

test('blocos permitidos e sem dado dizem isso, sem inventar', () => {
  expect(linhasDoSobre({
    ...base,
    ultimoTreino: { data: null, sessao: null, series: null },
    atualizacao: { id: null, data: null, esperandoRevisao: false },
    plano: { nome: null, proximoVencimento: null, diasDeAtraso: null },
    compromisso: { inicio: null, tipo: null },
  }, HOJE)).toEqual([
    { id: 'treino', titulo: 'Nenhum treino concluído', detalhe: 'Nos últimos 90 dias' },
    { id: 'atualizacao', titulo: 'Nenhuma atualização enviada' },
    { id: 'plano', titulo: 'Sem plano ativo' },
    { id: 'compromisso', titulo: 'Próximo compromisso', detalhe: 'Nada marcado' },
  ]);
});

test('atraso vence o "em dia" e conta no singular', () => {
  const [linha] = linhasDoSobre({ ...base, plano: { nome: 'Mensal', proximoVencimento: '2027-01-10', diasDeAtraso: 1 } }, HOJE);
  expect(linha.selo).toEqual({ texto: 'Atrasado há 1 dia', tipo: 'perigo' });
});

test('treino de outro dia mostra a data; atualização revisada não pede nada', () => {
  const linhas = linhasDoSobre({ ...base, ultimoTreino: { data: '2026-12-28', sessao: 'Lower', series: 1 }, atualizacao: { id: 't', data: '2026-12-21', esperandoRevisao: false } }, HOJE);
  expect(linhas[0]).toEqual({ id: 'treino', titulo: 'Último treino: 28/12', detalhe: 'Lower · 1 série' });
  expect(linhas[1].selo).toEqual({ texto: 'Revisada', tipo: 'neutro' });
});

test('"Aluno desde" é mês e ano', () => {
  expect(alunoDesde('2026-03-07')).toBe('Aluno desde 03/2026');
});

test('com a trava dos próprios alunos, o vazio diz que é só a própria agenda', () => {
  const [linha] = linhasDoSobre({ ...base, compromisso: { inicio: null, tipo: null } }, HOJE, true);
  expect(linha.detalhe).toBe('Nada marcado na sua agenda');
});

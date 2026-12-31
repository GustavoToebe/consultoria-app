import type { PastaResumo, PlanoResumo } from '../api/tipos';
import { acaoDeMover, confirmacaoDeMover, conteudoDaPasta, pastasDeDestino, type ListasDePlanos } from './moverPlano';

const HOJE = '2026-11-27';
const pasta = (id: string, extra: Partial<PastaResumo> = {}): PastaResumo =>
  ({ id, alunoId: 'a', titulo: id, inicio: '2026-12-01', fim: '2026-12-31', concluidaEm: null, liberarEm: null, atualizacoes: [], ...extra });
const plano = (id: string, pastaId: string, extra: Partial<PlanoResumo> = {}): PlanoResumo =>
  ({ id, alunoId: 'a', pastaId, titulo: id, inicio: '2026-11-16', fim: '2026-11-30', ativo: false, versaoPublicada: 0, publicadoEm: null,
    rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra });
const listas = (extra: Partial<ListasDePlanos> = {}): ListasDePlanos => ({ treino: [], dieta: [], mobilidade: [], ...extra });

test('destinos: só pastas abertas, sem a de origem', () => {
  const todas = [pasta('origem'), pasta('aberta'), pasta('fechada', { concluidaEm: '2026-11-01T12:00:00Z' })];
  expect(pastasDeDestino(todas, 'origem').map((p) => p.id)).toEqual(['aberta']);
});

test('o que cada pasta tem', () => {
  expect(conteudoDaPasta('p', listas({ dieta: [plano('d', 'p')] }))).toBe('Tem dieta, sem treino');
  expect(conteudoDaPasta('p', listas())).toBe('Sem treino e dieta');
  expect(conteudoDaPasta('p', listas({ treino: [plano('t', 'p')], dieta: [plano('d', 'p')], mobilidade: [plano('m', 'p')] }))).toBe('Tem treino, dieta e mobilidade');
  expect(conteudoDaPasta('p', listas({ treino: [plano('t', 'outra')], mobilidade: [plano('m', 'p')] }))).toBe('Tem mobilidade, sem treino e dieta');
});

test('lista desconhecida nunca vira "sem"', () => {
  expect(conteudoDaPasta('p', { treino: [], dieta: null, mobilidade: null })).toBe('Sem treino');
  expect(conteudoDaPasta('p', { treino: null, dieta: null, mobilidade: null })).toBeUndefined();
});

test('menu: agendado fica desabilitado com o motivo', () => {
  expect(acaoDeMover(plano('t', 'p'), HOJE)).toEqual({ detalhe: 'O mesmo plano, com o período da outra pasta.', desabilitado: false });
  expect(acaoDeMover(plano('t', 'p', { liberarEm: '2026-12-05' }), HOJE))
    .toEqual({ detalhe: 'Agendado para 05/12: use “Liberar agora” ou mova depois dessa data.', desabilitado: true });
});

test('confirmação: rascunho mostra só o período', () => {
  expect(confirmacaoDeMover('treino', plano('t', 'origem'), pasta('destino'), listas(), HOJE))
    .toEqual({ mensagem: 'O período passa de 16/11 a 30/11 para 01/12 a 31/12.', aviso: null });
});

test('confirmação: publicado e em uso dizem o que o aluno vê e que a Vigente muda', () => {
  const r = confirmacaoDeMover('treino', plano('t', 'origem', { versaoPublicada: 2, ativo: true }), pasta('destino'), listas(), HOJE);
  expect(r.mensagem).toBe('O período passa de 16/11 a 30/11 para 01/12 a 31/12. O aluno passa a ver o plano na pasta nova; o período que ele vê só muda quando você publicar de novo. É o plano em uso: a pasta de destino passa a ser a vigente.');
});

test('confirmação: mesmo período e destino sem período', () => {
  const igual = confirmacaoDeMover('dieta', plano('d', 'origem', { versaoPublicada: 1 }), pasta('destino', { inicio: '2026-11-16', fim: '2026-11-30' }), listas(), HOJE);
  expect(igual.mensagem).toBe('O período continua 16/11 a 30/11. O aluno passa a ver o plano na pasta nova.');
  expect(confirmacaoDeMover('treino', plano('t', 'origem'), pasta('destino', { inicio: null, fim: null }), listas(), HOJE).mensagem)
    .toBe('O período passa de 16/11 a 30/11 para sem período.');
  const semDatas = { inicio: null, fim: null };
  expect(confirmacaoDeMover('treino', plano('t', 'origem', semDatas), pasta('destino', semDatas), listas(), HOJE).mensagem).toBe('O plano continua sem período.');
});

test('a dieta em uso só define a vigente sem treino em uso', () => {
  const emUso = plano('d', 'origem', { ativo: true, versaoPublicada: 1 });
  const vigente = (l: ListasDePlanos) => confirmacaoDeMover('dieta', emUso, pasta('destino'), l, HOJE).mensagem.includes('vigente');
  expect(vigente(listas())).toBe(true);
  expect(vigente(listas({ treino: [plano('t', 'x', { ativo: true })] }))).toBe(false);
  expect(vigente(listas({ treino: null }))).toBe(false);
});

test('aviso de plano do mesmo tipo no destino', () => {
  const l = listas({ dieta: [plano('outra', 'destino')] });
  expect(confirmacaoDeMover('dieta', plano('d', 'origem'), pasta('destino'), l, HOJE).aviso)
    .toBe('A pasta de destino já tem dieta. As duas ficam nela, e o aluno vê a publicada por último.');
  expect(confirmacaoDeMover('treino', plano('t', 'origem'), pasta('destino'), l, HOJE).aviso).toBeNull();
  expect(confirmacaoDeMover('treino', plano('t', 'origem'), pasta('destino'), listas({ treino: [plano('o', 'destino')] }), HOJE).aviso)
    .toBe('A pasta de destino já tem treino. Os dois ficam nela, e o aluno vê o publicado por último.');
});

test('plano em uso indo para pasta sem fim: avisa que o aluno fica sem vigente, junto do aviso do mesmo tipo', () => {
  const emUso = plano('t', 'origem', { versaoPublicada: 2, ativo: true });
  const semFim = pasta('destino', { fim: null });
  const aviso = 'É o plano em uso e a pasta de destino não tem fim: o aluno fica sem pasta vigente e sem atualização.';
  expect(confirmacaoDeMover('treino', emUso, semFim, listas(), HOJE).aviso).toBe(aviso);
  expect(confirmacaoDeMover('treino', emUso, semFim, listas({ treino: [plano('outro', 'destino')] }), HOJE).aviso)
    .toMatch(new RegExp(`^${aviso}\nA pasta de destino já tem treino\\.`));
  // Sem ser o que define a vigente (rascunho, ou dieta com treino em uso), não há o que avisar.
  expect(confirmacaoDeMover('treino', plano('t', 'origem'), semFim, listas(), HOJE).aviso).toBeNull();
  expect(confirmacaoDeMover('dieta', emUso, semFim, listas({ treino: [plano('x', 'origem', { ativo: true })] }), HOJE).aviso).toBeNull();
});

test('destino com publicado do mesmo tipo: não promete que o aluno vê o plano movido', () => {
  const movido = plano('t', 'origem', { versaoPublicada: 2 });
  const l = listas({ treino: [plano('outro', 'destino', { versaoPublicada: 1 })] });
  expect(confirmacaoDeMover('treino', movido, pasta('destino'), l, HOJE).mensagem)
    .toBe('O período passa de 16/11 a 30/11 para 01/12 a 31/12. O período que ele vê só muda quando você publicar de novo.');
  expect(confirmacaoDeMover('treino', movido, pasta('destino', { inicio: '2026-11-16', fim: '2026-11-30' }), l, HOJE).mensagem)
    .toBe('O período continua 16/11 a 30/11.');
});

test('plano publicado saindo de pasta finalizada ou com atualização respondida: avisa que deixam de contar', () => {
  const publicado = plano('t', 'origem', { versaoPublicada: 1 });
  const aviso = (p: PlanoResumo, origem: PastaResumo) => confirmacaoDeMover('treino', p, pasta('destino'), listas(), HOJE, origem).aviso;
  const texto = 'As atualizações já respondidas e os Números desta pasta deixam de contar este plano.';
  const finalizada = pasta('origem', { concluidaEm: '2026-11-20T12:00:00Z' });
  const respondida = pasta('origem', { atualizacaoRespondida: true });
  expect(aviso(publicado, finalizada)).toBe(texto);
  expect(aviso(publicado, respondida)).toBe(texto);
  expect(aviso(publicado, pasta('origem'))).toBeNull();
  expect(aviso(plano('t', 'origem'), finalizada)).toBeNull();
  expect(aviso(plano('t', 'origem'), respondida)).toBeNull();
});

import { AJUDA_FINALIZAR_ORIGEM, avisoDaCopia, corpoDaCopia, FINALIZAR_ORIGEM_INICIAL, podeOferecerFinalizar, ROTULO_FINALIZAR_ORIGEM } from './finalizarAoCopiar';

const DADOS = { titulo: 'Plano 18', inicio: '2026-12-01', fim: '2026-12-15' };

it('oferece finalizar só quando a pasta de origem ainda não foi concluída', () => {
  expect(podeOferecerFinalizar({ concluidaEm: null })).toBe(true);
  expect(podeOferecerFinalizar({ concluidaEm: '2026-11-30T12:00:00Z' })).toBe(false);
});

it('a opção nasce marcada, com o rótulo e a linha de apoio fixos', () => {
  expect(FINALIZAR_ORIGEM_INICIAL).toBe(true);
  expect(ROTULO_FINALIZAR_ORIGEM).toBe('Finalizar a pasta atual');
  expect(AJUDA_FINALIZAR_ORIGEM).toBe('A pasta atual passa a constar como concluída. O aluno só passa a ver os planos novos quando você publicar.');
});

it('o corpo leva finalizarOrigem explícito quando a opção foi oferecida e o omite quando não', () => {
  const aberta = { concluidaEm: null };
  expect(corpoDaCopia(DADOS, aberta, true)).toEqual({ ...DADOS, finalizarOrigem: true });
  expect(corpoDaCopia(DADOS, aberta, false)).toEqual({ ...DADOS, finalizarOrigem: false });
  // Origem já concluída: a opção não aparece, e o campo não vai (mesmo que o estado ainda diga marcado).
  const concluida = corpoDaCopia(DADOS, { concluidaEm: '2026-11-30T12:00:00Z' }, true);
  expect(concluida).toEqual(DADOS);
  expect(concluida).not.toHaveProperty('finalizarOrigem');
});

it('os avisos dizem se a anterior foi finalizada e citam a mobilidade na cópia', () => {
  expect(avisoDaCopia('renovar', true)).toBe('Pasta renovada e a anterior finalizada. Os planos vieram como rascunho.');
  expect(avisoDaCopia('copiar', true)).toBe('Pasta copiada e a anterior finalizada. Os planos vieram como rascunho.');
  expect(avisoDaCopia('renovar', false)).toBe('Pasta renovada. Os planos vieram como rascunho.');
  expect(avisoDaCopia('copiar', false)).toBe('Pasta replicada com os treinos, dietas e mobilidades.');
});

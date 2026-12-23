import { definir, ESQUEMA, resolver, trocarModelo, type ConfigPdf } from './configuracaoPdf';
import { DOCUMENTOS_DO_PDF, linhasDasSecoes, mostrarSecao, moverSecao, resumoDasSecoes, secoesVisiveis } from './secoesDoPdf';

const classico = trocarModelo('CLASSICO');
const valoresDe = (c: ConfigPdf) => resolver(c.modelo, c.sobrescritas);

it.each(DOCUMENTOS_DO_PDF)('%s: toda seção tem nome, e só não se esconde a que diz por quê', (doc) => {
  const linhas = linhasDasSecoes(doc, valoresDe(classico));
  expect(linhas.map((l) => l.id)).toEqual(ESQUEMA[doc].ordem.varias);
  expect(linhas.every((l) => l.nome && l.visivel)).toBe(true);
  expect(linhas.filter((l) => !l.fixa).map((l) => l.id)).toEqual(ESQUEMA[doc].ocultas.varias);
});

it('mover muda só a ordem do documento, e voltar ao lugar volta ao padrão', () => {
  const movido = moverSecao(classico, 'treino', valoresDe(classico), 0, 4);
  expect(movido.sobrescritas).toEqual({ treino: { ordem: ['SESSOES', 'GLOSSARIO', 'INSTRUCOES', 'TEXTO', 'APRESENTACAO'] } });
  expect(moverSecao(movido, 'treino', valoresDe(movido), 4, 0)).toEqual(classico);
});

it('esconder tira do PDF e mostrar de novo volta ao padrão; a ordem dos toques não importa', () => {
  const esconder = (c: ConfigPdf, id: string) => mostrarSecao(c, 'dieta', valoresDe(c), id, false);
  const ab = esconder(esconder(classico, 'PESO'), 'SUPLEMENTOS');
  expect(ab).toEqual(esconder(esconder(classico, 'SUPLEMENTOS'), 'PESO'));
  expect(secoesVisiveis('dieta', valoresDe(ab))).toEqual(['IDENTIFICACAO', 'REFEICOES', 'ORIENTACOES', 'ERGOGENICOS', 'LISTA', 'TEXTO']);
  expect(linhasDasSecoes('dieta', valoresDe(ab)).filter((l) => !l.visivel).map((l) => l.id)).toEqual(['SUPLEMENTOS', 'PESO']);
  const devolta = mostrarSecao(mostrarSecao(ab, 'dieta', valoresDe(ab), 'PESO', true), 'dieta', valoresDe(esconder(classico, 'SUPLEMENTOS')), 'SUPLEMENTOS', true);
  expect(devolta).toEqual(classico);
});

it('o conteúdo principal não se esconde', () => {
  expect(mostrarSecao(classico, 'treino', valoresDe(classico), 'SESSOES', false)).toEqual(classico);
});

it('resumo do cartão fechado', () => {
  expect(resumoDasSecoes('cargas', valoresDe(classico))).toBe('Todas as seções');
  let c = mostrarSecao(classico, 'treino', valoresDe(classico), 'GLOSSARIO', false);
  expect(resumoDasSecoes('treino', valoresDe(c))).toBe('1 seção escondida');
  c = definir(definir(c, 'treino', 'textoLivre', 'Bom treino'), 'treino', 'paginaPorSessao', true);
  expect(resumoDasSecoes('treino', valoresDe(c))).toBe('1 seção escondida · com texto livre · uma sessão por página');
  expect(resumoDasSecoes('dieta', valoresDe(definir(classico, 'dieta', 'formaPadrao', 'DETALHADO')))).toBe('Todas as seções · detalhada');
});

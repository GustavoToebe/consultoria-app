import type { PlanoResumo } from '../api/tipos';
import { atalhosDosPlanos } from './atalhosDosPlanos';
import type { PlanosDaPasta } from './publicarPasta';

const plano = (id: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: 'a1', pastaId: 'f1', titulo: `Plano ${id}`, inicio: null, fim: null, ativo: false, versaoPublicada: 0,
  publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const sim = () => true;
const nao = () => false;
const atalhos = (planos: PlanosDaPasta, extra: Partial<Parameters<typeof atalhosDosPlanos>[0]> = {}) =>
  atalhosDosPlanos({ planos, le: sim, altera: sim, podeCriar: sim, falhou: {}, ...extra });
const resumo = (lista: ReturnType<typeof atalhosDosPlanos>) => lista.map((a) => [a.rotulo, a.acao.tipo]);

it('um plano abre direto no editor; sem plano, o botão cria', () => {
  const r = atalhos({ treino: [plano('t1')], dieta: [], mobilidade: [plano('m1')] });
  expect(resumo(r)).toEqual([['Treino', 'abrir'], ['Criar dieta', 'criar'], ['Mobilidade', 'abrir']]);
  expect(r[0]).toMatchObject({ nome: 'Treino: editar “Plano t1”', acao: { planoId: 't1', edita: true } });
});

it('vários: abre o que o aluno usa; sem nenhum em uso, abre a pasta em vez de escolher', () => {
  const r = atalhos({ treino: [plano('t1'), plano('t2', { ativo: true })], dieta: [plano('d1'), plano('d2')], mobilidade: [] });
  expect(r[0].acao).toEqual({ tipo: 'abrir', planoId: 't2', edita: true });
  expect(r[1]).toMatchObject({ rotulo: 'Dieta', nome: 'Dieta: ver os 2 planos da pasta', acao: { tipo: 'pasta' } });
});

it('lista a caminho ou que falhou nunca oferece criar (criaria um segundo plano)', () => {
  const r = atalhos({ treino: null, dieta: null, mobilidade: null }, { falhou: { dieta: true } });
  expect(resumo(r)).toEqual([['Treino', 'carregando'], ['Dieta', 'pasta'], ['Mobilidade', 'carregando']]);
});

it('permissões: quem só lê abre a visualização e não vê o criar; tipo que não lê não aparece', () => {
  const r = atalhos({ treino: [plano('t1')], dieta: null, mobilidade: [] }, { le: (t) => t !== 'dieta', altera: nao, podeCriar: nao });
  expect(r).toEqual([{ tipo: 'treino', rotulo: 'Treino', nome: 'Treino: ver “Plano t1”', acao: { tipo: 'abrir', planoId: 't1', edita: false } }]);
});

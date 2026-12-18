/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { MarcacoesDaDieta, RefeicaoDoDiaMarcado } from '../api/tipos';
import { marcacoesDaDietaParaTreinador } from '../api/rotas';
import { somarDias } from '../dominio/formatos';
import { diaDaMarcacao } from '../dominio/marcacaoDaDieta';
import { limparCacheDaSessao } from '../ui/cacheDaSessao';
import { CartaoAdesaoDaDieta } from './CartaoAdesaoDaDieta';

/** "Adesão da dieta" na ficha (18/12): os quatro estados e os textos decididos (nunca 0% sem dado). */
jest.mock('../api/rotas', () => ({ marcacoesDaDietaParaTreinador: jest.fn() }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../ui/Cartao', () => ({
  Cartao: ({ titulo, children }: { titulo: string; children?: unknown }) =>
    require('react').createElement(require('react-native').View, null, require('react').createElement(require('react-native').Text, null, titulo), children),
}));
jest.mock('../ui/Esqueleto', () => ({ Esqueleto: () => require('react').createElement(require('react-native').Text, null, 'carregando') }));
jest.mock('../ui/Estados', () => ({
  MensagemErro: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, `erro: ${texto}`),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { limparCacheDaSessao(); (marcacoesDaDietaParaTreinador as jest.Mock).mockReset(); });

const REFEICOES: RefeicaoDoDiaMarcado[] = [{ uid: 'r1', nome: 'Café da manhã', itens: 2 }, { uid: 'r2', nome: 'Jantar', itens: 2 }];
const marcado = (refeicaoUid: string, i: number) =>
  ({ refeicaoUid, opcaoUid: 'o1', itemUid: `${refeicaoUid}-${i}`, kcal: null, proteina: null, carboidrato: null, gordura: null, substituto: null });

async function montar(resposta: MarcacoesDaDieta | Error) {
  const busca = marcacoesDaDietaParaTreinador as jest.Mock;
  if (resposta instanceof Error) busca.mockRejectedValue(resposta); else busca.mockResolvedValue(resposta);
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<CartaoAdesaoDaDieta alunoId="aluno-1" />); });
  await act(async () => { await Promise.resolve(); });
  return r;
}
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));

it('busca os 7 dias que terminam hoje em Brasília', async () => {
  await montar({ ativa: true, dias: [] });
  const hoje = diaDaMarcacao();
  expect(marcacoesDaDietaParaTreinador).toHaveBeenCalledWith('aluno-1', somarDias(hoje, -6), hoje);
});

it('com a marcação desligada diz "Não usa marcação", sem percentual', async () => {
  const t = textos(await montar({ ativa: false, dias: [] }));
  expect(t).toContain('Não usa marcação');
  expect(t.join(' ')).not.toMatch(/%/);
});

it('ligada e sem dia marcado diz "Sem marcações nesta semana", sem percentual', async () => {
  const t = textos(await montar({ ativa: true, dias: [{ data: diaDaMarcacao(), marcados: [], refeicoes: [] }] }));
  expect(t).toContain('Sem marcações nesta semana');
  expect(t.join(' ')).not.toMatch(/%/);
});

it('com dados mostra o percentual, os dias e as refeições em parte (singular e plural)', async () => {
  const hoje = diaDaMarcacao();
  const t = textos(await montar({
    ativa: true,
    dias: [
      { data: somarDias(hoje, -2), marcados: [marcado('r1', 0), marcado('r2', 0), marcado('r2', 1)], refeicoes: REFEICOES },
      { data: somarDias(hoje, -1), marcados: [marcado('r1', 0), marcado('r2', 0)], refeicoes: REFEICOES },
    ],
  }));
  expect(t).toContain('63% dos alimentos marcados');
  expect(t).toContain('Marcou em 2 de 7 dias');
  expect(t).toContain('Refeições que mais ficaram em parte: Café da manhã (2 dias) · Jantar (1 dia)');
});

it('sem refeição em parte não mostra a linha', async () => {
  const t = textos(await montar({ ativa: true, dias: [{ data: diaDaMarcacao(), marcados: [marcado('r1', 0), marcado('r1', 1)], refeicoes: [REFEICOES[0]] }] }));
  expect(t).toContain('100% dos alimentos marcados');
  expect(t.join(' ')).not.toMatch(/em parte/);
});

it('falha na busca mostra o erro, sem números', async () => {
  const t = textos(await montar(new Error('falhou')));
  expect(t.some((x) => x.startsWith('erro: '))).toBe(true);
  expect(t.join(' ')).not.toMatch(/%/);
});

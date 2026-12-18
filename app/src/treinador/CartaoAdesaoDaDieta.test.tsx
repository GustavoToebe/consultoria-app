/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { MarcacoesDaDieta, RefeicaoDoDiaMarcado } from '../api/tipos';
import { marcacoesDaDietaParaTreinador } from '../api/rotas';
import { somarDias } from '../dominio/formatos';
import { diaDaMarcacao } from '../dominio/marcacaoDaDieta';
import { limparCacheDaSessao } from '../ui/cacheDaSessao';
import { CartaoAdesaoDaDieta } from './CartaoAdesaoDaDieta';

/** "Adesão da dieta" na ficha (18/12, por refeição): os quatro estados e os textos decididos (nunca zero sem dado). */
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

const REFEICOES: RefeicaoDoDiaMarcado[] = [{ uid: 'r1', nome: 'Café da manhã', itens: 2 }, { uid: 'r2', nome: 'Almoço', itens: 2 }, { uid: 'r3', nome: 'Jantar', itens: 1 }];
const marcada = (refeicaoUid: string) => ({ refeicaoUid, kcal: null, proteina: null, carboidrato: null, gordura: null });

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

it('com a marcação desligada diz "Não usa marcação", sem contagem', async () => {
  const t = textos(await montar({ ativa: false, dias: [] }));
  expect(t).toContain('Não usa marcação');
  expect(t).toContain('O aluno desligou “Marcar refeições feitas” no app.');
  expect(t.join(' ')).not.toMatch(/ de \d+ refei/);
});

it('ligada e sem dia marcado diz "Sem marcações nesta semana", sem contagem', async () => {
  const t = textos(await montar({ ativa: true, dias: [{ data: diaDaMarcacao(), refeicoesMarcadas: [], refeicoes: [] }] }));
  expect(t).toContain('Sem marcações nesta semana');
  expect(t.join(' ')).not.toMatch(/ de \d+ refei/);
});

it('com dados mostra as refeições feitas da semana e os dias, sem percentual nem "em parte"', async () => {
  const hoje = diaDaMarcacao();
  const t = textos(await montar({
    ativa: true,
    dias: [
      { data: somarDias(hoje, -2), refeicoesMarcadas: [marcada('r1'), marcada('r2'), marcada('r3')], refeicoes: REFEICOES },
      { data: somarDias(hoje, -1), refeicoesMarcadas: [marcada('r1')], refeicoes: REFEICOES },
      { data: hoje, refeicoesMarcadas: [marcada('r2'), marcada('r3')], refeicoes: REFEICOES },
    ],
  }));
  expect(t).toContain('6 de 9 refeições na semana');
  expect(t).toContain('Marcou em 3 de 7 dias');
  expect(t.join(' ')).not.toMatch(/%|em parte|alimentos/);
});

it('uma refeição planejada fica no singular', async () => {
  const t = textos(await montar({ ativa: true, dias: [{ data: diaDaMarcacao(), refeicoesMarcadas: [marcada('r1')], refeicoes: [REFEICOES[0]] }] }));
  expect(t).toContain('1 de 1 refeição na semana');
  expect(t).toContain('Marcou em 1 de 7 dias');
});

it('falha na busca mostra o erro, sem números', async () => {
  const t = textos(await montar(new Error('falhou')));
  expect(t.some((x) => x.startsWith('erro: '))).toBe(true);
  expect(t.join(' ')).not.toMatch(/ de \d+ refei/);
});

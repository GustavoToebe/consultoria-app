/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Exame } from '../api/exames';
import { ItemDoExame } from './ItemDoExame';

/** O exame na lista: os valores como o laudo traz, "Fora da faixa no laudo" só quando marcado e as ações de cada papel. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto) }));
jest.mock('../ui/Divisor', () => ({ Divisor: () => null }));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, aoTocar }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel ?? rotulo, onPress: aoTocar }, require('react').createElement(require('react-native').Text, null, rotulo)),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const EXAME: Exame = {
  id: 'e1', dataColeta: '2026-09-10', laboratorio: 'Lab Fictício', origem: 'ALUNO', situacao: 'ENVIADO_PELO_ALUNO', conferidoEm: null,
  arquivos: [{ id: 'a1', tipo: 'PDF', tamanho: 1000 }], criadoEm: '2026-09-11T10:00:00Z',
  marcadores: [
    { id: 'm1', nome: 'Glicose', valor: '92', valorNumerico: 92, unidade: 'mg/dL', faixaDoLaudo: '70 a 99', foraDaFaixaNoLaudo: false },
    { id: 'm2', nome: 'Colesterol total', valor: '215', valorNumerico: 215, unidade: 'mg/dL', faixaDoLaudo: null, foraDaFaixaNoLaudo: true },
  ],
};
const acoes = { aoEditar: jest.fn(), aoVer: jest.fn(), aoBaixar: jest.fn(), aoConferir: jest.fn(), aoApagar: jest.fn(), aoLerComIa: jest.fn() };

async function montar(exame: Exame, daEquipe: boolean, leituraPorIa = false, podeAlterar = true) {
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<ItemDoExame exame={exame} daEquipe={daEquipe} podeAlterar={podeAlterar} leituraPorIa={leituraPorIa} ocupado={null} {...acoes} />); });
  const textos = r.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
  const botoes = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.onPress).map((n) => n.props.accessibilityLabel as string);
  return { r, textos, botoes };
}

it('mostra os valores do laudo e o aviso só no marcador que o laudo marcou', async () => {
  const { textos } = await montar(EXAME, true);
  expect(textos).toContain('92 mg/dL');
  expect(textos).toContain('Referência do laudo: 70 a 99');
  expect(textos.filter((t) => t === 'Fora da faixa no laudo')).toHaveLength(1);
  expect(textos).toContain('Enviado pelo aluno');
  expect(textos.join(' ').toLowerCase()).not.toMatch(/\b(alto|baixo|normal)\b/);
});

it('equipe confere e altera; sem leitura por IA ligada não há o botão', async () => {
  const { botoes } = await montar(EXAME, true);
  expect(botoes.some((b) => b.startsWith('Marcar o exame'))).toBe(true);
  expect(botoes.some((b) => b.startsWith('Editar'))).toBe(true);
  expect(botoes.some((b) => b.startsWith('Ler o laudo'))).toBe(false);
  expect((await montar(EXAME, true, true)).botoes.some((b) => b.startsWith('Ler o laudo'))).toBe(true);
});

it('o aluno não confere e, depois da conferência, não edita nem apaga nem lê com IA', async () => {
  const doAluno = (await montar(EXAME, false, true)).botoes;
  expect(doAluno.some((b) => b.startsWith('Marcar o exame'))).toBe(false);
  expect(doAluno.some((b) => b.startsWith('Editar'))).toBe(true);
  const conferido = (await montar({ ...EXAME, situacao: 'CONFERIDO' }, false, true)).botoes;
  expect(conferido).toHaveLength(2);
  expect(conferido[0].startsWith('Ver exame')).toBe(true);
  expect(conferido[1].startsWith('Baixar o original')).toBe(true);
});

it('equipe só com leitura vê e baixa, sem editar, conferir nem apagar', async () => {
  const { botoes } = await montar(EXAME, true, true, false);
  expect(botoes.map((b) => b.split(' ')[0])).toEqual(['Ver', 'Baixar']);
});

it('com vários arquivos, o botão abre a folha em vez de baixar um só', async () => {
  const { botoes, textos } = await montar({ ...EXAME, arquivos: [...EXAME.arquivos, { id: 'a2', tipo: 'JPEG', tamanho: 10 }] }, true);
  expect(textos).toContain('2 marcadores · 2 arquivos anexados');
  expect(botoes.some((b) => b.startsWith('Ver os 2 arquivos'))).toBe(true);
  expect(botoes.some((b) => b.startsWith('Baixar'))).toBe(false);
});

/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Atualizacao } from '../api/tipos';
import { proximaAtualizacao } from '../dominio/proximaAtualizacao';
import { ProximaAtualizacao } from './ProximaAtualizacao';

jest.mock('lucide-react-native', () => ({ CalendarDays: () => null }));
jest.mock('../ui/ItemDeLista', () => ({ ItemDeLista: (props: object) => require('react').createElement('ItemDeLista', props) }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const HOJE = '2026-10-19';
function montar(dataAtualizacao: string, fase: Atualizacao['fase'] = 'NENHUMA', larguraMaxima?: number) {
  const proxima = proximaAtualizacao({ dataAtualizacao, fase, atrasoAte: null } as Atualizacao, HOJE)!;
  let r!: ReactTestRenderer;
  act(() => { r = create(<ProximaAtualizacao proxima={proxima} larguraMaxima={larguraMaxima} />); });
  return r;
}
const item = (r: ReactTestRenderer) => r.root.find((n) => (n.type as unknown) === 'ItemDeLista');

it('com pasta ativa: item que abre a atualização, com a data e o prazo no nome acessível', () => {
  expect(item(montar('2026-10-26')).props).toMatchObject({
    titulo: 'Sua próxima atualização', href: '/aluno/atualizacao', rotulo: 'Sua próxima atualização: 26/10, em 7 dias. Ver a atualização',
  });
});

it('atrasada: a frase inteira no título, sem a data grande embaixo', () => {
  const r = montar('2026-10-17', 'ATRASADA');
  expect(item(r).props).toMatchObject({ titulo: 'Atualização marcada para\u00A017/10', children: null });
});

it('no computador a largura máxima vira o teto da faixa; no celular fica sem teto', () => {
  expect(montar('2026-10-26', 'NENHUMA', 666).toJSON()).toMatchObject({ props: { style: { width: 666, maxWidth: '100%' } } });
  // Sem teto o item é o próprio ItemDeLista (o mock), sem caixa em volta.
  expect(montar('2026-10-26').toJSON()).toMatchObject({ type: 'ItemDeLista' });
});

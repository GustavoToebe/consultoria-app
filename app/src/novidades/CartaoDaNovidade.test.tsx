/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CartaoDaNovidade } from './CartaoDaNovidade';
import { lerNovidade, type Novidade } from './leitura';

// Peças de fora com sessão, rota, tema ou vídeo: aqui só importa o que o cartão escreve e quando ele põe o ponto.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/Texto', () => {
  const { Text: T } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children, numberOfLines }: { children?: ReactNode; numberOfLines?: number }) => <T numberOfLines={numberOfLines}>{children}</T> };
});
jest.mock('../ui/Cartao', () => {
  const { View: V } = require('react-native') as typeof import('react-native');
  return { Cartao: ({ children }: { children?: ReactNode }) => <V>{children}</V> };
});
jest.mock('../ui/Botao', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return { Botao: ({ rotuloAcessivel, aoTocar }: { rotuloAcessivel?: string; aoTocar: () => void }) => <P accessibilityRole="button" accessibilityLabel={rotuloAcessivel} onPress={aoTocar} /> };
});
jest.mock('./PartesDaNovidade', () => {
  const { Text: T, View: V } = require('react-native') as typeof import('react-native');
  return {
    PontoNaoVista: ({ id }: { id: string }) => <V testID={`nao-vista-${id}`} />,
    SeloDoTipo: ({ tipo }: { tipo: string }) => <T>{tipo}</T>,
    ChipDaArea: ({ area }: { area: string }) => <T>{area}</T>,
    AbrirNoApp: () => null,
  };
});
jest.mock('./CorpoDaNovidade', () => ({ CorpoDaNovidade: () => null, LEITURA_DA_NOVIDADE: {} }));
jest.mock('./VideoDaNovidade', () => ({ VideoDaNovidade: () => null }));
jest.mock('./useVistoAoAparecer', () => ({ useVistoAoAparecer: () => () => undefined }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Uma novidade lida do arquivo como o gerador lê: o resumo traz a medida entre aspas escapadas do YAML. */
function novidadeComAspas(): Novidade {
  const conteudo = [
    '---',
    'id: nov-teste-medida',
    'data: 2026-12-08',
    'titulo: "Medida caseira na dieta"',
    'tipo: melhoria',
    'area: Dieta',
    'status: publicado',
    'resumo: "O item mostra a medida (\\"4 colheres de sopa (100 g)\\") ao lado do peso."',
    '---',
    'Corpo fictício.',
  ].join('\n');
  const { novidade, problemas } = lerNovidade('2026-12-08-medida.md', conteudo);
  expect(problemas).toEqual([]);
  if (!novidade) throw new Error('o arquivo de teste deveria ser válido');
  return novidade;
}

function montar(naoVista: boolean) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<CartaoDaNovidade novidade={novidadeComAspas()} aberta={false} naoVista={naoVista} aoAlternar={() => undefined} aoVer={() => undefined} />);
  });
  return r;
}

/** Todo texto escrito no cartão, cada `Text` com os filhos juntos. */
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').map((n) => [n.props.children].flat().join(''));

it('o resumo lido do arquivo aparece com as aspas, sem a barra do escape', () => {
  const todos = textos(montar(false));
  expect(todos).toContain('O item mostra a medida ("4 colheres de sopa (100 g)") ao lado do peso.');
  expect(todos.some((t) => t.includes('("4 colheres de sopa (100 g)")'))).toBe(true);
  expect(todos.filter((t) => t.includes('\\'))).toEqual([]);
});

it('fechado: resumo em até duas linhas e "Ler mais" com o título no nome', () => {
  const r = montar(false);
  const resumo = r.root.findAll((n) => String(n.type) === 'Text' && String(n.props.children).startsWith('O item mostra'))[0];
  expect(resumo.props.numberOfLines).toBe(2);
  expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Ler mais: Medida caseira na dieta' && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
});

it('a data vai no cabeçalho do cartão, junto dos selos, com o dia da semana', () => {
  const todos = textos(montar(false));
  expect(todos).toContain('08/12, ter');
  const cabecalho = todos.slice(0, 3);
  expect(cabecalho).toEqual(['melhoria', 'Dieta', '08/12, ter']);
});

it('o ponto "não vista" aparece só com naoVista', () => {
  const ponto = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.testID === 'nao-vista-nov-teste-medida' && String(n.type) === 'View').length;
  expect(ponto(montar(true))).toBe(1);
  expect(ponto(montar(false))).toBe(0);
});

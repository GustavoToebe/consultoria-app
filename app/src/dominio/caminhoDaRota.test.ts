import { caminhoDaRota } from './caminhoDaRota';

const caminho = (rota: Parameters<typeof caminhoDaRota>[1]) => caminhoDaRota('/treinador', rota);

test('nome do arquivo vira caminho: sem `index`, com os valores no lugar dos colchetes', () => {
  expect(caminho({ name: 'index' })).toBe('/treinador');
  expect(caminho({ name: 'sem-registro', params: { meus: 'false' } })).toBe('/treinador/sem-registro');
  expect(caminho({ name: 'alunos/index' })).toBe('/treinador/alunos');
  expect(caminho({ name: 'treinos/[id]/editar', params: { id: 'a1' } })).toBe('/treinador/treinos/a1/editar');
});

test('layout aninhado: `state` vale mais que `params.screen`, que pode ser o da ida anterior', () => {
  const ida = { screen: '[item]', params: { item: 'um' } };
  expect(caminho({ name: 'configuracoes', params: ida })).toBe('/treinador/configuracoes/um');
  expect(caminho({ name: 'configuracoes', params: ida, state: { routes: [{ name: 'index' }, { name: '[item]', params: { item: 'dois' } }] } })).toBe('/treinador/configuracoes/dois');
  expect(caminho({ name: 'configuracoes', params: ida, state: { index: 0, routes: [{ name: 'index' }] } })).toBe('/treinador/configuracoes');
});

test('`screen` vindo da query do endereço não troca a rota: só o roteador manda `params` como objeto', () => {
  expect(caminho({ name: 'index', params: { screen: 'perfil' } })).toBe('/treinador');
  expect(caminho({ name: 'index', params: { screen: 'perfil', params: 'x' } })).toBe('/treinador');
  expect(caminho({ name: 'index', params: { screen: 'perfil', params: ['x', 'y'] } })).toBe('/treinador');
});

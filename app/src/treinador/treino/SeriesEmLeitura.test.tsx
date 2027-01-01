/* eslint-disable @typescript-eslint/no-require-imports */
import { serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { SeriesEmLeitura } from './SeriesEmLeitura';
import type { LinhaDoBloco } from './TabelaDeBlocos';

/** O pedido de perfil na leitura: na linha da tabela quando dá para abrir; na nota, com o recado, na leitura direta. */
jest.mock('./TabelaDeBlocos', () => ({ LARGURA_DAS_COLUNAS: 0, TabelaDeBlocos: () => null }));
jest.mock('./SerieAbertaEmLeitura', () => ({ SerieAbertaEmLeitura: () => null }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/useCorDosTipos', () => ({ useCorDosTipos: () => ({ daSerie: () => ({}) }) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const divisao = (nome: string) => [{ nome, percentual: 100 }];
const series = [serie('s1'), serie('s2', { perfilDeResistencia: { divisao: divisao('Embaixo'), recado: 'Segure no alto' } })];

function linhas(direta: boolean): LinhaDoBloco[] {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<SeriesEmLeitura series={series} config={CONFIGURACAO_PADRAO} direta={direta} perfilDoExercicio={{ divisao: divisao('Em cima') }} />);
  });
  return raiz.root.findByType(require('./TabelaDeBlocos').TabelaDeBlocos).props.linhas as LinhaDoBloco[];
}

it('dá para abrir: a linha diz o pedido; o recado fica na série aberta', () => {
  expect(linhas(false).map((l) => l.perfil)).toEqual(['100%\u00a0em cima', '100%\u00a0embaixo']);
});

it('leitura direta: o pedido vai na nota, e o da própria série vem com o recado', () => {
  expect(linhas(true).map((l) => l.nota)).toEqual(['100%\u00a0em cima', '100%\u00a0embaixo · Recado: Segure no alto']);
});

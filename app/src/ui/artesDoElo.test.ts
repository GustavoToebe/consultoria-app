import { ENFEITES_DA_PATENTE, type CodigoDaPatente } from '../dominio/comemoracaoDaPatente';
import { ESTILOS_DO_ELO } from '../dominio/estilosDoElo';
import { ARTES_DO_ELO, arteDoElo } from './artesDoElo';

const ELOS = Object.keys(ENFEITES_DA_PATENTE) as CodigoDaPatente[];
const COM_ARTE = ESTILOS_DO_ELO.map((e) => e.id).filter((e) => e !== 'LAPIDADO');

test('todo estilo com arte tem a imagem de cada elo e divisão, e nenhuma sobra', () => {
  const nomes = COM_ARTE.flatMap((estilo) => ELOS.flatMap((codigo) => (codigo === 'LENDA' ? [null] : [1, 2, 3]).map((divisao) => arteDoElo(estilo, { codigo, divisao })?.nome)));
  expect(nomes.sort()).toEqual(Object.keys(ARTES_DO_ELO).sort());
});

test('sem divisão é a III, a Lenda não tem e o Lapidado (ou um estilo desconhecido) não tem imagem', () => {
  expect(arteDoElo('HALTER', { codigo: 'OURO' })?.nome).toBe('halter-ouro-3');
  expect(arteDoElo('HALTER', { codigo: 'LENDA', divisao: 3 })?.nome).toBe('halter-lenda');
  for (const estilo of ['LAPIDADO', 'NOVO_ESTILO', undefined, null]) expect(arteDoElo(estilo, { codigo: 'OURO', divisao: 1 })).toBeNull();
});

import { ESTILOS_DO_ELO, desenhoDoElo, estiloDoElo, liberarEstiloDoElo } from './estilosDoElo';

test('os cinco estilos, com o Lapidado primeiro', () => {
  expect(ESTILOS_DO_ELO.map((e) => e.rotulo)).toEqual(['Lapidado', 'Anilhas', 'Halter', 'Kettlebell', 'Cinturão']);
});

test('sem valor ou com valor desconhecido, é o Lapidado', () => {
  expect(estiloDoElo('HALTER')).toBe('HALTER');
  expect(estiloDoElo('NOVO_ESTILO')).toBe('LAPIDADO');
  expect(estiloDoElo(undefined)).toBe('LAPIDADO');
  expect(estiloDoElo(null)).toBe('LAPIDADO');
});

test('o nome da imagem leva estilo, elo e divisão; a Lenda não tem divisão e o Lapidado não tem imagem', () => {
  expect(desenhoDoElo('ANILHAS', { codigo: 'MESTRE', divisao: 2 })).toBe('anilhas-mestre-2');
  expect(desenhoDoElo('CINTURAO', { codigo: 'LENDA', divisao: null })).toBe('cinturao-lenda');
  expect(desenhoDoElo('LAPIDADO', { codigo: 'OURO', divisao: 1 })).toBeNull();
});

test('o treinador liga e desliga na ordem do catálogo, sem tirar o Lapidado', () => {
  expect(liberarEstiloDoElo(['LAPIDADO', 'CINTURAO'], 'ANILHAS', true)).toEqual(['LAPIDADO', 'ANILHAS', 'CINTURAO']);
  expect(liberarEstiloDoElo(['LAPIDADO', 'ANILHAS'], 'ANILHAS', false)).toEqual(['LAPIDADO']);
  expect(liberarEstiloDoElo(['LAPIDADO'], 'LAPIDADO', false)).toEqual(['LAPIDADO']);
});

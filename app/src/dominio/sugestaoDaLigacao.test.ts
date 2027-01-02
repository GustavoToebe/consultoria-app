import { sugestorDaLigacao } from './sugestaoDaLigacao';

const biblioteca = [
  { id: 'b1', nome: 'Supino reto com barra', modalidade: 'LIVRE' },
  { id: 'b2', nome: 'Rosca direta', modalidade: 'LIVRE' },
  { id: 'b3', nome: 'Bicicleta ergométrica', modalidade: 'CARDIO' },
];
const catalogo = [
  { id: 'c1', nome: 'Supino reto', cardio: false },
  { id: 'c2', nome: 'Rosca martelo com halteres', cardio: false },
  { id: 'c3', nome: 'Bicicleta ergométrica', cardio: true },
];
const apelidos = [{ tipo: 'EXERCICIO', termoOriginal: 'sup. fictício', valorMapeado: 'Rosca direta' }];
const sugerir = sugestorDaLigacao({ biblioteca, catalogo, apelidos });

describe('sugestorDaLigacao', () => {
  it('o dicionário da consultoria vem primeiro', () => {
    expect(sugerir('Sup. Fictício', false)).toEqual({ origem: 'dicionario', id: 'b2', nome: 'Rosca direta', nota: 1, segura: true });
  });

  it('a biblioteca segura vale mesmo havendo nome igual no catálogo', () => {
    expect(sugerir('Supino reto', false)).toMatchObject({ origem: 'biblioteca', id: 'b1', segura: true });
  });

  it('o catálogo padrão só quando a biblioteca não tem sugestão segura', () => {
    expect(sugerir('Rosca martelo', false)).toMatchObject({ origem: 'catalogo', id: 'c2', segura: true });
  });

  it('cardio só casa com cardio, e o contrário', () => {
    expect(sugerir('Bicicleta ergométrica', true)).toMatchObject({ origem: 'biblioteca', id: 'b3' });
    expect(sugerir('Bicicleta ergométrica', false)).toBeNull();
    expect(sugerir('Supino reto', true)).toBeNull();
  });

  it('sem nada seguro, devolve o mais parecido da biblioteca marcado como não seguro; sem parecido, nada', () => {
    expect(sugerir('Rosca inversa', false)).toMatchObject({ origem: 'biblioteca', id: 'b2', segura: false });
    expect(sugerir('Agachamento', false)).toBeNull();
  });
});

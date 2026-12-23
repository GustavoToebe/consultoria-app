import { chaveDoTermo, type TipoDoTermo } from './chaveDoTermo';
import casos from './chaveDoTermo.casos.json';

it.each(casos as { tipo: TipoDoTermo; termo: string; chave: string }[])('$tipo "$termo" vira "$chave" (o mesmo da API)', ({ tipo, termo, chave }) => {
  expect(chaveDoTermo(tipo, termo)).toBe(chave);
});

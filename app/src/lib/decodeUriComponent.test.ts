// O expo-router lê a query do endereço com o query-string, que passa pela ponte `decodeUriComponent.js`.
import { parse } from 'query-string';

it('decodifica a query pela ponte, também com sequência inválida', () => {
  expect({ ...parse('nome=Jo%C3%A3o+Silva&x=%2B&y=%&z=%E4%B8') }).toEqual({ nome: 'João Silva', x: '+', y: '%', z: '%E4%B8' });
});

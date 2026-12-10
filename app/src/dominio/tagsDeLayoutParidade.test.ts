import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { LAYOUTS_PADRAO_DA_FABRICA } from './layoutsPadrao.exemplo';
import { ROTULO_TIPO_LAYOUT, tagsDesconhecidas, tagsDoTipoLayout, type TipoLayout } from './tagsDeLayout';

/**
 * Paridade com a API (09/12): as telas preenchiam `#ANAMNESE.LINK#` e `#SATISFACAO.NOTA#`, que não existem no `CatalogoDeTags.java`,
 * e o WhatsApp saía com `#...#` cru. Lê o catálogo Java e a seed dos layouts de fábrica.
 */
const API = resolve(__dirname, '../../../api/src/main');
const java = readFileSync(resolve(API, 'java/br/com/treinos/api/comunicacao/tags/CatalogoDeTags.java'), 'utf8');
const enumJava = readFileSync(resolve(API, 'java/br/com/treinos/api/comunicacao/tags/TipoLayout.java'), 'utf8');
// Pelo sufixo: o número da migration pode mudar no merge com a main.
const pastaMigrations = resolve(API, 'resources/db/migration');
const sql = readFileSync(resolve(pastaMigrations, readdirSync(pastaMigrations).find((n) => n.endsWith('__layouts_e_contratos_ricos.sql'))!), 'utf8');

const tiposDaApi = [...enumJava.matchAll(/^\s+([A-Z_]+),?\s*$/gm)].map((m) => m[1]);

it('os tipos de layout do app são os da API', () => {
  expect(Object.keys(ROTULO_TIPO_LAYOUT)).toEqual(tiposDaApi);
});

it('cada tipo oferece exatamente as tags que a API aceita, sem repetir', () => {
  const tags = [...java.matchAll(/new Tag\("(#[A-Z0-9_.]+#)",\s*"[^"]*",\s*(TODOS|Set\.of\(([^)]*)\))/g)]
    .map(([, codigo, todos, lista]) => ({ codigo, tipos: todos === 'TODOS' ? tiposDaApi : [...lista.matchAll(/TipoLayout\.([A-Z_]+)/g)].map((m) => m[1]) }));
  expect(tags.length).toBeGreaterThan(20);
  for (const tipo of tiposDaApi as TipoLayout[]) {
    const doApp = tagsDoTipoLayout(tipo).map((t) => t.codigo);
    expect(new Set(doApp).size).toBe(doApp.length);
    expect([...doApp].sort()).toEqual(tags.filter((t) => t.tipos.includes(tipo)).map((t) => t.codigo).sort());
  }
});

it('a cópia dos layouts de fábrica é a da seed, e eles só usam tags do próprio tipo', () => {
  const secao4 = sql.slice(sql.indexOf('-- 4. Seed padrão'), sql.indexOf('-- 5. '));
  const daSeed = [...secao4.matchAll(/\('([^']+)', '([A-Z_]+)',\s*'([^']*)', [^)]*\)/g)]
    .map(([, nome, tipoLayout, conteudo]) => ({ nome, tipoLayout, conteudo }));
  expect(LAYOUTS_PADRAO_DA_FABRICA).toEqual(daSeed);
  for (const l of LAYOUTS_PADRAO_DA_FABRICA) expect(tagsDesconhecidas(l.conteudo, tagsDoTipoLayout(l.tipoLayout))).toEqual([]);
});

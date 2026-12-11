import fs from 'node:fs';
import path from 'node:path';

import { CATALOGO_DE_EXEMPLO } from '../dominio/catalogoDePermissoes.exemplo';
import { NOVIDADES_FICTICIAS } from './ficticias';
import { lerNovidade, lerTodas, moduloGerado, NOME_DO_ARQUIVO, type Novidade } from './leitura';
import { blocosDoMarkdown } from './markdown';

/**
 * Guarda do conteúdo real de `app/novidades/`: arquivo com problema quebra este teste (nunca a tela), e o módulo gerado
 * tem de estar em dia com os .md (`node scripts/novidades/gerar.mjs`).
 */
const APP = path.join(__dirname, '..', '..');
const PASTA = path.join(APP, 'novidades');
const FORA_DA_LEITURA = new Set(['README.md', 'modelo.md']);
const nomes = fs.readdirSync(PASTA).filter((n) => n.endsWith('.md')).sort();
const arquivos = nomes.filter((n) => NOME_DO_ARQUIVO.test(n)).map((nome) => ({ nome, conteudo: fs.readFileSync(path.join(PASTA, nome), 'utf8') }));
const { novidades, problemas } = lerTodas(arquivos);

/** As rotas que existem em `src/app` (grupos `(x)` somem, `[id]` casa um segmento, `index` é a pasta). */
function rotasDoApp(): RegExp[] {
  const rotas: RegExp[] = [];
  const andar = (pasta: string, partes: string[]) => {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      if (item.isDirectory()) andar(path.join(pasta, item.name), [...partes, item.name]);
      else if (/\.tsx?$/.test(item.name) && !item.name.startsWith('_') && !item.name.startsWith('+')) {
        const nome = item.name.replace(/(\.web|\.native)?\.tsx?$/, '');
        const segmentos = [...partes, nome].filter((s) => !/^\(.*\)$/.test(s) && s !== 'index');
        const padrao = segmentos.map((s) => (/^\[\.\.\..+\]$/.test(s) ? '.+' : /^\[.+\]$/.test(s) ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
        rotas.push(new RegExp(`^/${padrao.join('/')}$`));
      }
    }
  };
  andar(path.join(APP, 'src', 'app'), []);
  return rotas;
}
const ROTAS = rotasDoApp();
const rotaExiste = (link: string) => {
  const caminho = link.replace(/[?#].*$/, '').replace(/\/$/, '') || '/';
  return ROTAS.some((r) => r.test(caminho));
};
const CODIGOS = new Set(CATALOGO_DE_EXEMPLO.map((p) => p.codigo));

const linksDoCorpo = (n: Novidade) => blocosDoMarkdown(n.corpo).flatMap((b) =>
  (b.tipo === 'paragrafo' ? b.linhas.flat() : b.tipo === 'lista' ? b.itens.flat() : b.pedacos)).filter((p) => p.link && p.interno).map((p) => p.link as string);

describe('conteúdo de app/novidades', () => {
  it('nenhum .md com nome fora do formato (ficaria de fora sem aviso)', () => {
    expect(nomes.filter((n) => !FORA_DA_LEITURA.has(n) && !NOME_DO_ARQUIVO.test(n))).toEqual([]);
  });

  it('todo arquivo é válido', () => {
    expect(problemas).toEqual([]);
  });

  it('`para` só usa permissões que existem', () => {
    const desconhecidas = novidades.flatMap((n) => n.para.filter((c) => !CODIGOS.has(c)).map((c) => `${n.id}: ${c}`));
    expect(desconhecidas).toEqual([]);
  });

  it('link e links do corpo apontam para rotas que existem', () => {
    const quebrados = novidades.flatMap((n) => [...(n.link ? [n.link] : []), ...linksDoCorpo(n)].filter((l) => !rotaExiste(l)).map((l) => `${n.id}: ${l}`));
    expect(quebrados).toEqual([]);
  });

  it('o módulo gerado está em dia com os .md (rode `node scripts/novidades/gerar.mjs`)', () => {
    const gerado = fs.readFileSync(path.join(__dirname, 'gerado', 'novidades.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(gerado).toBe(moduloGerado(novidades));
  });

  it('o modelo é um arquivo válido (quem copia parte de algo que passa)', () => {
    const modelo = fs.readFileSync(path.join(PASTA, 'modelo.md'), 'utf8');
    expect(lerNovidade('2026-12-31-modelo.md', modelo).problemas).toEqual([]);
  });

  it('a guarda de rotas reconhece rota que existe e recusa a que não existe', () => {
    expect(rotaExiste('/treinador')).toBe(true);
    expect(rotaExiste('/treinador/novidades?aberta=x')).toBe(true);
    expect(rotaExiste('/treinador/alunos/abc')).toBe(true);
    expect(rotaExiste('/treinador/nao-existe')).toBe(false);
    for (const n of NOVIDADES_FICTICIAS) expect([n.link, ...linksDoCorpo(n)].filter((l): l is string => !!l).every(rotaExiste)).toBe(true);
  });
});

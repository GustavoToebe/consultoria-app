// Gera `src/novidades/gerado/novidades.ts` a partir de `app/novidades/AAAA-MM-DD-slug.md` (`node scripts/novidades/gerar.mjs`).
// O módulo gerado vai no commit (como os guias em PDF): typecheck, jest, export, Docker e EAS não precisam rodar nada antes.
// O teste `src/novidades/conteudo.test.ts` falha se o .md mudou e o módulo não foi gerado de novo. Arquivo inválido fica
// fora do módulo e a saída diz o problema (código 1); a leitura é a mesma do app (`src/novidades/leitura.ts`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { lerTodas, moduloGerado, NOME_DO_ARQUIVO } from '../../src/novidades/leitura.ts';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PASTA = path.join(APP, 'novidades');
const DESTINO = path.join(APP, 'src', 'novidades', 'gerado', 'novidades.ts');

const arquivos = fs.readdirSync(PASTA)
  .filter((nome) => NOME_DO_ARQUIVO.test(nome))
  .sort()
  .map((nome) => ({ nome, conteudo: fs.readFileSync(path.join(PASTA, nome), 'utf8') }));
const { novidades, problemas } = lerTodas(arquivos);
fs.writeFileSync(DESTINO, moduloGerado(novidades));

const publicadas = novidades.filter((n) => n.status === 'publicado').length;
console.log(`${novidades.length} novidades no módulo (${publicadas} publicadas, ${novidades.length - publicadas} rascunhos).`);
for (const p of problemas) console.error(`${p.arquivo}: ${p.mensagem}`);
if (problemas.length) {
  console.error(`${problemas.length} problema(s): os arquivos acima ficaram fora do módulo.`);
  process.exitCode = 1;
}

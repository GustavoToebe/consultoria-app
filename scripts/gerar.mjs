// Depois de juntar a main: refaz os três arquivos gerados (Ajuda do assistente, novidades e guias em PDF) e para no primeiro erro.
// Fica fora do app/package.json: os scripts de lá são travados por teste.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const app = fileURLToPath(new URL('../app', import.meta.url));
for (const [script, cwd] of [['scripts/guias/gerar-ajuda-do-assistente.mjs', raiz], ['scripts/novidades/gerar.mjs', app], ['scripts/guias/gerar.mjs', raiz]]) {
  execFileSync(process.execPath, [script], { cwd, stdio: 'inherit' });
}

// Gera a Ajuda que o assistente de IA consulta (api/src/main/resources/ajuda/ajuda-do-assistente.json) a partir de
// app/src/ajuda/conteudo.ts. Rode depois de mudar o conteúdo; o jest (`ajuda/paraOAssistente.test.ts`) reprova se esquecer.
//   node scripts/guias/gerar-ajuda-do-assistente.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const raiz = resolve(import.meta.dirname, '..', '..');
const modulo = (nome) => import(pathToFileURL(join(raiz, 'app', 'src', 'ajuda', nome)).href);
const { GUIAS, FRASE_DO_CICLO, FRASE_DO_LEMBRETE_DIARIO } = await modulo('conteudo.ts');
const { topicosDoAssistente } = await modulo('paraOAssistente.ts');

const destino = join(raiz, 'api', 'src', 'main', 'resources', 'ajuda', 'ajuda-do-assistente.json');
const topicos = topicosDoAssistente(GUIAS);
mkdirSync(dirname(destino), { recursive: true });
// um tópico por linha: o diff mostra só o que mudou
writeFileSync(destino, `{"frasesDoCiclo":${JSON.stringify([FRASE_DO_CICLO, FRASE_DO_LEMBRETE_DIARIO])},\n"topicos":[\n${topicos.map((t) => JSON.stringify(t)).join(',\n')}\n]}\n`, 'utf8');
console.log(`ok  ${destino} (${topicos.length} tópicos)`);

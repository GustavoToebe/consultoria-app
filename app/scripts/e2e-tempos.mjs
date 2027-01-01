// Atualiza `e2e-tempos.json` (segundos por spec, usado pelo `e2e-partes.mjs`) com a saída do reporter `list`:
//   for j in $(gh run view <id> --json jobs --jq '.jobs[] | select(.name | contains("/ e2e")) | .databaseId'); do
//     gh run view --job "$j" --log; done | node scripts/e2e-tempos.mjs     (run verde da suíte inteira; o `--log` do run todo estoura a API)
//   node scripts/e2e-tempos.mjs relatorio.txt                   (relatório local)
// Um run só grava a lentidão da máquina de cada parte (±30%): prefira corrigir apenas o que desvia em mais de um run.
// Spec fora da entrada mantém o tempo anterior; spec apagado sai. Não use saída com `-g`: o tempo sairia menor.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { listarSpecs, TEMPOS } from './e2e-partes.mjs';

const medidos = {};
for (const linha of readFileSync(process.argv[2] ?? 0, 'utf8').split(/\r?\n/)) {
  const spec = linha.match(/\[chromium\] › (e2e[\\/]\S+?):\d+:\d+ ›/);
  if (!spec) continue;
  // O guarda "sem faixa vazia" escreve os testes num auxiliar: o arquivo da parte vem do título.
  const guarda = linha.match(/› sem faixa (\d+)\/\d+ ›/);
  const arquivo = guarda ? `e2e/sem-faixa-vazia-${guarda[1]}.spec.ts` : spec[1].replaceAll('\\', '/');
  const [, valor, unidade] = linha.match(/\((\d+(?:\.\d+)?)(ms|s|m)\)\s*$/) ?? [];
  // Teste pulado não traz duração: o arquivo entra com 0.
  medidos[arquivo] = (medidos[arquivo] ?? 0) + (valor ? Number(valor) * { ms: 0.001, s: 1, m: 60 }[unidade] : 0);
}
if (!Object.keys(medidos).length) throw new Error('nenhuma linha de teste na entrada');

const antes = existsSync(TEMPOS) ? JSON.parse(readFileSync(TEMPOS, 'utf8')) : {};
const tempos = { ...antes, ...medidos };
const saida = Object.fromEntries(
  listarSpecs()
    .sort()
    .filter((a) => tempos[a] !== undefined)
    .map((a) => [a, Math.round(tempos[a] * 10) / 10]),
);
writeFileSync(TEMPOS, `${JSON.stringify(saida, null, 1)}\n`);
console.log(`${Object.keys(medidos).length} specs lidos; ${Object.keys(saida).length} em e2e-tempos.json`);

import { readFileSync } from 'fs';
import { resolve } from 'path';
import { lerTreinoDeTexto } from './importarTreinoDeTexto';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

/**
 * Paridade do PDF "aquec, prep, válidas": o Colar treino (este leitor) e a importação assistida (`LeitorDeFormatoConhecido`,
 * Java) leem o mesmo texto fictício (`api/src/test/resources/paridade-treino-texto/`) e têm de dar o mesmo resumo:
 * sessões, dia, exercícios, observação e, por série, o papel do tipo, as repetições e o percentual.
 * O teste Java é `LeitorDeFormatoConhecidoTest`. Compara só estrutura, nunca avisos.
 */
const PASTA = resolve(__dirname, '../../../api/src/test/resources/paridade-treino-texto/');
const arquivo = (nome: string) => readFileSync(resolve(PASTA, nome), 'utf8');

describe('paridade do treino lido do PDF "aquec, prep, válidas"', () => {
  it('o app dá o mesmo resumo que a API', () => {
    const leitura = lerTreinoDeTexto(arquivo('treino.txt'), CONFIGURACAO_PADRAO, []);
    const papelDe = (codigo: string) => CONFIGURACAO_PADRAO.tipos.find((t) => t.codigo === codigo)?.papel;
    const resumo = {
      sessoes: leitura.sessoes.map((s) => ({
        nome: s.nome,
        diaSemana: s.diaSemana ?? null,
        exercicios: s.exercicios.map((e) => ({
          nome: e.nome,
          observacao: e.observacao || null,
          series: e.series.map((x) => {
            const pct = x.carga?.modo === 'PERCENTUAL_WS';
            return {
              papel: papelDe(x.tipo ?? ''),
              repsMin: x.repsMin ?? null,
              repsMax: x.repsMax ?? null,
              percentualMin: pct ? x.carga?.percentualMin ?? null : null,
              percentualMax: pct ? x.carga?.percentualMax ?? null : null,
            };
          }),
        })),
      })),
    };
    expect(resumo).toEqual(JSON.parse(arquivo('treino.esperado.json')));
  });
});

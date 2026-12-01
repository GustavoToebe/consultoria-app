import type { ConteudoTreino } from '../api/tipos';
import { agrupar } from './agrupamento';
import { alterarGrupo } from './editorTreino';
import { lerTreinoDeTexto } from './importarTreinoDeTexto';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { pontosDoPlano } from './pontosParaRevisar';
import { validarTreino } from './validacaoDoTreino';

// R1128-C19 (Gustavo, 01/12): treino importado sem descanso é válido nas séries comuns (entre séries e entre exercícios);
// o cluster continua exigindo o descanso (regra de 27/11). Texto fictício, sem descanso nenhum.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const SEM_CLUSTER = ['TREINO A - PERNAS', '', 'Agachamento livre', '3x8 - WS', '', 'Leg press 45', '3x10 a 12 - WS', '2x12 - WS Drop set', '1x8 - WS Rest pause'].join('\n');
const COM_CLUSTER = ['TREINO A', '', 'Agachamento livre', '3x8 WS', '2x9 WS Cluster', '', 'Supino inclinado máquina', '3x10 WS'].join('\n');

function importado(texto: string): ConteudoTreino {
  const l = lerTreinoDeTexto(texto, CONFIGURACAO_PADRAO, []);
  return { objetivo: null, orientacoes: null, metodologia: { id: null, nome: 'Fictícia', configuracao: CONFIGURACAO_PADRAO }, sessoes: l.sessoes } as unknown as ConteudoTreino;
}
const series = (c: ConteudoTreino) => c.sessoes.flatMap((s) => s.exercicios.flatMap((e) => e.series));

describe('treino importado sem descanso', () => {
  it('a importação não inventa descanso', () => {
    for (const texto of [SEM_CLUSTER, COM_CLUSTER]) expect(series(importado(texto)).every((s) => s.descansoSegundos == null)).toBe(true);
    expect(series(importado(SEM_CLUSTER)).some((s) => s.tecnica?.tipo === 'DROP_SET')).toBe(true);
    expect(series(importado(SEM_CLUSTER)).some((s) => s.tecnica?.tipo === 'REST_PAUSE')).toBe(true);
  });

  it('série comum, drop-set e rest pause sem descanso não acusam nada', () => {
    expect(pontosDoPlano(importado(SEM_CLUSTER))).toEqual([]);
  });

  it('o cluster sem descanso acusa ("sem descanso"), só no bloco do cluster', () => {
    const pontos = pontosDoPlano(importado(COM_CLUSTER));
    expect(pontos.map((p) => p.texto)).toEqual(['Agachamento livre · Série 2 sem descanso']);
  });

  it('preencher o descanso do cluster tira o ponto (C20)', () => {
    const c = importado(COM_CLUSTER);
    const e = c.sessoes[0].exercicios[0];
    const bloco = agrupar(e.series)[1];
    const preenchido = { ...c, sessoes: [{ ...c.sessoes[0], exercicios: [{ ...e, series: alterarGrupo(e.series, bloco, { descansoSegundos: 120 }, CONFIGURACAO_PADRAO) }, ...c.sessoes[0].exercicios.slice(1)] }] };
    expect(pontosDoPlano(preenchido)).toEqual([]);
  });

  it('a validação antes de publicar não acusa descanso entre séries', () => {
    for (const texto of [SEM_CLUSTER, COM_CLUSTER]) {
      const r = validarTreino(importado(texto));
      expect([...r.erros, ...r.avisos].filter((p) => /descansoSegundos$/.test(p.caminho))).toEqual([]);
    }
  });

  it('sem cluster, o plano colado fica pronto para publicar: só o aviso do plano, com texto que não lembra o descanso entre séries', () => {
    const r = validarTreino(importado(SEM_CLUSTER));
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([
      { caminho: 'sessoes', mensagem: 'Nenhuma sessão da semana é de Descanso ou Descanso ativo. É só um aviso: dá para publicar assim.' },
    ]);
  });
});

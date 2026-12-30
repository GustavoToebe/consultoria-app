import { readFileSync } from 'node:fs';

import {
  constante, EMBLEMAS_DAS_REGRAS, PATENTES, PATENTES_DA_TEMPORADA, REGRAS_DA_TEMPORADA, REGRAS_DO_ALUNO, regrasDaEquipe, TEMPORADA_ATUAL,
} from '../../e2e/regrasDaGamificacao';
import {
  degraus, emblemasPorFamilia, EXEMPLO_DA_PATENTE, exemploDoRanking, fontesDeXp, HORAS_ATE_O_RESULTADO, regrasDasPatentes, regrasDaSemana, regrasDaSequencia, regrasDaTemporada, regrasDoRanking,
  SEMANAS_DA_TEMPORADA, semanaDeExemplo, tempoEstimado, textoDeQuemGanhou, textoDosParticipantes, TREINOS_DA_SEMANA_DE_EXEMPLO,
} from './explicacaoDaGamificacao';

/** As regras de exemplo saem do Java (`e2e/regrasDaGamificacao`): se um valor mudar lá, a frase muda junto. */
const regras = REGRAS_DO_ALUNO;

describe('explicação da gamificação', () => {
  it('lê as 8 patentes e os 57 emblemas do código que calcula', () => {
    expect(PATENTES.map((p) => p.divisoes.map((d) => d.xp))).toEqual([
      [0, 80, 160], [250, 410, 580], [750, 1030, 1310], [1600, 2060, 2530], [3000, 3660, 4330], [5000, 6000, 7000], [8000, 9330, 10660], [12000],
    ]);
    expect(EMBLEMAS_DAS_REGRAS).toHaveLength(57);
    expect(regras.emblemas.some((e) => e.secreto)).toBe(false);
  });

  it('estima o tempo na mesma semana de exemplo do Calculo.java', () => {
    expect(TREINOS_DA_SEMANA_DE_EXEMPLO).toBe(constante('TREINOS_DA_SEMANA_DE_EXEMPLO'));
    expect(PATENTES.map((p) => tempoEstimado(p.semanasEstimadas, 'PERMANENTE'))).toEqual(
      [null, '1 mês', '2 meses', '5 meses', '9 meses', '1 ano e 3 meses', '2 anos', '3 anos']);
    expect([1, 2, 52].map((n) => tempoEstimado(n, 'PERMANENTE'))).toEqual(['1 semana', '2 semanas', '1 ano']);
  });

  it('escreve as fontes de XP e o exemplo com os pontos recebidos', () => {
    expect(fontesDeXp(regras.xp).map((f) => f.pontos)).toEqual(['10', '5', '20', '15', '15 a 150']);
    expect(fontesDeXp(regras.xp)[4].regra).toBe('Uma vez cada: comum 15, raro 40, épico 80, lendário 150.');
    expect(semanaDeExemplo(regras.xp)).toEqual({ conta: '4 treinos completos + semana cumprida + 1 recorde', total: 75 });
    const outra = { ...regras.xp, treinoCompleto: 12, recordesPorDia: 3 } as typeof regras.xp;
    expect(semanaDeExemplo(outra).total).toBe(83);
    expect(fontesDeXp(outra)[3].regra).toBe('Até 3 por dia.');
    expect(regrasDasPatentes({ ...regras, xp: { ...regras.xp, semanaCumprida: 25 } })[2]).toContain('os 25 dela também');
  });

  it('muda as frases da sequência e do ranking com os números e com quem lê', () => {
    expect(regrasDaSemana(regras)[1]).toContain('até 5.');
    expect(regrasDaSequencia(regras.sequencia, 'equipe')[1]).toBe('A cada 8 semanas seguidas, o aluno ganha uma folga e guarda até 2.');
    expect(regrasDaSequencia({ ...regras.sequencia, semanasPorFolga: 6 }, 'aluno')[1]).toBe('A cada 6 semanas seguidas, você ganha uma folga e guarda até 2.');
    expect(regrasDoRanking(regras, 'aluno').slice(2)).toEqual(['Mostra os 10 primeiros e a sua posição. Empate divide a posição.', 'Conta todo o XP até aqui, inclusive o de emblema. Em "Este mês", só o que foi ganho no mês.']);
    expect(regrasDoRanking({ ...regras, ranking: { ...regras.ranking, xpDeEmblemaConta: false } }, 'equipe')[3]).toBe('Conta todo o XP até aqui, menos o de emblema. Em "Este mês", só o que foi ganho no mês.');
    expect([0, 1, 2].map(textoDosParticipantes)).toEqual(['Nenhum aluno participa hoje', '1 aluno participa hoje', '2 alunos participam hoje']);
    expect([0, 1, 2].map(textoDeQuemGanhou)).toEqual(['Ninguém ganhou ainda', '1 aluno ganhou', '2 alunos ganharam']);
  });

  it('o exemplo fixo usa uma divisão que existe em cada modo, com o XP dentro dela', () => {
    for (const [modo, patentes] of [['PERMANENTE', PATENTES], ['TEMPORADA', PATENTES_DA_TEMPORADA]] as const) {
      const { xp, patente } = EXEMPLO_DA_PATENTE[modo];
      expect(degraus(patentes)).toContainEqual(patente);
      expect(xp).toBeGreaterThan(patente.inicio);
      expect(xp).toBeLessThan(patente.proximo);
      const doRanking = exemploDoRanking(modo).map((p) => p.xp);
      expect(doRanking).toEqual([...doRanking].sort((a, b) => b - a));
    }
    // O ranking é o XP do elo nos dois modos: "você" é o do exemplo, e cada posição mostra o degrau em que o XP dela cai.
    for (const [modo, patentes] of [['PERMANENTE', PATENTES], ['TEMPORADA', PATENTES_DA_TEMPORADA]] as const) {
      expect(exemploDoRanking(modo)[1].xp).toBe(EXEMPLO_DA_PATENTE[modo].xp);
      for (const p of exemploDoRanking(modo)) {
        expect(p.patente?.divisao).toBe(degraus(patentes).findLast((d) => d.inicio <= p.xp)?.divisao);
      }
    }
    expect(degraus(PATENTES).at(-1)?.proximo).toBeNull();
  });

  it('na temporada, escreve só a regra da temporada', () => {
    const r = REGRAS_DA_TEMPORADA;
    expect(PATENTES_DA_TEMPORADA.map((p) => p.divisoes[0].xp)).toEqual([0, 150, 325, 500, 675, 850, 1000, 1150]);
    expect(fontesDeXp(r.xp).map((f) => [f.fonte, f.pontos])).toEqual([['TREINO', 'até 70'], ['SEMANA', '20'], ['RECORDE', '5']]);
    expect(fontesDeXp(r.xp)[2].regra).toBe('Até 2 por semana.');
    expect(semanaDeExemplo(r.xp).total).toBe(95);
    expect(r.xp).toMatchObject({ maximoNaSemana: 100 });
    expect(PATENTES_DA_TEMPORADA.map((p) => tempoEstimado(p.semanasEstimadas, 'TEMPORADA'))).toEqual(
      [null, '2 semanas', '4 semanas', '6 semanas', '8 semanas', '9 semanas', '11 semanas', '13 semanas']);
    expect(regrasDasPatentes(r)[1]).toContain('Toda temporada recomeça em Ferro III.');
    expect(regrasDoRanking(r, 'aluno')[0]).toBe('A entrada é automática e dá para sair quando quiser. Aparece quem ganhou XP na temporada.');
    expect(regrasDoRanking(r, 'aluno')[3]).not.toContain('emblema');
    expect(regrasDaTemporada(TEMPORADA_ATUAL, 'aluno')[0]).toBe('Temporada 2 · 2027: 05/04/2027 a 04/07/2027. Termina em 23 dias.');
  });

  it('a duração e a espera do resultado são as do Temporada.java', () => {
    const java = readFileSync('../api/src/main/java/br/com/treinos/api/gamificacao/regras/Temporada.java', 'utf8');
    expect(java).toContain(`DIAS = ${SEMANAS_DA_TEMPORADA} * 7;`);
    expect(java).toContain(`Duration.ofDays(${HORAS_ATE_O_RESULTADO / 24})`);
  });

  it('filtra os emblemas por família e raridade', () => {
    const { emblemas } = regrasDaEquipe();
    expect(emblemasPorFamilia(emblemas, { familia: null, raridade: null })).toHaveLength(13);
    const raros = emblemasPorFamilia(emblemas, { familia: 'DIARIO', raridade: 'RARO' });
    expect(raros.map((g) => [g.nome, g.itens.map((e) => e.codigo)])).toEqual([['Diário', ['DIETA_30', 'AGUA_30']]]);
    expect(emblemasPorFamilia(emblemas, { familia: 'DIARIO', raridade: 'LENDARIO' })).toEqual([]);
  });
});

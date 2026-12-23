import { constante, EMBLEMAS_DAS_REGRAS, PATENTES, REGRAS_DO_ALUNO, regrasDaEquipe } from '../../e2e/regrasDaGamificacao';
import {
  degraus, emblemasPorFamilia, fontesDeXp, regrasDasPatentes, regrasDaSemana, regrasDaSequencia, regrasDoRanking, resumoDeExemplo, semanaDeExemplo, tempoEstimado,
  textoDeQuemGanhou, textoDosParticipantes, TREINOS_DA_SEMANA_DE_EXEMPLO,
} from './explicacaoDaGamificacao';

/** As regras de exemplo saem do Java (`e2e/regrasDaGamificacao`): se um valor mudar lá, a frase muda junto. */
const regras = REGRAS_DO_ALUNO;

describe('explicação da gamificação', () => {
  it('lê as 8 patentes e os 54 emblemas do código que calcula', () => {
    expect(PATENTES.map((p) => p.divisoes.map((d) => d.xp))).toEqual([
      [0, 80, 160], [250, 410, 580], [750, 1030, 1310], [1600, 2060, 2530], [3000, 3660, 4330], [5000, 6000, 7000], [8000, 9330, 10660], [12000],
    ]);
    expect(EMBLEMAS_DAS_REGRAS).toHaveLength(54);
    expect(regras.emblemas.some((e) => e.secreto)).toBe(false);
  });

  it('estima o tempo na mesma semana de exemplo do Calculo.java', () => {
    expect(TREINOS_DA_SEMANA_DE_EXEMPLO).toBe(constante('TREINOS_DA_SEMANA_DE_EXEMPLO'));
    expect(PATENTES.map((p) => tempoEstimado(p.semanasEstimadas))).toEqual(
      [null, '1 mês', '2 meses', '5 meses', '9 meses', '1 ano e 3 meses', '2 anos', '3 anos']);
    expect([1, 2, 52].map(tempoEstimado)).toEqual(['1 semana', '2 semanas', '1 ano']);
  });

  it('escreve as fontes de XP e o exemplo com os pontos recebidos', () => {
    expect(fontesDeXp(regras.xp).map((f) => f.pontos)).toEqual(['10', '5', '20', '15', '15 a 150']);
    expect(fontesDeXp(regras.xp)[4].regra).toBe('Uma vez cada: comum 15, raro 40, épico 80, lendário 150.');
    expect(semanaDeExemplo(regras.xp)).toEqual({ conta: '4 treinos completos + semana cumprida + 1 recorde', total: 75 });
    const outra = { ...regras.xp, treinoCompleto: 12, recordesPorDia: 3 };
    expect(semanaDeExemplo(outra).total).toBe(83);
    expect(fontesDeXp(outra)[3].regra).toBe('Até 3 por dia.');
    expect(regrasDasPatentes({ ...regras.xp, semanaCumprida: 25 })[2]).toContain('os 25 dela também');
  });

  it('muda as frases da sequência e do ranking com os números e com quem lê', () => {
    expect(regrasDaSemana(regras.sequencia)[1]).toContain('até 5.');
    expect(regrasDaSequencia(regras.sequencia, 'equipe')[1]).toBe('A cada 8 semanas seguidas, o aluno ganha uma folga e guarda até 2.');
    expect(regrasDaSequencia({ ...regras.sequencia, semanasPorFolga: 6 }, 'aluno')[1]).toBe('A cada 6 semanas seguidas, você ganha uma folga e guarda até 2.');
    expect(regrasDoRanking(regras.ranking, 'aluno').slice(2)).toEqual(['Mostra os 10 primeiros e a sua posição. Empate divide a posição.', 'Conta o XP ganho no mês, inclusive o de emblema.']);
    expect(regrasDoRanking({ ...regras.ranking, xpDeEmblemaConta: false }, 'equipe')[3]).toBe('Conta o XP ganho no mês, menos o de emblema.');
    expect([0, 1, 2].map(textoDosParticipantes)).toEqual(['Nenhum aluno participa hoje', '1 aluno participa hoje', '2 alunos participam hoje']);
    expect([0, 1, 2].map(textoDeQuemGanhou)).toEqual(['Ninguém ganhou ainda', '1 aluno ganhou', '2 alunos ganharam']);
  });

  it('monta a prévia num degrau que existe, e nada sem patentes', () => {
    const exemplo = resumoDeExemplo(regras)!;
    expect(exemplo.patente).toEqual({ codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 410, proximo: 580 });
    expect(exemplo.xp).toBeGreaterThan(410);
    expect(exemplo.xp).toBeLessThan(580);
    expect(degraus(PATENTES).at(-1)?.proximo).toBeNull();
    expect(resumoDeExemplo({ ...regras, patentes: [] })).toBeNull();
  });

  it('filtra os emblemas por família e raridade', () => {
    const { emblemas } = regrasDaEquipe();
    expect(emblemasPorFamilia(emblemas, { familia: null, raridade: null })).toHaveLength(12);
    const raros = emblemasPorFamilia(emblemas, { familia: 'DIARIO', raridade: 'RARO' });
    expect(raros.map((g) => [g.nome, g.itens.map((e) => e.codigo)])).toEqual([['Diário', ['DIETA_30', 'AGUA_30']]]);
    expect(emblemasPorFamilia(emblemas, { familia: 'DIARIO', raridade: 'LENDARIO' })).toEqual([]);
  });
});

import type { PatenteDoAluno } from '../api/gamificacaoTipos';
import {
  BOTOES_EM, degrauAnterior, DURACAO_DO_CLARAO, ENFEITES_DA_PATENTE, faltaPouco, fracaoDaBarra, LIMITE_DE_PARTICULAS, particulasDe,
  subiuDeDivisao, TEMPOS_DA_DIVISAO, temposDaPatente, textosDaPatente, textosDoCartaoDaPatente, textosDoFimDeTemporada, type CodigoDaPatente,
} from './comemoracaoDaPatente';

const patente = (codigo: CodigoDaPatente, nome: string, divisao: number | null, inicio: number, proximo: number | null): PatenteDoAluno =>
  ({ codigo, nome, divisao, inicio, proximo });
const BRONZE_II = patente('BRONZE', 'Bronze', 2, 410, 580);
const BRONZE_I = patente('BRONZE', 'Bronze', 1, 580, 750);
const PRATA_III = patente('PRATA', 'Prata', 3, 750, 1030);
const PRATA_II = patente('PRATA', 'Prata', 2, 1030, 1310);
const LENDA = patente('LENDA', 'Lenda', null, 12000, null);

describe('subida de patente', () => {
  it('separa divisão de patente nova', () => {
    expect(subiuDeDivisao(BRONZE_II, BRONZE_I)).toBe(true);
    expect(subiuDeDivisao(BRONZE_I, PRATA_III)).toBe(false);
  });

  it('toca a tela cheia em 3,2 s e a Lenda em 4,5 s, na mesma ordem', () => {
    expect(temposDaPatente('PRATA').fim).toBe(3.2);
    expect(temposDaPatente('LENDA').fim).toBe(4.5);
    expect(TEMPOS_DA_DIVISAO.fim).toBe(1.6);
    for (const codigo of Object.keys(ENFEITES_DA_PATENTE) as CodigoDaPatente[]) {
      const t = temposDaPatente(codigo);
      const marcos = [t.enche[0], t.carrega[0], t.estoura, t.chega[0], t.abre[0], t.nome[0], t.brilho, t.recomeca[1], t.fim];
      expect([...marcos].sort((a, b) => a - b)).toEqual(marcos);
      expect(t.tremeATela[1] - t.tremeATela[0]).toBeCloseTo(0.3);
      // Os pedaços somem em 1 segundo.
      expect(t.pedacos[1] - t.pedacos[0]).toBeCloseTo(1);
    }
    expect(BOTOES_EM).toBe(1.2);
    expect(DURACAO_DO_CLARAO).toBeLessThan(0.4);
  });

  it('cada patente tem o seu enfeite, as asas crescem e nenhuma tem confete', () => {
    expect(ENFEITES_DA_PATENTE.BRONZE.tem).toEqual(['anel']);
    expect(ENFEITES_DA_PATENTE.PRATA.tem).toEqual(['louros']);
    expect(ENFEITES_DA_PATENTE.OURO.tem).toEqual(['louros', 'estrelas']);
    const asas = Object.values(ENFEITES_DA_PATENTE).map((e) => e.penas);
    expect([...asas].sort()).toEqual(asas);
    expect(ENFEITES_DA_PATENTE.LENDA.tem).toEqual(expect.arrayContaining(['asas', 'coroa', 'fogo']));
    expect(Object.values(ENFEITES_DA_PATENTE).flatMap((e) => e.tem).join()).not.toMatch(/confete|papel|serpentina|fogos/);
  });

  it('no máximo 40 partículas, 20 em aparelho fraco', () => {
    for (const codigo of Object.keys(ENFEITES_DA_PATENTE) as CodigoDaPatente[]) {
      for (const [poucas, limite] of [[false, LIMITE_DE_PARTICULAS.todas], [true, LIMITE_DE_PARTICULAS.poucas]] as const) {
        const { riscos, ...depois } = particulasDe(codigo, poucas);
        expect(riscos).toBeLessThanOrEqual(limite);
        expect(Object.values(depois).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(limite);
        expect(Math.min(depois.pontos, depois.cintilacoes)).toBeGreaterThan(0);
      }
    }
    expect(LIMITE_DE_PARTICULAS).toEqual({ todas: 40, poucas: 20 });
  });

  it('acha o símbolo anterior para rever a animação', () => {
    expect(degrauAnterior(BRONZE_I)).toEqual({ codigo: 'BRONZE', nome: 'Bronze', divisao: 2 });
    expect(degrauAnterior(PRATA_III)).toEqual({ codigo: 'BRONZE', nome: 'Bronze', divisao: 1 });
    expect(degrauAnterior(LENDA)).toEqual({ codigo: 'MESTRE', nome: 'Mestre', divisao: 1 });
    expect(degrauAnterior(patente('FERRO', 'Ferro', 3, 0, 80))).toEqual({ codigo: 'FERRO', nome: 'Ferro', divisao: 3 });
  });

  it('mede a barra e avisa quando falta pouco', () => {
    expect(fracaoDaBarra(495, BRONZE_II)).toBe(0.5);
    expect(fracaoDaBarra(100, BRONZE_II)).toBe(0);
    expect(fracaoDaBarra(13000, LENDA)).toBe(1);
    expect(faltaPouco(560, BRONZE_II, BRONZE_I)).toBe('Falta pouco: 20 XP para Bronze I');
    expect(faltaPouco(559, BRONZE_II, BRONZE_I)).toBeNull();
    expect(faltaPouco(13000, LENDA, null)).toBeNull();
  });

  it('escreve o que a tela mostra e o que o leitor de tela ouve', () => {
    expect(textosDaPatente(PRATA_III, 760, PRATA_II)).toEqual({
      antes: 'Você chegou à patente', nome: 'Prata III', falta: 'Faltam 270 XP para Prata II', falado: 'Você chegou à Prata III. Faltam 270 XP para Prata II.',
    });
    expect(textosDaPatente(LENDA, 12000)).toMatchObject({ antes: 'Você é', nome: 'Lenda', falado: 'Você é Lenda. É a patente mais alta.' });
    expect(textosDoCartaoDaPatente(PRATA_III, 'Ana')).toEqual({ antes: 'Ana chegou à', nome: 'Prata III' });
    expect(textosDoCartaoDaPatente(LENDA, '')).toEqual({ antes: 'Eu sou', nome: 'Lenda' });
  });

  it('conta o fim da temporada em dois passos: o rank final e a nova', () => {
    const textos = textosDoFimDeTemporada({
      encerrada: {
        codigo: 20271, nome: 'Temporada 1 · 2027', inicio: '2027-01-04', fim: '2027-04-04', rank: { codigo: 'OURO', nome: 'Ouro', divisao: 1 }, xp: 630,
        semanasCumpridas: 7, treinos: 28, recordes: 5, encerrada: true,
      },
      nova: { codigo: 20272, nome: 'Temporada 2 · 2027', inicio: '2027-04-05', fim: '2027-07-04', diasRestantes: 88 },
    });
    expect(textos.encerrada).toEqual({
      antes: 'Temporada 1 · 2027 encerrada', nome: 'Ouro I', falta: 'Seu rank final', falado: 'Temporada 1 · 2027 encerrada. Seu rank final: Ouro I.',
    });
    expect(textos.nova.falado).toBe('Nova temporada: Temporada 2 · 2027. Todo mundo recomeçou em Ferro III, com 0 XP. Termina em 88 dias.');
    expect(textos.nova.moldura).toContain('moldura de Ouro I');
  });
});

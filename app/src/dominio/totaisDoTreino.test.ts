import type { Configuracao, EtapaRegistrada, PapelDaSerie, SerieFeita } from '../api/tipos';
import { CATALOGO_DE_TIPOS } from './catalogoMetodologia';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { PAPEIS } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { volumeDoExercicio } from './relatorio';
import { serieContaNaContagem } from './semana';
import { contaNosTotais, rotuloDeSeries, rotuloDeVolume, serieDePreparacao, serieEntraNosTotais, serieMarcada, volumeDasSeries } from './totaisDoTreino';
import { seriesMarcadas, volumeDaSessao, type RegistroDoVolume } from './treinoAoVivo';

// Metodologia fictícia com os dez tipos do catálogo: WARM_UP e ATIVACAO (aquecimento), FEEDER e RECONHECIMENTO
// (preparação), WORKING, TOP_SET e TESTE (trabalho), BACK_OFF e FINALIZADORA (pós-trabalho), SERIE_TECNICA e DESCARGA (outro).
const metodologia: Configuracao = { ...CONFIGURACAO_PADRAO, tipos: [...CATALOGO_DE_TIPOS] };

describe('regra dos totais: todas ou só as de trabalho', () => {
  it('preparação é só aquecimento e preparação (feeder); trabalho, pós-trabalho, outro e sem papel contam', () => {
    const esperado: Record<PapelDaSerie, boolean> = { AQUECIMENTO: true, PREPARACAO: true, TRABALHO: false, POS_TRABALHO: false, OUTRO: false };
    for (const { valor } of PAPEIS) {
      expect(serieDePreparacao(valor)).toBe(esperado[valor]);
      expect(contaNosTotais(valor, 'SO_TRABALHO')).toBe(!esperado[valor]);
      expect(contaNosTotais(valor, 'TODAS')).toBe(true);
    }
    expect(PAPEIS.map((p) => p.valor).sort()).toEqual(Object.keys(esperado).sort());
    expect(serieDePreparacao(null)).toBe(false);
    expect(serieDePreparacao(undefined)).toBe(false);
    expect(serieDePreparacao('NOVO_PAPEL' as PapelDaSerie)).toBe(false);
    expect(contaNosTotais(null, 'SO_TRABALHO')).toBe(true);
    expect(contaNosTotais('AQUECIMENTO')).toBe(true); // padrão TODAS
  });

  it('pelo tipo da série na metodologia: feeder e aquecimento fora; top set, back off e outro dentro; sem metodologia ou tipo desconhecido, dentro', () => {
    const fora = ['WARM_UP', 'ATIVACAO', 'FEEDER', 'RECONHECIMENTO'];
    const dentro = ['WORKING', 'TOP_SET', 'TESTE', 'BACK_OFF', 'FINALIZADORA', 'SERIE_TECNICA', 'DESCARGA', 'INVENTADO'];
    for (const t of fora) expect(serieEntraNosTotais(t, metodologia, 'SO_TRABALHO')).toBe(false);
    for (const t of dentro) expect(serieEntraNosTotais(t, metodologia, 'SO_TRABALHO')).toBe(true);
    for (const t of [...fora, ...dentro]) expect(serieEntraNosTotais(t, metodologia)).toBe(true);
    expect(serieEntraNosTotais(null, metodologia, 'SO_TRABALHO')).toBe(true); // cardio, sem tipo
    expect(serieEntraNosTotais('WARM_UP', null, 'SO_TRABALHO')).toBe(true); // sem metodologia não há o que excluir
  });

  it('não é a contagem "x de y": lá o papel OUTRO (série técnica, descarga) fica fora; aqui, dentro', () => {
    for (const t of CATALOGO_DE_TIPOS) {
      const conta = serieContaNaContagem({ tipo: t.codigo }, metodologia);
      const total = serieEntraNosTotais(t.codigo, metodologia, 'SO_TRABALHO');
      if (t.papel === 'OUTRO') expect([conta, total]).toEqual([false, true]);
      else expect(conta).toBe(total);
    }
  });

  it('rótulos', () => {
    expect(rotuloDeSeries('TODAS')).toBe('Séries');
    expect(rotuloDeSeries('SO_TRABALHO')).toBe('Séries de trabalho');
    expect(rotuloDeVolume('TODAS')).toBe('Volume');
    expect(rotuloDeVolume('SO_TRABALHO')).toBe('Volume de trabalho');
    expect(rotuloDeSeries()).toBe('Séries');
    expect(rotuloDeVolume()).toBe('Volume');
  });

  it('série marcada e soma: parcial conta só a etapa feita; nada marcado = null', () => {
    const etapa = (posicao: number, situacao: EtapaRegistrada['situacao'], carga: number | null, repeticoes: number | null): EtapaRegistrada => ({ posicao, situacao, carga, repeticoes });
    const parcial = { carga: null, repeticoes: null, concluida: false, etapas: [etapa(1, 'FEITA', 40, 4), etapa(2, 'NAO_REALIZADA', null, null)] };
    expect(serieMarcada(parcial)).toBe(true);
    expect(serieMarcada({ ...parcial, etapas: [etapa(1, 'NAO_REALIZADA', null, null)] })).toBe(false);
    expect(serieMarcada(undefined)).toBe(false);
    expect(volumeDasSeries([parcial, undefined, { carga: 50, repeticoes: 10, concluida: true }])).toEqual({ valor: 160 + 500, completo: true });
    expect(volumeDasSeries([undefined, { carga: 50, repeticoes: 10, concluida: false }])).toBeNull();
  });
});

describe('as duas somas de volume passam pela mesma regra e dão o mesmo número', () => {
  // O mesmo treino visto pelo aparelho (plano + registro) e pelo histórico (séries feitas com o tipo).
  const tipos = ['WARM_UP', 'FEEDER', 'WORKING', 'TOP_SET', 'BACK_OFF', 'DESCARGA'];
  const numeros: [number, number][] = [[20, 12], [40, 6], [60, 8], [70, 5], [50, 10], [30, 10]];
  const sessao = { exercicios: [exercicio('a', { series: tipos.map((t, i) => serie(`a${i}`, { tipo: t })) })] };
  const registros: Record<string, RegistroDoVolume> = Object.fromEntries(
    numeros.map(([carga, repeticoes], i) => [`a${i}`, { carga, repeticoes, concluida: true, etapas: null }]),
  );
  const historico: SerieFeita[] = tipos.map((tipo, i) => ({
    id: `r${i}`, serieUid: `a${i}`, tipo, trabalho: tipo === 'WORKING' || tipo === 'TOP_SET', carga: numeros[i]![0], unidade: 'kg', repeticoes: numeros[i]![1], concluida: true, observacao: null,
  }));
  const todas = 240 + 240 + 480 + 350 + 500 + 300;
  const soTrabalho = todas - 240 - 240;

  it('TODAS: igual ao de hoje, com ou sem metodologia', () => {
    expect(volumeDaSessao(sessao, (uid) => registros[uid])).toEqual({ valor: todas, completo: true });
    expect(volumeDaSessao(sessao, (uid) => registros[uid], metodologia, 'TODAS')).toEqual({ valor: todas, completo: true });
    expect(volumeDoExercicio(historico)).toEqual({ valor: todas, completo: true });
    expect(volumeDoExercicio(historico, metodologia, 'TODAS')).toEqual({ valor: todas, completo: true });
  });

  it('SO_TRABALHO: aquecimento e feeder fora; o "completo" não cai por causa deles', () => {
    expect(volumeDaSessao(sessao, (uid) => registros[uid], metodologia, 'SO_TRABALHO')).toEqual({ valor: soTrabalho, completo: true });
    expect(volumeDoExercicio(historico, metodologia, 'SO_TRABALHO')).toEqual({ valor: soTrabalho, completo: true });
    // Sem a metodologia não há papel: tudo conta (o chamador tem de passar a da versão).
    expect(volumeDoExercicio(historico, null, 'SO_TRABALHO')).toEqual({ valor: todas, completo: true });
  });

  it('sem dizer a opção (reunião de 08/12): aquecimento e feeder ficam fora do volume e das séries, nas duas somas', () => {
    expect(volumeDaSessao(sessao, (uid) => registros[uid], metodologia)).toEqual({ valor: soTrabalho, completo: true });
    expect(volumeDoExercicio(historico, metodologia)).toEqual({ valor: soTrabalho, completo: true });
    expect(seriesMarcadas(sessao, (uid) => registros[uid], metodologia)).toBe(4);
    expect(seriesMarcadas(sessao, (uid) => registros[uid], metodologia, 'TODAS')).toBe(6);
    // Sem metodologia nem papel não há o que excluir.
    expect(seriesMarcadas(sessao, (uid) => registros[uid])).toBe(6);
  });

  it('o histórico usa o papel que o servidor grava na série feita, sem precisar da metodologia; o papel vale mais que a metodologia', () => {
    const papeis: PapelDaSerie[] = ['AQUECIMENTO', 'PREPARACAO', 'TRABALHO', 'TRABALHO', 'POS_TRABALHO', 'OUTRO'];
    const comPapel = historico.map((h, i) => ({ ...h, papel: papeis[i]! }));
    expect(volumeDoExercicio(comPapel)).toEqual({ valor: soTrabalho, completo: true });
    expect(volumeDoExercicio(comPapel, null)).toEqual({ valor: soTrabalho, completo: true });
    expect(volumeDoExercicio(comPapel, metodologia)).toEqual({ valor: soTrabalho, completo: true });
    expect(volumeDoExercicio(comPapel, metodologia, 'TODAS')).toEqual({ valor: todas, completo: true });
    // Papel nulo (código fora da metodologia) conta; papel ausente cai na metodologia.
    expect(volumeDoExercicio(comPapel.map((h) => ({ ...h, papel: null })))).toEqual({ valor: todas, completo: true });
  });

  it('SO_TRABALHO com só aquecimento e feeder feitos: sem volume (null, nunca zero)', () => {
    const soPreparacao = historico.slice(0, 2);
    expect(volumeDoExercicio(soPreparacao, metodologia, 'SO_TRABALHO')).toBeNull();
    expect(volumeDaSessao(sessao, (uid) => (uid === 'a0' || uid === 'a1' ? registros[uid] : undefined), metodologia, 'SO_TRABALHO')).toBeNull();
  });
});

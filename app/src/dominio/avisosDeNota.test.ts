import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import {
  contagemDasNotas, EXERCICIO_SEM_NOME, gruposParaVer, temMaisNotas, textoDaContagem, LIMITE_DOS_AVISOS, limiteDeNotasNoBloco, linhaDaNota, mencionaDor,
  notaDoAviso, notasParaVer, notasVistas, ordenarAvisos, quandoDaNota, rotuloDaVista, secoesDasNotas, sessaoDaNota, TAMANHO_DO_TRECHO, trechoCurto, VAZIO_DAS_NOTAS,
} from './avisosDeNota';

const HOJE = '2026-11-30';

function aviso(id: string, alunoNome: string, data: string, criadoEm: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino {
  return {
    id, alunoId: `al-${alunoNome}`, alunoNome, exercicioNome: 'Agachamento livre', exercicioUid: `ex-${id}`, sessaoUid: 'sessao-a',
    data, criadoEm, vistoEm: null, trecho: 'Senti o joelho na última série.', vistoPorNome: null, ...extra,
  };
}

const ANA = aviso('a1', 'Ana', '2026-11-30', '2026-11-30T12:00:00Z');
const ANA_VISTA = aviso('a2', 'Ana', '2026-11-28', '2026-11-28T09:00:00Z', { vistoEm: '2026-11-28T10:00:00Z' });
const BRUNO = aviso('b1', 'Bruno', '2026-11-29', '2026-11-29T18:00:00Z', { exercicioNome: null, trecho: null });

describe('notas para ver', () => {
  test('ordena do mais novo ao mais antigo, empate pelo id, sem mexer na lista recebida', () => {
    const empate = aviso('a0', 'Ana', '2026-11-30', ANA.criadoEm);
    const entrada = [ANA_VISTA, ANA, BRUNO, empate];
    expect(ordenarAvisos(entrada).map((a) => a.id)).toEqual(['a0', 'a1', 'b1', 'a2']);
    expect(entrada.map((a) => a.id)).toEqual(['a2', 'a1', 'b1', 'a0']);
  });

  test('só as notas sem "Visto", da mais nova à mais antiga', () => {
    expect(notasParaVer([ANA_VISTA, BRUNO, ANA]).map((a) => a.id)).toEqual(['a1', 'b1']);
    expect(notasParaVer([ANA_VISTA])).toEqual([]);
    expect(VAZIO_DAS_NOTAS).toBe('Nenhuma nota para ver nos últimos 14 dias.');
  });

  test('contagem conta só as não vistas; no teto da API ganha "+"', () => {
    expect(contagemDasNotas([ANA, ANA_VISTA, BRUNO])).toBe('2');
    expect(contagemDasNotas([])).toBe('0');
    const cheio = Array.from({ length: LIMITE_DOS_AVISOS }, (_, i) => ({ vistoEm: i < 20 ? null : '2026-11-30T10:00:00Z' }));
    expect(contagemDasNotas(cheio)).toBe('20+');
    expect(contagemDasNotas(cheio.map(() => ({ vistoEm: null })))).toBe('50+');
    expect(contagemDasNotas(cheio.map(() => ({ vistoEm: '2026-11-30T10:00:00Z' })))).toBe('0');
    expect(contagemDasNotas(cheio.slice(1).map(() => ({ vistoEm: null })))).toBe('49');
  });

  test('texto da contagem e quando aparece o "Ver todas"', () => {
    expect([textoDaContagem('1'), textoDaContagem('3'), textoDaContagem('50+')]).toEqual(['1 nota para ver', '3 notas para ver', '50+ notas para ver']);
    expect(temMaisNotas(5, 5, '5')).toBe(false);
    expect(temMaisNotas(6, 5, '6')).toBe(true);
    // No teto da API pode haver mais fora da resposta, mesmo cabendo todas no bloco.
    expect(temMaisNotas(3, 5, '3+')).toBe(true);
  });

  test('trecho curto: junta espaços e quebras, corta na palavra com reticências, vazio vira nulo', () => {
    expect(trechoCurto('  Doeu   o\nombro  ')).toBe('Doeu o ombro');
    expect(trechoCurto(null)).toBeNull();
    expect(trechoCurto('   \n ')).toBeNull();
    const longo = 'Senti uma fisgada no joelho esquerdo na terceira série e preferi parar antes, amanhã conto como ficou depois do gelo';
    const t = trechoCurto(longo)!;
    expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO + 1);
    expect(t).toBe('Senti uma fisgada no joelho esquerdo na terceira série e preferi parar antes, amanhã…');
    // Pontuação no fim do corte sai antes das reticências.
    expect(trechoCurto('Uma frase, outra frase', 11)).toBe('Uma frase…');
    // Palavra enorme sem espaço: corta no limite.
    expect(trechoCurto('a'.repeat(30), 10)).toBe(`${'a'.repeat(10)}…`);
    expect(trechoCurto('a'.repeat(10), 10)).toBe('a'.repeat(10));
  });

  test('linha: aluno, exercício, trecho, quando chegou e dica; sem exercício na versão, o texto fixo', () => {
    expect(linhaDaNota(ANA, HOJE)).toEqual({
      chave: 'a1', alunoId: 'al-Ana', alunoNome: 'Ana', exercicio: 'Agachamento livre', cortada: false, sessaoUid: 'sessao-a', exercicioUid: 'ex-a1', data: '2026-11-30',
      trecho: 'Senti o joelho na última série.', quando: 'Hoje · 09:00', quandoCompleto: '30/11/2026 às 09:00', dor: false, vistaPor: null, vistoEm: null,
      falado: 'Ana, Agachamento livre, hoje: Senti o joelho na última série.. Ver treino',
    });
    expect(linhaDaNota(BRUNO, HOJE)).toMatchObject({ exercicio: EXERCICIO_SEM_NOME, trecho: null, cortada: false, quando: 'Ontem · 15:00', falado: `Bruno, ${EXERCICIO_SEM_NOME}, ontem. Ver treino` });
    expect(linhaDaNota(aviso('v', 'Caio', '2026-11-17', '2026-11-17T13:00:00Z'), HOJE).quando).toBe('17/11');
    expect(linhaDaNota(aviso('v', 'Caio', '2026-11-27', '2026-11-27T13:00:00Z', { exercicioNome: '  ' }), HOJE)).toMatchObject({ quando: 'Há 3 dias', exercicio: EXERCICIO_SEM_NOME });
  });

  test('o dia e a hora são os de Brasília, não os do instante em UTC', () => {
    // 01:30 UTC de 30/11 ainda é 22:30 de 29/11 em Brasília.
    expect(quandoDaNota('2026-11-30T01:30:00Z', HOJE)).toEqual({ curto: 'Ontem · 22:30', completo: '29/11/2026 às 22:30', dia: '2026-11-29' });
    expect(quandoDaNota('lixo', HOJE).curto).toBe('—');
  });

  test('a lista nunca traz o texto inteiro: o trecho cortado ("…") marca a nota como cortada, e a inteira se acha na ficha pela sessão, exercício e dia', () => {
    const cortada = linhaDaNota(aviso('x', 'Ana', '2026-11-30', '2026-11-30T12:00:00Z', { trecho: 'Senti o joelho na descida e não consegui…' }), HOJE);
    expect(cortada.cortada).toBe(true);
    expect(linhaDaNota(ANA, HOJE).cortada).toBe(false);
    const notas = [
      { sessaoUid: 'sessao-a', exercicioUid: 'outro', data: '2026-11-30', texto: 'errada' },
      { sessaoUid: 'sessao-a', exercicioUid: 'ex-x', data: '2026-11-30', texto: 'certa' },
    ];
    expect(notaDoAviso(notas, cortada)?.texto).toBe('certa');
    expect(notaDoAviso(notas.slice(0, 1), cortada)).toBeNull();
  });

  test('ordem pela data real, não pelo texto ISO, com notas de 0, 2, 3 e 6 dias', () => {
    const seis = aviso('d6', 'Ana', '2026-11-24', '2026-11-24T15:00:00Z');
    const tres = aviso('d3', 'Bruno', '2026-11-27', '2026-11-27T15:00:00Z');
    const dois = aviso('d2', 'Caio', '2026-11-28', '2026-11-28T15:00:00Z');
    const zero = aviso('d0', 'Dani', '2026-11-30', '2026-11-30T15:00:00Z');
    // Mesmo instante de d2 com outro fuso: o texto ISO é "menor", o instante é igual (empate pelo id).
    const comFuso = aviso('d2b', 'Eva', '2026-11-28', '2026-11-28T12:00:00-03:00');
    expect(ordenarAvisos([seis, tres, comFuso, zero, dois]).map((a) => a.id)).toEqual(['d0', 'd2', 'd2b', 'd3', 'd6']);
    expect(secoesDasNotas([seis, tres, zero, dois], HOJE)[0].grupos.map((g) => g.quando)).toEqual(['Hoje · 12:00', 'Há 2 dias', 'Há 3 dias', 'Há 6 dias']);
  });

  test('dor: palavras da constante, sem acento, sem diferenciar maiúsculas, palavra inteira', () => {
    for (const t of ['Senti DOR no ombro', 'o joelho está doendo', 'Lesão antiga voltou', 'me machuquei... machuquei o pulso', 'incômodo na lombar', 'formigamento na mão',
      'a barra travou', 'ouvi um estalo', 'Dores fortes']) expect(mencionaDor(t)).toBe(true);
    for (const t of ['Treino melhor que o de ontem', 'Corredor de 10 km', 'Subi a carga', '', null, undefined]) expect(mencionaDor(t)).toBe(false);
  });

  test('agrupa por aluno e dia; "Precisa de atenção" (dor) primeiro e "Outras notas" depois; seção vazia não entra', () => {
    const ana1 = aviso('a1', 'Ana', '2026-11-30', '2026-11-30T15:00:00Z', { exercicioNome: 'Supino', trecho: 'Subi a carga' });
    const ana2 = aviso('a2', 'Ana', '2026-11-30', '2026-11-30T14:00:00Z', { exercicioNome: 'Remada', trecho: 'Senti dor no ombro' });
    const anaOntem = aviso('a3', 'Ana', '2026-11-29', '2026-11-29T15:00:00Z', { trecho: 'Tudo certo' });
    const bia = aviso('b1', 'Bia', '2026-11-30', '2026-11-30T16:00:00Z', { trecho: 'Gostei' });
    const secoes = secoesDasNotas([bia, anaOntem, ana2, ana1], HOJE);
    expect(secoes.map((s) => [s.chave, s.titulo, s.grupos.map((g) => [g.alunoNome, g.notas.map((n) => n.chave)])])).toEqual([
      ['atencao', 'Precisa de atenção', [['Ana', ['a1', 'a2']]]],
      ['outras', 'Outras notas', [['Bia', ['b1']], ['Ana', ['a3']]]],
    ]);
    expect(secoes[0].grupos[0]).toMatchObject({ dor: true, quando: 'Hoje · 12:00' });
    expect(secoes[0].grupos[0].notas.map((n) => n.dor)).toEqual([false, true]);
    expect(secoesDasNotas([bia], HOJE).map((s) => s.chave)).toEqual(['outras']);
    expect(secoesDasNotas([], HOJE)).toEqual([]);
    expect(gruposParaVer([bia, anaOntem, ana2, ana1], HOJE).map((g) => g.chave)).toEqual(['al-Ana|2026-11-30', 'al-Bia|2026-11-30', 'al-Ana|2026-11-29']);
  });

  test('as vistas ficam fora das seções e o histórico diz quem viu e quando', () => {
    const vista = aviso('v', 'Ana', '2026-11-30', '2026-11-30T12:00:00Z', { vistoEm: '2026-11-30T18:02:00Z', vistoPorNome: 'Saraiva' });
    const outra = aviso('w', 'Bia', '2026-11-29', '2026-11-29T12:00:00Z', { vistoEm: '2026-11-29T18:02:00Z', vistoPorNome: null });
    expect(secoesDasNotas([vista, outra], HOJE)).toEqual([]);
    expect(notasVistas([outra, ANA, vista]).map((a) => a.id)).toEqual(['v', 'w']);
    expect(rotuloDaVista('Saraiva', vista.vistoEm!, HOJE)).toBe('Vista por Saraiva · hoje 15:02');
    expect(rotuloDaVista(null, outra.vistoEm!, HOJE)).toBe('Vista · ontem 15:02');
  });

  test('linhas no bloco pelo tamanho', () => {
    expect([limiteDeNotasNoBloco(1), limiteDeNotasNoBloco(2), limiteDeNotasNoBloco(3)]).toEqual([3, 5, 10]);
  });

  test('o treino da nota: mesma sessão e mesmo dia, só com id do servidor', () => {
    const sessoes = [
      { id: undefined, sessaoUid: 'sessao-a', data: '2026-11-30' },
      { id: 's2', sessaoUid: 'sessao-b', data: '2026-11-30' },
      { id: 's3', sessaoUid: 'sessao-a', data: '2026-11-29' },
      { id: 's4', sessaoUid: 'sessao-a', data: '2026-11-30' },
    ];
    expect(sessaoDaNota(sessoes, ANA)?.id).toBe('s4');
    expect(sessaoDaNota(sessoes.slice(0, 3), ANA)).toBeNull();
    expect(sessaoDaNota([], ANA)).toBeNull();
  });
});

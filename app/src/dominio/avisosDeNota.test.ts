import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import {
  colunasDoCartao, colunasDoModal, EXERCICIO_SEM_NOME, filtrarNotas, gruposParaVer, LIMITE_DOS_AVISOS, rotuloDeVerTodas, totalNaTela,
  alunosNoCartao, linhaDaNota, notaDoAviso, notasNoCartao, rotuloDeMaisNotas, notasParaVer, notasVistas, opcoesDoFiltro, ordenarAvisos, quandoDaNota, resumoDoModal,
  rotuloDaVista, rotuloDeMarcar, secoesDasNotas, sessaoDaNota, TAMANHO_DO_TRECHO, textoDasNotasDeCima, textoDoMarcarTodas, trechoCurto, vazioDasNotas, periodoDasNotas,
} from './avisosDeNota';

const HOJE = '2026-11-30';

function aviso(id: string, alunoNome: string, data: string, criadoEm: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino {
  return {
    id, alunoId: `al-${alunoNome}`, alunoNome, exercicioNome: 'Agachamento livre', exercicioUid: `ex-${id}`, sessaoUid: 'sessao-a',
    data, criadoEm, vistoEm: null, trecho: 'Senti o joelho na última série.', dor: false, vistoPorNome: null, ...extra,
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
    expect(vazioDasNotas()).toBe('Nenhuma nota para ver nos últimos 14 dias.');
    expect([periodoDasNotas(), periodoDasNotas(7), periodoDasNotas(1), vazioDasNotas(1)])
      .toEqual(['Últimos 14 dias', 'Últimos 7 dias', 'Últimas 24 horas', 'Nenhuma nota para ver nas últimas 24 horas.']);
  });

  test('dor primeiro, da mais nova à mais antiga; as outras depois, na mesma ordem', () => {
    const dorVelha = aviso('d1', 'Caio', '2026-11-20', '2026-11-20T12:00:00Z', { dor: true });
    const dorNova = aviso('d2', 'Davi', '2026-11-25', '2026-11-25T12:00:00Z', { dor: true });
    expect(notasParaVer([dorVelha, ANA, BRUNO, dorNova]).map((a) => a.id)).toEqual(['d2', 'd1', 'a1', 'b1']);
  });

  test('total: o exato da API com o que a tela já marcou ou devolveu', () => {
    const vista = { ...ANA, vistoEm: '2026-11-30T13:00:00Z' };
    expect(totalNaTela(63, [ANA, BRUNO], [ANA, BRUNO])).toBe(63);
    expect(totalNaTela(63, [ANA, BRUNO], [vista, BRUNO])).toBe(62);
    expect(totalNaTela(62, [vista, BRUNO], [ANA, BRUNO])).toBe(63);
  });

  test('o rodapé diz o total e só aparece com mais notas do que as mostradas', () => {
    expect([rotuloDeVerTodas(0, 0), rotuloDeVerTodas(1, 1), rotuloDeVerTodas(6, 6)]).toEqual([null, null, null]);
    expect([rotuloDeVerTodas(7, 6), rotuloDeVerTodas(45, 6), rotuloDeVerTodas(63, 6)]).toEqual(['Ver todas as notas (7)', 'Ver todas as notas (45)', 'Ver todas as notas (63)']);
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

  test('dor é a do servidor (lê a nota inteira), não a do trecho; sem permissão (nulo) não marca', () => {
    expect(linhaDaNota({ ...ANA, trecho: 'Treino bom hoje…', dor: true }, HOJE).dor).toBe(true);
    expect(linhaDaNota({ ...ANA, dor: null }, HOJE).dor).toBe(false);
  });

  test('agrupa por aluno e dia; "Precisa de atenção" (dor) primeiro e "Outras notas" depois; seção vazia não entra', () => {
    const ana1 = aviso('a1', 'Ana', '2026-11-30', '2026-11-30T15:00:00Z', { exercicioNome: 'Supino', trecho: 'Subi a carga' });
    const ana2 = aviso('a2', 'Ana', '2026-11-30', '2026-11-30T14:00:00Z', { exercicioNome: 'Remada', trecho: 'Senti dor no ombro', dor: true });
    const anaOntem = aviso('a3', 'Ana', '2026-11-29', '2026-11-29T15:00:00Z', { trecho: 'Tudo certo' });
    const bia = aviso('b1', 'Bia', '2026-11-30', '2026-11-30T16:00:00Z', { trecho: 'Gostei' });
    const secoes = secoesDasNotas([bia, anaOntem, ana2, ana1], HOJE);
    expect(secoes.map((s) => [s.chave, s.titulo, s.grupos.map((g) => [g.alunoNome, g.notas.map((n) => n.chave)])])).toEqual([
      ['atencao', 'Precisa de atenção', [['Ana', ['a2', 'a1']]]],
      ['outras', 'Outras notas', [['Bia', ['b1']], ['Ana', ['a3']]]],
    ]);
    expect(secoes[0].grupos[0]).toMatchObject({ dor: true, quando: 'Hoje · 11:00' });
    // A nota de dor vem primeiro no cartão, mesmo sendo a mais antiga, e é dela o horário.
    expect(secoes[0].grupos[0].notas.map((n) => n.dor)).toEqual([true, false]);
    // "Precisa de atenção" conta só a de dor; a outra nota da Ana conta em "Outras notas" e a soma é o total.
    expect(secoes.map((s) => [s.total, s.noCartaoDeCima])).toEqual([[1, 0], [3, 1]]);
    expect(secoes[0].total + secoes[1].total).toBe(4);
    // Todas as sem dor estão no cartão de cima: a seção continua contando, sem cartão próprio.
    expect(secoesDasNotas([ana2, ana1], HOJE).map((s) => [s.chave, s.total, s.grupos.length])).toEqual([['atencao', 1, 1], ['outras', 1, 0]]);
    expect([textoDasNotasDeCima(0), textoDasNotasDeCima(1), textoDasNotasDeCima(2)]).toEqual([null, '1 delas está acima, no cartão de quem também tem nota de dor.',
      '2 delas estão acima, no cartão de quem também tem nota de dor.']);
    // O grupo com dor entra pela nota de dor mais nova dele, não pela outra nota que chegou depois.
    const caioDor = aviso('c1', 'Caio', '2026-11-30', '2026-11-30T14:30:00Z', { dor: true });
    expect(gruposParaVer([ana1, ana2, caioDor], HOJE).map((g) => [g.alunoNome, g.quando])).toEqual([['Caio', 'Hoje · 11:30'], ['Ana', 'Hoje · 11:00']]);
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

  test('filtro e busca do modal: contagens, resumo e o que "Marcar todas" diz', () => {
    const dor = aviso('d', 'Bianca', '2026-11-30', '2026-11-30T12:00:00Z', { dor: true });
    const jose = aviso('j', 'José Fictício', '2026-11-30', '2026-11-30T12:00:00Z');
    const todas = [ANA, ANA_VISTA, dor, jose];
    const ids = (f: 'ver' | 'dor' | 'vistas', b?: string) => filtrarNotas(todas, f, b).map((a) => a.id);
    expect([ids('ver'), ids('dor'), ids('vistas')]).toEqual([['a1', 'd', 'j'], ['d'], ['a2']]);
    // Sem acento e sem maiúsculas; a busca combina com o filtro.
    expect([ids('ver', ' JOSE '), ids('dor', 'jose'), ids('vistas', 'an')]).toEqual([['j'], [], ['a2']]);
    expect(opcoesDoFiltro(todas, 3).map((o) => o.rotulo)).toEqual(['Para ver 3', 'Só dor 1', 'Já vistas']);
    expect([resumoDoModal(todas, 'ver', '', 3), resumoDoModal(todas, 'dor', '', 3), resumoDoModal(todas, 'ver', 'jose', 3), resumoDoModal(todas, 'vistas', '', 3)]).toEqual([
      '3 notas · últimos 14 dias', '1 de 3 notas · últimos 14 dias', '1 de 3 notas · últimos 14 dias', '1 nota vista · últimos 14 dias']);
    const cheio = Array.from({ length: LIMITE_DOS_AVISOS }, (_, i) => aviso(`t${i}`, 'Ana', '2026-11-30', '2026-11-30T12:00:00Z', { dor: i < 2 }));
    // Lista cortada em 50: o total é o da API; "+" só no que se conta na própria lista e pode ter ficado de fora.
    expect(opcoesDoFiltro(cheio, 63).map((o) => o.rotulo)).toEqual(['Para ver 63', 'Só dor 2', 'Já vistas']);
    expect(opcoesDoFiltro(cheio.map((a) => ({ ...a, dor: true })), 63)[1].rotulo).toBe('Só dor 50+');
    expect(resumoDoModal(cheio, 'ver', '', 63)).toBe('50 de 63 notas · últimos 14 dias');
    expect(resumoDoModal(cheio, 'ver', '', 63, 7)).toBe('50 de 63 notas · últimos 7 dias');
    expect(resumoDoModal(cheio.map((a, i) => (i < 5 ? { ...a, vistoEm: a.criadoEm } : a)), 'vistas', '', 58)).toBe('5+ notas vistas · últimos 14 dias');
    expect([textoDoMarcarTodas(40, 2), textoDoMarcarTodas(1, 1), textoDoMarcarTodas(3, 0)]).toEqual([
      'Marcar 40 como vistas (as 2 de dor continuam na lista)', 'Marcar 1 como vista (a de dor continua na lista)', 'Marcar 3 como vistas']);
    expect([rotuloDeMarcar(1), rotuloDeMarcar(3)]).toEqual(['Marcar como vista', 'Marcar as 3 como vistas']);
  });

  test('colunas: nunca mais que os cartões', () => {
    expect([colunasDoCartao(5)(500), colunasDoCartao(5)(800), colunasDoCartao(5)(1300), colunasDoCartao(2)(1300), colunasDoCartao(1)(1300)]).toEqual([1, 2, 3, 2, 1]);
    expect([colunasDoModal(5)(899), colunasDoModal(5)(900), colunasDoModal(1)(1066)]).toEqual([1, 2, 1]);
  });

  test('alunos no cartão pela largura: 3 numa coluna, 4 em duas, 6 em três', () => {
    expect([alunosNoCartao(0), alunosNoCartao(500), alunosNoCartao(800), alunosNoCartao(1300)]).toEqual([3, 3, 4, 6]);
  });

  test('até 2 notas por cartão, e nenhuma de dor escondida no "+1 nota"', () => {
    const n = (chave: string, dor = false) => ({ chave, dor });
    const chaves = (notas: { chave: string; dor: boolean }[]) => notasNoCartao(notas).map((x) => x.chave);
    expect(chaves([n('a')])).toEqual(['a']);
    expect(chaves([n('a'), n('b'), n('c')])).toEqual(['a', 'b']);
    expect(chaves([n('d', true), n('a'), n('b')])).toEqual(['d', 'a']);
    expect(chaves([n('d1', true), n('d2', true), n('d3', true), n('a'), n('b')])).toEqual(['d1', 'd2', 'd3']);
    expect([rotuloDeMaisNotas(1), rotuloDeMaisNotas(3)]).toEqual(['+1 nota', '+3 notas']);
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

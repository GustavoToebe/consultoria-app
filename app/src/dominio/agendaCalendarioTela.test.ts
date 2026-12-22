import { CHAVES_DA_AGENDA } from '../tema/tokens';
import { horaDoPontoDaGrade, itensDaCelula, posicaoDoResumo, acaoDoAtalho, ATALHOS_DA_AGENDA } from './agendaCalendario';
import { ROTULOS_DAS_CORES_DA_AGENDA, textoDaRepeticaoDoEvento } from './agendaEvento';

/** Regras pequenas da tela da Agenda (passo 13): atalhos, "+N" do Mês, hora do clique na grade, nomes das cores e repetição por extenso. */

describe('acaoDoAtalho', () => {
  it('D, S, M, A e L abrem as visões, também em maiúscula (uso rápido, 22/12)', () => {
    expect(['d', 's', 'm', 'a', 'l'].map((t) => acaoDoAtalho(t))).toEqual(['dia', 'semana', 'mes', 'ano', 'lista'].map((visao) => ({ tipo: 'visao', visao })));
    expect(acaoDoAtalho('M')).toEqual({ tipo: 'visao', visao: 'mes' });
  });

  it('T vai para hoje, C cria, "?" mostra a lista e as setas andam', () => {
    expect(acaoDoAtalho('t')).toEqual({ tipo: 'hoje' });
    expect(acaoDoAtalho('C')).toEqual({ tipo: 'criar' });
    expect(acaoDoAtalho('?')).toEqual({ tipo: 'ajuda' });
    expect(acaoDoAtalho('ArrowLeft')).toEqual({ tipo: 'andar', sentido: -1 });
    expect(acaoDoAtalho('ArrowRight')).toEqual({ tipo: 'andar', sentido: 1 });
    expect(acaoDoAtalho('ArrowRight', { setasOcupadas: true })).toBeNull();
  });

  it('toda tecla da janela dos atalhos faz alguma coisa', () => {
    const tecla: Record<string, string> = { '←': 'ArrowLeft', '→': 'ArrowRight' };
    for (const a of ATALHOS_DA_AGENDA) for (const t of a.teclas) expect(acaoDoAtalho(tecla[t] ?? t)).not.toBeNull();
  });

  it('não vale com Ctrl, Alt ou Meta, com o foco num campo nem com algo aberto por cima', () => {
    expect(acaoDoAtalho('d', { ctrl: true })).toBeNull();
    expect(acaoDoAtalho('d', { alt: true })).toBeNull();
    expect(acaoDoAtalho('d', { meta: true })).toBeNull();
    expect(acaoDoAtalho('d', { emCampo: true })).toBeNull();
    expect(acaoDoAtalho('d', { sobreposto: true })).toBeNull();
  });

  it('outra tecla não é atalho', () => {
    expect(acaoDoAtalho('k')).toBeNull();
    expect(acaoDoAtalho('Enter')).toBeNull();
    // As teclas de antes (W e Y) saíram: as visões têm a letra do nome em português.
    expect(acaoDoAtalho('w')).toBeNull();
    expect(acaoDoAtalho('constructor')).toBeNull();
    expect(acaoDoAtalho('')).toBeNull();
  });
});

describe('itensDaCelula', () => {
  it('até o limite mostra todos', () => {
    expect(itensDaCelula([1, 2, 3], 3)).toEqual({ visiveis: [1, 2, 3], mais: 0 });
  });

  it('passou do limite: a última linha vira "+N" com o que sobrou', () => {
    expect(itensDaCelula([1, 2, 3, 4], 3)).toEqual({ visiveis: [1, 2], mais: 2 });
    expect(itensDaCelula([1, 2, 3, 4, 5, 6], 4)).toEqual({ visiveis: [1, 2, 3], mais: 3 });
  });

  it('limite 1 com mais itens: só o "+N"', () => {
    expect(itensDaCelula(['a', 'b'], 1)).toEqual({ visiveis: [], mais: 2 });
  });
});

describe('horaDoPontoDaGrade', () => {
  it('arredonda para baixo à meia hora', () => {
    expect(horaDoPontoDaGrade(0, 48)).toBe('00:00');
    expect(horaDoPontoDaGrade(48 * 9 + 10, 48)).toBe('09:00');
    expect(horaDoPontoDaGrade(48 * 9 + 24, 48)).toBe('09:30');
    expect(horaDoPontoDaGrade(48 * 14 + 47, 48, 15)).toBe('14:45');
  });

  it('fora da grade fica no primeiro ou no último passo do dia', () => {
    expect(horaDoPontoDaGrade(-20, 48)).toBe('00:00');
    expect(horaDoPontoDaGrade(48 * 30, 48)).toBe('23:30');
  });
});

describe('posicaoDoResumo', () => {
  const janela = { largura: 1280, altura: 720 };
  const resumo = { largura: 360, altura: 300 };

  it('fica à direita do item quando cabe, na altura dele', () => {
    expect(posicaoDoResumo({ x: 400, y: 200, w: 90, h: 48 }, resumo, janela)).toEqual({ esquerda: 498, topo: 200 });
  });

  it('sem lugar à direita vai para a esquerda', () => {
    expect(posicaoDoResumo({ x: 1100, y: 200, w: 90, h: 48 }, resumo, janela)).toEqual({ esquerda: 732, topo: 200 });
  });

  it('sem lugar dos dois lados (item largo, a lista do Início) vai embaixo do item, ou em cima se embaixo não couber, sem cobri-lo', () => {
    const estreita = { largura: 700, altura: 720 };
    expect(posicaoDoResumo({ x: 200, y: 200, w: 200, h: 48 }, resumo, estreita)).toEqual({ esquerda: 200, topo: 256 });
    expect(posicaoDoResumo({ x: 300, y: 600, w: 200, h: 48 }, resumo, estreita)).toEqual({ esquerda: 300, topo: 292 });
  });

  it('sem lugar nenhum (resumo mais alto que a janela), encosta na borda sem sair da janela', () => {
    expect(posicaoDoResumo({ x: 200, y: 200, w: 200, h: 48 }, { largura: 360, altura: 900 }, { largura: 700, altura: 720 })).toEqual({ esquerda: 324, topo: 16 });
  });

  it('item embaixo puxa o resumo para dentro; resumo mais alto que a janela fica no topo', () => {
    expect(posicaoDoResumo({ x: 400, y: 600, w: 90, h: 48 }, resumo, janela).topo).toBe(404);
    expect(posicaoDoResumo({ x: 400, y: 600, w: 90, h: 48 }, { largura: 360, altura: 900 }, janela).topo).toBe(16);
  });
});

describe('ROTULOS_DAS_CORES_DA_AGENDA', () => {
  it('toda cor da paleta tem nome', () => {
    for (const chave of CHAVES_DA_AGENDA) expect(ROTULOS_DAS_CORES_DA_AGENDA[chave]).toMatch(/^\p{Lu}/u);
    expect(Object.keys(ROTULOS_DAS_CORES_DA_AGENDA).sort()).toEqual([...CHAVES_DA_AGENDA].sort());
  });
});

describe('textoDaRepeticaoDoEvento', () => {
  const hoje = '2026-10-19';

  it('avulso', () => {
    expect(textoDaRepeticaoDoEvento(null, hoje)).toBe('Não se repete');
    expect(textoDaRepeticaoDoEvento({ tipo: 'NENHUMA' }, hoje)).toBe('Não se repete');
  });

  it('semanal com os dias na ordem da semana e a data final', () => {
    expect(textoDaRepeticaoDoEvento({ tipo: 'SEMANAL', diasDaSemana: ['WEDNESDAY', 'MONDAY'], ate: '2026-11-30' }, hoje))
      .toBe('Toda semana: segunda e quarta, até 30/11');
    expect(textoDaRepeticaoDoEvento({ tipo: 'SEMANAL', diasDaSemana: ['FRIDAY', 'MONDAY', 'WEDNESDAY'] }, hoje))
      .toBe('Toda semana: segunda, quarta e sexta, sem fim');
  });

  it('número de vezes e data de outro ano', () => {
    expect(textoDaRepeticaoDoEvento({ tipo: 'DIARIA', vezes: 10 }, hoje)).toBe('Todo dia, 10 vezes');
    expect(textoDaRepeticaoDoEvento({ tipo: 'MENSAL', ate: '2027-03-01' }, hoje)).toBe('Todo mês, até 01/03/2027');
    expect(textoDaRepeticaoDoEvento({ tipo: 'DIAS_UTEIS' }, hoje)).toBe('Dias úteis (segunda a sexta), sem fim');
    expect(textoDaRepeticaoDoEvento({ tipo: 'ANUAL', vezes: 3 }, hoje)).toBe('Todo ano, 3 vezes');
  });
});

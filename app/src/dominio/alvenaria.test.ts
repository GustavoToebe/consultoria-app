import { colunasDaAlvenaria, corteEmDuasColunas, grupoDomina, posicoesDaAlvenaria } from './alvenaria';

// Pesos do acesso total no hub (itens + 1): Sua conta 5, Consultoria 5, Equipe 4, Alunos e atendimento 8, Financeiro 4,
// Dados 3, Ajuda 3.
const HUB = [5, 5, 4, 8, 4, 3, 3];

describe('colunasDaAlvenaria', () => {
  it('cada item vai para a coluna mais baixa no momento; no empate, a da esquerda', () => {
    expect(colunasDaAlvenaria(HUB, 2)).toEqual([0, 1, 0, 1, 0, 0, 1]); // 16 e 16
    expect(colunasDaAlvenaria(HUB, 3)).toEqual([0, 1, 2, 2, 0, 1, 1]); // 9, 11 e 12
    expect(colunasDaAlvenaria(HUB, 4)).toEqual([0, 1, 2, 3, 2, 0, 1]); // 8, 8, 8 e 8
  });

  // Aparência e preferências do treinador na web (`ui/PreferenciasDoApp`, 28/11): Leitura 9, Layout 3, Treino e dados 6 (5
  // sem a unidade da carga; a "Prévia do aluno no editor de séries" entrou em 28/11), Navegador 2 e o cartão Avisos no
  // celular por último, com qualquer peso. Tema e cores pesa 14 na faixa normal (coluna de ~500 px) e 10 na larga e na
  // ultralarga (coluna de ~800, as grades com mais opções por linha: `EXTRA_DO_TEMA`).
  it('Aparência na faixa normal (2 colunas): Tema, Navegador e Avisos de um lado; Leitura, Layout e Treino do outro', () => {
    for (const avisos of [2, 3, 4]) for (const treino of [6, 5]) {
      expect(colunasDaAlvenaria([14, 9, 3, treino, 2, avisos], 2)).toEqual([0, 1, 1, 1, 0, 0]);
    }
  });

  it('Aparência na faixa larga (2 colunas): Treino desce para baixo de Tema; Navegador e Avisos ficam embaixo de Layout', () => {
    // Medido em 1920: Tema 810 + Treino 400 contra Leitura 640 + Layout 220 + Navegador 140 + Avisos 130 (com 14, 181 px de diferença).
    for (const avisos of [2, 3, 4]) for (const treino of [6, 5]) {
      expect(colunasDaAlvenaria([10, 9, 3, treino, 2, avisos], 2)).toEqual([0, 1, 1, 0, 1, 1]);
    }
  });

  it('Aparência na ultralarga (3 colunas): Avisos embaixo de Treino e dados (de Leitura sem a unidade)', () => {
    for (const avisos of [2, 3, 4]) for (const treino of [6, 5]) {
      // Com a unidade (6), Layout e Treino somam 9 e empatam com Leitura: Navegador vai para baixo de Leitura e os Avisos
      // para a coluna de Treino. Sem ela (5): Navegador embaixo de Treino e os Avisos embaixo de Leitura.
      expect(colunasDaAlvenaria([10, 9, 3, treino, 2, avisos], 3)).toEqual(treino === 6 ? [0, 1, 2, 2, 1, 2] : [0, 1, 2, 2, 2, 1]);
    }
  });

  it('uma coluna (ou zero) leva tudo para a primeira; sem itens, nada', () => {
    expect(colunasDaAlvenaria(HUB, 1)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(colunasDaAlvenaria([3, 2], 0)).toEqual([0, 0]);
    expect(colunasDaAlvenaria([], 3)).toEqual([]);
  });
});

describe('posicoesDaAlvenaria', () => {
  it('empilha cada coluna com o vão entre um item e o de baixo e mede a coluna mais alta', () => {
    expect(posicoesDaAlvenaria([0, 1, 0, 1], [100, 50, 30, 200], 2, 24)).toEqual({ topos: [0, 0, 124, 74], altura: 274 });
  });

  it('o primeiro de cada coluna fica no topo mesmo com altura ainda não medida (0); coluna vazia não conta', () => {
    expect(posicoesDaAlvenaria([0, 0, 1], [0, 40, 10], 3, 24)).toEqual({ topos: [0, 24, 0], altura: 64 });
    expect(posicoesDaAlvenaria([], [], 2, 24)).toEqual({ topos: [], altura: 0 });
  });
});

describe('grupoDomina', () => {
  it('um grupo só ou com mais de 60% do peso domina; grupos parecidos, não', () => {
    expect(grupoDomina([26])).toBe(true);
    expect(grupoDomina([3, 22, 2])).toBe(true);
    expect(grupoDomina([6, 4, 5, 3, 4, 6, 3, 4])).toBe(false);
    expect(grupoDomina([])).toBe(false);
  });
});

describe('corteEmDuasColunas', () => {
  it('corta onde as duas colunas seguidas ficam com o peso mais parecido, sem mudar a ordem', () => {
    expect(corteEmDuasColunas([6, 4, 5, 3, 4, 6, 3, 4])).toBe(4); // 18 | 17
    expect(corteEmDuasColunas([1, 1, 10])).toBe(2);
  });
  it('no empate, a coluna da esquerda fica com o maior', () => {
    expect(corteEmDuasColunas([2, 2, 2, 2])).toBe(2);
    expect(corteEmDuasColunas([3, 2, 3])).toBe(2);
  });
  it('um grupo só (ou nenhum) não corta', () => {
    expect(corteEmDuasColunas([5])).toBe(1);
    expect(corteEmDuasColunas([])).toBe(0);
  });
});

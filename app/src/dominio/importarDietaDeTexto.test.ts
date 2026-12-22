import type { Alimento, ConteudoDieta, ItemDieta, Refeicao } from '../api/tipos';
import { normalizarDieta } from './dieta';
import {
  comSubstitutosDaObservacao, lerDietaDeTexto, ligarAlimento, modoDeTrazerDieta, procuradorDeAlimento, REFEICOES_POR_SECAO, refeicoesQueCabem,
  textoDoResumoDaDieta, trazerDietaLida, variacoesQueCabem,
} from './importarDietaDeTexto';

// O uid novo sai do expo-crypto, que no Jest não gera nada: contador no lugar.
jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const alimento = (id: string, nome: string, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 100, proteina: 10, carboidrato: 10, gordura: 1, fibra: null,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra,
});

/** Biblioteca fictícia: o "Ovo" converte unidade em gramas; "Feijão" está duas vezes (catálogo e próprio). */
const BIBLIOTECA: Alimento[] = [
  alimento('al-arroz', 'Arroz branco', { kcal: 130 }),
  alimento('al-ovo', 'Ovo', { kcal: 140, gramasPorUnidade: 50 }),
  alimento('al-azeite', 'Azeite de oliva'),
  alimento('al-feijao-1', 'Feijão carioca'),
  alimento('al-feijao-2', 'Feijao Carioca'),
  alimento('al-frutas', 'Frutas'),
];

const ler = (texto: string) => lerDietaDeTexto(texto, BIBLIOTECA);
const itensDe = (r: Refeicao) => r.opcoes[0].itens;
const resumoDoItem = (i: ItemDieta) => [i.nome, i.quantidade, i.unidade, i.alimentoId];

describe('lerDietaDeTexto: formatos comuns', () => {
  const TEXTO = `Plano alimentar - Aluna Fictícia
Objetivo: definição

Refeição 1 – Café da manhã (07:00)
100 g Arroz branco
2 ovos
1 colher de sopa de azeite
Pão integral 2 fatias
Obs: tomar café sem açúcar

Almoço 12h30
- Arroz branco – 150g
- Feijão carioca - 80 g
- Frango grelhado 120g ou Tilápia 150g
- Salada verde à vontade

Lanche da tarde
1 banana (90 g)
Iogurte natural 170 ml
Ou: Leite desnatado 200 ml

Jantar
Batata doce 1,5 kg
Ovo 3 un (150 g)
ou
Clara de ovo 4 un`;

  it('lê refeições com horário, alimentos com a quantidade antes e depois, e liga só o nome igual a um único item', () => {
    const l = ler(TEXTO);
    expect(l.refeicoes.map((r) => [r.nome, r.horario])).toEqual([
      ['Café da manhã', '07:00'], ['Almoço', '12:30'], ['Lanche da tarde', null], ['Jantar', null],
    ]);
    const [cafe, almoco, lanche, jantar] = l.refeicoes;
    expect(itensDe(cafe).map(resumoDoItem)).toEqual([
      ['Arroz branco', 100, 'g', 'al-arroz'],
      ['Ovo', 2, 'un', 'al-ovo'],
      ['azeite', null, 'g', null],
      ['Pão integral', null, 'g', null],
    ]);
    // Com o mesmo nome na biblioteca: kcal pela conta do editor (2 un × 50 g × 140/100 g).
    expect(itensDe(cafe)[1].kcal).toBe(140);
    expect(itensDe(cafe)[0].kcal).toBe(130);
    // Sem vínculo: manual e sem valor, nunca inventado.
    expect(itensDe(cafe)[2]).toMatchObject({ manual: true, kcal: null, observacao: '1 colher de sopa' });
    expect(itensDe(cafe)[3].observacao).toBe('2 fatias');
    expect(cafe.observacao).toBe('tomar café sem açúcar');
    // Dois itens com o mesmo nome na biblioteca: nenhum vínculo.
    expect(itensDe(almoco).map(resumoDoItem)).toEqual([
      ['Arroz branco', 150, 'g', 'al-arroz'],
      ['Feijão carioca', 80, 'g', null],
      ['Frango grelhado', 120, 'g', null],
      ['Salada verde', null, 'g', null],
    ]);
    expect(itensDe(almoco)[3].observacao).toBe('à vontade');
    // O "ou" com quantidade vira substituto de verdade (sem somar), não texto na observação.
    expect(itensDe(almoco)[2]).toMatchObject({ observacao: null, substitutos: [{ alimentoId: null, nome: 'Tilápia', quantidade: 150, unidade: 'g' }] });
    expect(itensDe(lanche).map(resumoDoItem)).toEqual([['banana', 90, 'g', null], ['Iogurte natural', 170, 'ml', null]]);
    expect(itensDe(lanche)[0].observacao).toBe('1 un');
    expect(itensDe(lanche)[1].substitutos).toMatchObject([{ nome: 'Leite desnatado', quantidade: 200, unidade: 'ml' }]);
    expect(itensDe(jantar).map(resumoDoItem)).toEqual([['Batata doce', 1500, 'g', null], ['Ovo', 150, 'g', 'al-ovo']]);
    expect(itensDe(jantar)[1]).toMatchObject({ observacao: '3 un', substitutos: [{ nome: 'Clara de ovo', quantidade: 4, unidade: 'un' }] });
    expect(l.resumo).toMatchObject({ refeicoes: 4, alimentos: 12, semVinculo: 8, semQuantidade: 3 });
    expect(textoDoResumoDaDieta(l.resumo)).toBe('4 refeições · 12 alimentos');
    // Substituto e falta de quantidade aparecem no próprio item da conferência, não como aviso.
    expect(l.avisos).toEqual([]);
    // O cabeçalho do documento (antes da 1ª refeição) aparece no "Não reconhecido": nada some calado.
    expect(l.ignoradas).toEqual(['Plano alimentar - Aluna Fictícia', 'Objetivo: definição']);
    expect(l.origens[itensDe(cafe)[1].uid]).toEqual({ termo: 'ovos', medida: null });
  });

  it('nunca inventa quantidade: medida caseira sem peso fica vazia, e "(10 g)" vale', () => {
    const l = ler('Café da manhã\n1 colher de sopa de azeite\n1 xícara de chá de leite\n2 colheres de sopa de aveia (30 g)\nAzeite de oliva - 1 colher de sopa');
    const itens = itensDe(l.refeicoes[0]);
    expect(itens.map((i) => [i.nome, i.quantidade, i.observacao])).toEqual([
      ['azeite', null, '1 colher de sopa'],
      ['leite', null, '1 xícara de chá'],
      ['aveia', 30, '2 colheres de sopa'],
      ['Azeite de oliva', null, '1 colher de sopa'],
    ]);
    // Ligado, mas sem quantidade: os valores ficam vazios até o treinador informar.
    expect(itens[3]).toMatchObject({ alimentoId: 'al-azeite', kcal: null, manual: false });
  });

  it('ponto de milhar é mil; ponto ou vírgula com outra casa é decimal', () => {
    const l = ler('Almoço\nÁgua fictícia 1.000 ml\nArroz branco 205.7 g\nBatata 1,5 kg');
    expect(itensDe(l.refeicoes[0]).map((i) => [i.quantidade, i.unidade])).toEqual([[1000, 'ml'], [205.7, 'g'], [1500, 'g']]);
  });

  it('"Frutas (… ou …)" e "cozido ou frito" não viram substituição; o parêntese tenta o nome sem ele', () => {
    const l = ler('Lanche\n• Frutas (mamão, melão ou kiwi)   150g   |  60 kcal  ·  P: 0.8g\n• Ovo cozido ou frito (grande)   2 un (100g)');
    expect(itensDe(l.refeicoes[0]).map((i) => [i.nome, i.quantidade, i.unidade, i.alimentoId, i.observacao])).toEqual([
      ['Frutas', 150, 'g', 'al-frutas', null],
      ['Ovo cozido ou frito (grande)', 100, 'g', null, '2 un'],
    ]);
  });

  it('refeição sem alimento sai com aviso; só a lista de alimentos entra numa refeição só, com aviso', () => {
    const l = ler('Ceia\nObs: só se tiver fome\nJantar\nArroz branco 100 g');
    expect(l.refeicoes.map((r) => r.nome)).toEqual(['Jantar']);
    expect(l.avisos).toContain('“Ceia” ficou de fora: nenhum alimento reconhecido nela.');
    const lista = ler('arroz 100 g\nfeijão 80 g');
    expect(lista.refeicoes.map((r) => [r.nome, itensDe(r).length])).toEqual([['Refeição 1', 2]]);
    expect(lista.avisos[0]).toContain('não diz de qual refeição');
    // Texto que não é dieta continua sem trazer nada.
    expect(ler('Bom dia, tudo bem?\nAté amanhã').resumo.refeicoes).toBe(0);
  });

  it('horário inválido fica em branco com aviso; "Almoço: 150 g arroz" abre a refeição com o alimento', () => {
    const l = ler('Café da manhã 25:00\n2 ovos\nAlmoço: 150 g Arroz branco\nFeijão 80 g');
    expect(l.refeicoes.map((r) => [r.nome, r.horario, itensDe(r).length])).toEqual([['Café da manhã', null, 1], ['Almoço', null, 2]]);
    expect(l.avisos.some((a) => a.includes('25:00'))).toBe(true);
  });

  it('corta no limite do servidor: 12 refeições por dia', () => {
    const texto = Array.from({ length: 14 }, (_, i) => `Refeição ${i + 1}\nArroz branco 100 g`).join('\n');
    const l = ler(texto);
    expect(l.refeicoes).toHaveLength(REFEICOES_POR_SECAO);
    expect(l.avisos.some((a) => a.includes('passou de 12 refeições'))).toBe(true);
  });
});

describe('lerDietaDeTexto: textos de PDF de sistema (fictícios, mesma estrutura)', () => {
  // "Ficha de dieta" (o formato do "Trazer dieta de PDF"): a borda das substituições não vem no texto copiado.
  const FICHA = `Ficha de dieta
Para Pessoa Fictícia, em 01/12/2026
* Os alimentos agrupados com borda laranja são opções de substituição. Escolha apenas um deles por refeição.
Plano Fictício 01
A Orientação alimentar
Segunda · Terça · Quarta · Quinta · Sexta · Sábado · Domingo
Meta de água: 2,5 litros por dia
Café da manhã
Alimento Quantidade
Pão de forma 3 Fatia(s) média(s) (75 g)
Ovo 2 Unidade(s) (100 g)
Cuscuz 90 g
Almoço
Alimento Quantidade
Arroz branco 180 g
Abacaxi, cru 120 g
Lanche da tarde
Alimento Quantidade
Paçoca 1 Unidade(s) pequena(s) (20 g)`;

  it('lê a ficha: uma dieta só (7 dias), água, medida na observação e o aviso da borda', () => {
    const l = ler(FICHA);
    expect(l.variacoes).toEqual([]);
    expect(l.aguaLitros).toBe(2.5);
    expect(l.refeicoes.map((r) => r.nome)).toEqual(['Café da manhã', 'Almoço', 'Lanche da tarde']);
    expect(itensDe(l.refeicoes[0]).map((i) => [i.nome, i.quantidade, i.unidade, i.observacao])).toEqual([
      ['Pão de forma', 75, 'g', '3 Fatia(s) média(s)'],
      ['Ovo', 100, 'g', '2 Unidade(s)'],
      ['Cuscuz', 90, 'g', null],
    ]);
    expect(itensDe(l.refeicoes[1])[1].nome).toBe('Abacaxi, cru');
    expect(itensDe(l.refeicoes[2])[0]).toMatchObject({ nome: 'Paçoca', quantidade: 20, observacao: '1 Unidade(s) pequena(s)' });
    expect(l.avisos.some((a) => a.includes('borda'))).toBe(true);
    expect(l.ignoradas).toEqual(['Plano Fictício 01']);
  });

  // "Sugestão de plano alimentar": identificação, macros do dia, refeições com kcal por item, orientações, suplementação e peso.
  const SUGESTAO = `SUGESTÃO DE PLANO ALIMENTAR
IDENTIFICAÇÃO DO ALUNO
Nome Pessoa Fictícia
Objetivo Exemplo
Data Início 01/01/2026
DISTRIBUIÇÃO DIÁRIA DE MACRONUTRIENTES
Calorias Totais 1800 kcal
Proteína 150.0 g
SUGESTÃO DE PLANO ALIMENTAR
Sugestão — Refeição 1  —  CAFÉ DA MANHÃ
• Pão de forma integral   60g   |  150 kcal  ·  P: 5.0g  ·  C: 25.0g  ·  G: 2.0g
• Ovo inteiro cozido ou mexido (médio)   2 un (100g)   |  140 kcal  ·  P: 12.0g  ·  C: 1.0g  ·  G: 10.0g
Total: 290 kcal  ·  P: 17.0g  ·  C: 26.0g  ·  G: 12.0g
Sugestão — Refeição 2  —  ALMOÇO
• Arroz branco   120g   |  150 kcal  ·  P: 3.0g  ·  C: 33.0g  ·  G: 0.3g
• Verduras (alface, rúcula, agrião, couve ou espinafre)   100g   |  20 kcal  ·  P: 0.0g  ·  C: 0.0g
·  G: 0.0g
Total: 170 kcal  ·  P: 3.0g  ·  C: 33.0g  ·  G: 0.3g
Sugestão — Refeição 3  —  LANCHE DA TARDE / CEIA
• Frutas (banana, maçã ou pera)   120g   |  70 kcal  ·  P: 1.0g  ·  C: 18.0g  ·  G: 0.0g
ORIENTAÇÕES E RECOMENDAÇÕES
Hidratação:  2 a 3 litros de água
Refeição livre:  Uma por semana
Observações: *Tempere com ervas à vontade.
*Pode trocar o arroz por macarrão (mesmo peso)
*PROTOCOLO*
Texto fictício de protocolo
SUGESTÃO DE SUPLEMENTAÇÃO
Suplemento Dose Horário Obs
Creatina 5g Primeira refeição
ACOMPANHAMENTO DE PESO
Atualização 1 01/02/2026 70 kg 0 —
Equipe Fictícia  ·  01/12/2026`;

  it('lê a sugestão: refeições numeradas, só o alimento (sem o kcal do texto), orientações e o resto fora', () => {
    const l = ler(SUGESTAO);
    expect(l.refeicoes.map((r) => r.nome)).toEqual(['Café da manhã', 'Almoço', 'Lanche da tarde / ceia']);
    expect(itensDe(l.refeicoes[0]).map((i) => [i.nome, i.quantidade, i.unidade, i.observacao, i.kcal])).toEqual([
      ['Pão de forma integral', 60, 'g', null, null],
      ['Ovo inteiro cozido ou mexido (médio)', 100, 'g', '2 un', null],
    ]);
    expect(itensDe(l.refeicoes[1]).map((i) => [i.nome, i.quantidade])).toEqual([['Arroz branco', 120], ['Verduras (alface, rúcula, agrião, couve ou espinafre)', 100]]);
    expect(itensDe(l.refeicoes[2])[0]).toMatchObject({ nome: 'Frutas', alimentoId: 'al-frutas', quantidade: 120 });
    // Faixa de água ("2 a 3 litros") não vira número: fica como orientação.
    expect(l.aguaLitros).toBeNull();
    expect(l.orientacoes).toEqual([
      { titulo: 'Hidratação', texto: '2 a 3 litros de água' },
      { titulo: 'Refeição livre', texto: 'Uma por semana' },
      { titulo: 'Observações', texto: '*Tempere com ervas à vontade.\n*Pode trocar o arroz por macarrão (mesmo peso)' },
    ]);
    // Protocolo, suplementação e peso não entram nem aparecem nas linhas ignoradas.
    expect(l.ignoradas).toEqual([]);
    expect(JSON.stringify(l)).not.toContain('protocolo');
    expect(JSON.stringify(l)).not.toContain('70 kg');
    expect(l.avisos).toEqual(expect.arrayContaining([
      'A suplementação do texto não entra: use a aba Suplementação dos Complementos.',
      '“Acompanhamento de peso” não é parte da dieta e ficou de fora.',
    ]));
  });

  it('variações por dia: uma linha só de dias abre a variação, com o rótulo da linha ou da anterior', () => {
    const l = ler('Dias de treino: segunda a sexta\nAlmoço\nArroz branco 200 g\nFim de semana\nSábado e domingo\nAlmoço\nArroz branco 100 g');
    expect(l.refeicoes).toEqual([]);
    expect(l.variacoes.map((v) => [v.rotulo, v.dias, v.refeicoes.length])).toEqual([
      ['Dias de treino', [1, 2, 3, 4, 5], 1],
      ['Fim de semana', [6, 7], 1],
    ]);
    expect(l.resumo).toMatchObject({ refeicoes: 2, variacoes: 2 });
  });
});

describe('lerDietaDeTexto: quantidade, medida caseira e substituto', () => {
  const COM_MEDIDA = [
    ...BIBLIOTECA,
    alimento('al-pao', 'Pão', { kcal: 250, medidasCaseiras: [{ nome: 'fatia', quantidade: 25 }] }),
    alimento('al-maca', 'Maçã', { kcal: 56, gramasPorUnidade: 130 }),
    alimento('al-banana', 'Banana', { kcal: 98, gramasPorUnidade: 70 }),
  ];
  const itens = (texto: string, biblioteca = COM_MEDIDA) => itensDe(lerDietaDeTexto(`Almoço\n${texto}`, biblioteca).refeicoes[0]);

  it('"2 fatias de pão": o peso vem da medida do alimento na biblioteca; sem a medida lá, a quantidade fica vazia', () => {
    expect(itens('2 fatias de pão')[0]).toMatchObject({ alimentoId: 'al-pao', quantidade: 50, unidade: 'g', medidaCaseira: 'fatia', medidaCaseiraQtd: 2, kcal: 125, observacao: null });
    expect(itens('2 fatias de pão', BIBLIOTECA)[0]).toMatchObject({ alimentoId: null, nome: 'pão', quantidade: null, observacao: '2 fatias' });
    expect(itens('3 conchas de pão')[0]).toMatchObject({ alimentoId: 'al-pao', quantidade: null, kcal: null, observacao: '3 conchas' });
  });

  it('"1 banana ou 1 maçã": a maçã é substituta da banana, com os valores dela e sem somar', () => {
    const [banana, ...resto] = itens('1 banana ou 1 maçã');
    expect(resto).toEqual([]);
    expect(banana).toMatchObject({ alimentoId: 'al-banana', quantidade: 1, unidade: 'un', kcal: 68.6 });
    expect(banana.substitutos).toEqual([expect.objectContaining({ alimentoId: 'al-maca', nome: 'Maçã', quantidade: 1, unidade: 'un', kcal: 72.8 })]);
  });

  it('"pode trocar por": com quantidade vira substituto; sem ela fica na observação, nunca com um número inventado', () => {
    expect(itens('Frango 120 g (pode trocar por tilápia 150 g)')[0]).toMatchObject({ nome: 'Frango', quantidade: 120, substitutos: [{ nome: 'tilápia', quantidade: 150 }] });
    const [frango] = itens('Frango 120 g\nPode substituir por tilápia');
    expect(frango.observacao).toBe('Ou: tilápia');
    expect(frango.substitutos).toBeUndefined();
  });

  it('"à vontade" e número sem unidade não viram quantidade: ficam na observação', () => {
    expect(itens('frango à vontade')[0]).toMatchObject({ nome: 'frango', quantidade: null, observacao: 'à vontade' });
    expect(itens('150 arroz branco')[0]).toMatchObject({ alimentoId: 'al-arroz', quantidade: null, kcal: null, observacao: '150 (sem unidade no texto)' });
    expect(itens('Arroz branco 150')[0]).toMatchObject({ alimentoId: 'al-arroz', quantidade: null, observacao: '150 (sem unidade no texto)' });
  });

  it('mostra todas as linhas que não viraram nada, sem teto', () => {
    const l = ler(`${Array.from({ length: 12 }, (_, i) => `Cabeçalho fictício número ${String.fromCharCode(65 + i)}`).join('\n')}\nAlmoço\nArroz branco 100 g\n???`);
    expect(l.ignoradas).toHaveLength(13);
  });

  it('ligar na conferência aplica a medida escrita que a biblioteca conhece', () => {
    const [pao] = itens('2 fatias de pão', BIBLIOTECA);
    expect(ligarAlimento(pao, COM_MEDIDA.find((a) => a.id === 'al-pao')!, '2 fatias')).toMatchObject({ alimentoId: 'al-pao', quantidade: 50, medidaCaseiraQtd: 2, observacao: null, kcal: 125 });
  });

  it('o "Ou: …" que a API guarda na observação do arquivo também vira substituto', () => {
    const [arroz] = itens('Arroz branco 100 g');
    const r = comSubstitutosDaObservacao({ ...arroz, observacao: '4 colheres. Ou: Maçã 100 g · Batata doce' }, procuradorDeAlimento(COM_MEDIDA));
    expect(r).toMatchObject({ observacao: '4 colheres. Ou: Batata doce', substitutos: [{ alimentoId: 'al-maca', quantidade: 100, kcal: 56 }] });
  });
});

describe('trazer para o editor', () => {
  const comRefeicao = (): ConteudoDieta => ({
    ...normalizarDieta(null),
    orientacoes: [{ titulo: 'Já tinha', texto: 'fica' }],
    aguaLitros: 3,
    refeicoes: [{ uid: 'r-antiga', nome: 'Antiga', horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: 'o', rotulo: 'A', itens: [{ uid: 'i', alimentoId: null, nome: 'Item', quantidade: 1, unidade: 'un', kcal: 10, proteina: null, carboidrato: null, gordura: null, manual: true }] }] }],
  });
  const lida = ler('Almoço\nArroz branco 100 g\nORIENTAÇÕES\nBeba água\nMeta de água: 2 litros');

  it('plano vazio: substitui (e a água entra só onde não havia)', () => {
    const vazio = normalizarDieta(null);
    expect(modoDeTrazerDieta(vazio)).toBe('SUBSTITUIR');
    const novo = trazerDietaLida(vazio, lida, null);
    expect(novo.refeicoes.map((r) => r.nome)).toEqual(['Almoço']);
    expect(novo.aguaLitros).toBe(2);
    expect(novo.orientacoes).toEqual([{ titulo: 'Orientações', texto: 'Beba água' }]);
  });

  it('plano com alimento: acrescenta ao fim da seção aberta, com uid novo, sem trocar a água', () => {
    const atual = comRefeicao();
    expect(modoDeTrazerDieta(atual)).toBe('ADICIONAR');
    const novo = trazerDietaLida(atual, lida, null);
    expect(novo.refeicoes.map((r) => r.nome)).toEqual(['Antiga', 'Almoço']);
    expect(novo.refeicoes[1].uid).not.toBe(lida.refeicoes[0].uid);
    expect(novo.aguaLitros).toBe(3);
    expect(novo.orientacoes.map((o) => o.titulo)).toEqual(['Já tinha', 'Orientações']);
  });

  it('acrescentar respeita o limite de 12 por dia', () => {
    expect(refeicoesQueCabem(11, lida)).toBe(1);
    expect(refeicoesQueCabem(12, lida)).toBe(0);
    const atual = { ...comRefeicao(), refeicoes: Array.from({ length: 12 }, (_, i) => ({ ...comRefeicao().refeicoes[0], uid: `r${i}` })) };
    expect(trazerDietaLida(atual, lida, null).refeicoes).toHaveLength(12);
  });

  it('variações num plano já montado entram depois, sem dia: nada do plano some', () => {
    const comVariacoes = ler('Segunda a sexta\nAlmoço\nArroz branco 100 g\nSábado e domingo\nJantar\nArroz branco 50 g');
    const novo = trazerDietaLida(comRefeicao(), comVariacoes, null);
    expect(novo.refeicoes).toEqual([]);
    expect(novo.variacoes.map((v) => [v.dias, v.refeicoes.map((r) => r.nome)])).toEqual([[[1, 2, 3, 4, 5, 6, 7], ['Antiga']], [[], ['Almoço']], [[], ['Jantar']]]);
    const cheia = { ...comRefeicao(), variacoes: Array.from({ length: 6 }, (_, i) => ({ uid: `v${i}`, rotulo: `V${i}`, dias: [], refeicoes: comRefeicao().refeicoes })), refeicoes: [] };
    expect(variacoesQueCabem(cheia, comVariacoes)).toBe(1);
    expect(trazerDietaLida(cheia, comVariacoes, 'v0').variacoes).toHaveLength(7);
  });

  it('o objetivo do arquivo só entra onde o plano não tem', () => {
    const doArquivo = { ...lida, objetivo: 'Do arquivo' };
    expect(trazerDietaLida(normalizarDieta(null), doArquivo, null).objetivo).toBe('Do arquivo');
    expect(trazerDietaLida({ ...comRefeicao(), objetivo: 'Meu' }, doArquivo, null).objetivo).toBe('Meu');
  });
});

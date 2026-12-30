import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import type { Configuracao, ConteudoDieta, ConteudoTreino, Marca, Serie } from '../api/tipos';
import { normalizarDieta } from '../dominio/dieta';
import { agrupar } from '../dominio/agrupamento';
import { normalizarTreino } from '../dominio/editorTreino';
import { carga, exercicio, grupo, rir, rpe, serie, sessao, tecnica } from '../dominio/exemplosDeTreino.apoioTeste';
import { normalizarMobilidade } from '../dominio/mobilidade';
import { cabecalhoDoPdf, cssBase, cssDoDoc, esc, link, type Documento } from './html';
import { MARCADOR_DO_TEMA, temMarcador, textosSemContraste } from './contrasteDoCss.apoioTeste';
import { documentoDeExemploDeDieta, documentoDeExemploDeTreino } from './exemplos';
import { TEMAS_PDF } from './temas';
import { contraste, marcaParaTexto } from '../tema/tokens';
import type { LinhaCarga } from '../dominio/relatorio';
import { documentoCargas } from './pdfCargas';
import { documentoDieta, textoDosDias } from './pdfDieta';
import { ajustarQuantidade, alternarComprado, gravarAvulso, itensDoAluno, MARCACOES_VAZIAS } from '../dominio/listaDeComprasDoAluno';
import { documentoListaDeCompras } from './pdfListaDeCompras';
import { documentoMobilidade } from './pdfMobilidade';
import { blocoGlossario, blocoInstrucoes, documentoTreino, obsDoExercicio, seriesDoPdf } from './pdfTreino';

const linhasDeSeries = (e: Parameters<typeof seriesDoPdf>[0], config: Parameters<typeof seriesDoPdf>[1]) => seriesDoPdf(e, config).map((g) => g.linha);

jest.mock('../dominio/uid', () => ({ novoUid: () => 'uid' }));

const marca: Marca = {
  id: 'm',
  nome: 'Consultoria <Teste>',
  corPrimaria: '#C62828',
  fonteTitulo: 'METAL',
  temaPadrao: 'ESCURO',
  logoUrl: null,
};

/** Série com o tipo (código), as repetições, a carga e o esforço; o resto vem da fábrica de teste. */
const s = (uid: string, tipo: string, min: number | null, max: number | null, cargaDaSerie: Serie['carga'], esforco: Serie['esforco'] = null): Serie =>
  serie(uid, { tipo, repsMin: min, repsMax: max, carga: cargaDaSerie, esforco });

const treino: ConteudoTreino = normalizarTreino({
  objetivo: 'Secar <script>alert(1)</script>',
  sessoes: [
    sessao(
      'seg',
      [
        exercicio('remada', {
          nome: 'Remada baixa',
          videoUrl: 'https://youtu.be/abc"onmouseover="x',
          observacao: 'Tronco inclinado',
          series: [
            s('f1', 'FEEDER', 3, 3, carga('PERCENTUAL_WS', 50)),
            s('f2', 'FEEDER', 3, 3, carga('PERCENTUAL_WS', 70)),
            s('f3', 'FEEDER', 3, 3, carga('PERCENTUAL_WS', 85)),
            s('w', 'WORKING', 3, 6, carga('CARGA_TRABALHO'), rir(1)),
            s('b1', 'BACK_OFF', 6, 8, carga('PERCENTUAL_WS', 85)),
            s('b2', 'BACK_OFF', 6, 8, carga('PERCENTUAL_WS', 85)),
          ],
        }),
      ],
      [],
      { nome: 'Segunda - Costas', diaSemana: 1 },
    ),
    sessao('qui', [], [], { nome: 'Quinta - Off ativo', diaSemana: 4, tipo: 'DESCANSO_ATIVO', cardio: 'Cardio 50 min' }),
  ],
});

const base = { marca, logoDataUri: null, aluno: 'Aluno Demonstração', titulo: 'Plano 16', inicio: '2026-10-05', rodapePdf: null, emitidoEm: new Date('2026-10-11T19:30:00Z') };
const dadosDoTreino = (conteudo: ConteudoTreino) => ({ ...base, inicio: null, fim: null, versao: 1, conteudo, instrucoesTreino: null });
const treinoCom = (...exercicios: ReturnType<typeof exercicio>[]) => normalizarTreino({ sessoes: [sessao('s', exercicios, [], { nome: 'Terça - Peito', diaSemana: 2 })] });

test('PDF usa a metodologia copiada para o treino, mesmo quando a configuração global muda', () => {
  const conteudo = { ...treino, metodologia: { id: 'metodo', nome: 'Método fictício', configuracao: {
    ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => ({ ...t, nome: t.codigo === 'WORKING' ? 'Trabalho' : t.nome })),
    arredondamentoKg: 1, instrucoesTreino: 'Instrução da versão', rodapePdf: 'Rodapé da versão',
  } } };
  const doc = documentoTreino({ ...base, inicio: null, fim: null, versao: 1, conteudo, instrucoesTreino: 'Global alterada' });
  expect(doc.corpo).toContain('85% da Trabalho');
  expect(doc.corpo).toContain('1x3 a 6 - Trabalho');
  expect(doc.corpo).toContain('Instrução da versão');
  expect(doc.corpo).not.toContain('Global alterada');
});

test('PDF de treino sem metodologia copiada (consultoria sem receita de metodologia) usa os nomes da configuração padrão', () => {
  expect(treino.metodologia).toBeUndefined();
  const corpo = documentoTreino(dadosDoTreino(treino)).corpo;
  expect(corpo).toContain('3x3 - FS 50% · 70% · 85% da WS');
  expect(corpo).toContain('1x3 a 6 - WS · 1 RIR');
});

test('PDF do treino por semanas: um bloco por semana, com a tabela dos dias e as sessões dela', () => {
  const porSemanas: ConteudoTreino = { ...treino, sessoes: [], semanas: [{ sessoes: [treino.sessoes[0]] }, { sessoes: [treino.sessoes[1]] }] };
  const corpo = documentoTreino(dadosDoTreino(porSemanas)).corpo;
  const s1 = corpo.indexOf('<h2>Semana 1</h2>');
  const s2 = corpo.indexOf('<h2>Semana 2</h2>');
  expect(s1).toBeGreaterThan(-1);
  expect(s2).toBeGreaterThan(s1);
  expect(corpo.indexOf('Remada baixa')).toBeGreaterThan(s1);
  expect(corpo.indexOf('Remada baixa')).toBeLessThan(s2);
  expect(corpo.lastIndexOf('Quinta - Off ativo')).toBeGreaterThan(s2);
  expect(corpo).not.toContain('<h2>Semana</h2>');
  expect(documentoTreino(dadosDoTreino(treino)).corpo).toContain('<h2>Semana</h2>');
});

describe('PDF do treino', () => {
  const html = documentoTreino({
    ...base,
    inicio: '2026-10-05',
    fim: '2026-10-20',
    versao: 2,
    conteudo: treino,
    instrucoesTreino: 'Linha 1\nLinha 2',
  }).corpo;

  it('escreve as séries em linguagem natural: faixa de percentual, esforço e tipo pelo nome', () => {
    expect(html).toContain('<div class="serie">3x3 - FS 50% · 70% · 85% da WS</div><div class="serie">1x3 a 6 - WS · 1 RIR</div><div class="serie">2x6 a 8 - Back off 85% da WS</div>');
  });

  it('nunca mostra o código do tipo', () => {
    for (const codigo of ['FEEDER', 'WORKING', 'BACK_OFF']) expect(html).not.toContain(codigo);
  });

  it('escapa todo texto do usuário, inclusive o link do vídeo', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Consultoria &lt;Teste&gt;');
    expect(html).not.toContain('"onmouseover="');
  });

  it('dia de descanso mostra o cardio; instruções no fim, uma linha por item', () => {
    expect(html).toContain('Cardio 50 min');
    expect(html).toContain('Linha 1');
    expect(html).toContain('Linha 2');
    expect(html.indexOf('Instruções')).toBeGreaterThan(html.indexOf('Remada baixa'));
  });

  it('rascunho sai marcado', () => {
    const rascunho = documentoTreino({ ...dadosDoTreino(treino), versao: null }).corpo;
    expect(rascunho).toContain('RASCUNHO');
  });

  it('glossário traz só os tipos usados e o RIR (sem RPE), e vem antes das instruções', () => {
    expect(html).toContain('Como ler este treino');
    expect(html).toContain('<td class="termo">FS</td>');
    expect(html).toContain('<td class="termo">WS</td>');
    expect(html).toContain('<td class="termo">RIR</td>');
    expect(html).toContain('RIR 0 = até a falha');
    expect(html).not.toContain('<td class="termo">RPE</td>');
    expect(html).not.toContain('<td class="termo">Aquecimento</td>');
    expect(html).not.toContain('<td class="termo">Top set</td>');
    expect(html.indexOf('Como ler este treino')).toBeLessThan(html.indexOf('Instruções'));
  });
});

describe('PDF do treino: técnica separada do tipo, descanso e alvos', () => {
  const comDropSet = exercicio('supino', {
    nome: 'Supino reto',
    cadencia: '3-1-1-0',
    isometriaSegundos: 10,
    series: [
      serie('a', { repsMin: 6, repsMax: 8, descansoSegundos: 90, alvoExtra: 'Subir a carga se passar de 8', tecnica: tecnica('DROP_SET', { quedas: 2, reducaoPercentual: 20 }) }),
      serie('b', { repsMin: null, repsMax: null, amrap: true, descansoSegundos: 90 }),
    ],
  });
  const html = documentoTreino(dadosDoTreino(treinoCom(comDropSet))).corpo;

  it('o tipo continua WS, a técnica aparece separada e o descanso fica numa linha própria', () => {
    // A observação da série sai da linha e ganha a dela, com o mesmo nome do editor (reunião de 30/10).
    expect(html).toContain('1x6 a 8 - WS + Drop-set 2× −20%<div class="etapas">Descanso depois da série: 1 min 30 s</div><div class="etapas">Observação desta série: Subir a carga se passar de 8</div>');
    expect(html).not.toContain('Alvo extra');
    // A explicação por extenso não se repete na coluna Obs: está no glossário.
    expect(html).not.toContain('Drop-set: ao terminar');
  });

  it('AMRAP explícito aparece como AMRAP', () => {
    expect(html).toContain('1xAMRAP - WS');
  });

  it('cadência e isometria ficam junto do exercício', () => {
    expect(html).toContain('Cadência 3-1-1-0');
    expect(html).toContain('Isometria 10 s');
  });

  it('o glossário explica a técnica usada e não as outras', () => {
    expect(html).toContain('<td class="termo">Drop-set</td>');
    expect(html).not.toContain('<td class="termo">Rest pause</td>');
  });
});

describe('PDF do treino: esforço (RIR e RPE)', () => {
  it('RIR 0 vira "até a falha" no resumo e no glossário', () => {
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'WORKING', 3, 6, carga('CARGA_TRABALHO'), rir(0))] })))).corpo;
    expect(html).toContain('1x3 a 6 - WS · até a falha');
    expect(html).toContain('<td class="termo">RIR</td>');
    expect(html).toContain('RIR 0 = até a falha');
  });

  it('RPE aparece como RPE e só ele entra no glossário', () => {
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'WORKING', 8, 10, carga('CARGA_TRABALHO'), rpe(8.5))] })))).corpo;
    expect(html).toContain('1x8 a 10 - WS · RPE 8,5');
    expect(html).toContain('<td class="termo">RPE</td>');
    expect(html).not.toContain('<td class="termo">RIR</td>');
    expect(html).not.toContain('RIR 0');
  });

  it('sem RIR nem RPE, o glossário não fala deles', () => {
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'FEEDER', 3, 3, carga('PERCENTUAL_WS', 85))] })))).corpo;
    expect(html).not.toContain('<td class="termo">RIR</td>');
    expect(html).not.toContain('<td class="termo">RPE</td>');
    expect(html).not.toContain('RIR 0');
  });
});

describe('PDF do treino: RIR até 10, RIR por série e carga fixa', () => {
  it('RIR 10 sai como 10 RIR', () => {
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'WORKING', 3, 6, carga('CARGA_TRABALHO'), rir(10))] })))).corpo;
    expect(html).toContain('1x3 a 6 - WS · 10 RIR');
  });

  it('séries iguais com RIR diferentes saem numa linha só, com o RIR de cada uma', () => {
    const series = [3, 2, 2, 1].map((v, i) => s(`w${i}`, 'WORKING', 6, 8, carga('CARGA_TRABALHO'), rir(v)));
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series })))).corpo;
    expect(html).toContain('4x6 a 8 - WS · RIR 3, 2, 2, 1');
  });

  it('a carga fixa sai em kg', () => {
    const fixa = { ...carga('CARGA_FIXA'), valorKg: 12 };
    const html = documentoTreino(dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'WARM_UP', 10, 10, fixa)] })))).corpo;
    expect(html).toContain('1x10 - Aquecimento · 12 kg');
  });

  it('a carga fixa sai na unidade de quem baixa (o aluno em libras); sem unidade, em kg', () => {
    const fixa = { ...carga('CARGA_FIXA'), valorKg: 12 };
    const dados = dadosDoTreino(treinoCom(exercicio('e', { series: [s('x', 'WARM_UP', 10, 10, fixa)] })));
    expect(documentoTreino({ ...dados, unidade: 'lb' }).corpo).toContain('1x10 - Aquecimento · 26,5 lb');
    expect(documentoTreino({ ...dados, unidade: 'kg' }).corpo).toContain('· 12 kg');
  });
});

describe('PDF do treino: WS e back off', () => {
  const ws = s('ws', 'WORKING', 3, 6, carga('CARGA_TRABALHO'));
  const back = [s('b1', 'BACK_OFF', 6, 8, carga('PERCENTUAL_WS', 85)), s('b2', 'BACK_OFF', 6, 8, carga('PERCENTUAL_WS', 85))];

  it('escreve o back off em "% da WS", com o nome do tipo de trabalho', () => {
    const linhas = linhasDeSeries({ series: [ws, ...back] }, CONFIGURACAO_PADRAO);
    expect(linhas).toEqual(['1x3 a 6 - WS', '2x6 a 8 - Back off 85% da WS']);
  });
});

describe('PDF do treino: grupos de exercícios', () => {
  const dois = (tecnicaDoGrupo: 'SUPERSET' | 'PRE_EXAUSTAO', extra: Parameters<typeof grupo>[2]) =>
    normalizarTreino({
      sessoes: [
        sessao(
          's',
          [
            exercicio('a', { nome: 'Supino reto', grupoUid: 'g', series: [serie('a1', { descansoSegundos: 60 }), serie('a2', { descansoSegundos: 60 })] }),
            exercicio('b', { nome: 'Remada <curvada>', grupoUid: 'g', series: [serie('b1', { descansoSegundos: 60 })] }),
            exercicio('c', { nome: 'Rosca direta', series: [serie('c1', { descansoSegundos: 45 })] }),
          ],
          [grupo('g', tecnicaDoGrupo, extra)],
          { nome: 'Terça - Peito', diaSemana: 2 },
        ),
      ],
    });

  it('superset: linha do grupo com ordem e descanso após o par; os membros não repetem o descanso por série', () => {
    const html = documentoTreino(dadosDoTreino(dois('SUPERSET', { descansoAposSegundos: 90 }))).corpo;
    expect(html).toContain('<strong>Superset</strong> · 2 exercícios, nesta ordem: Supino reto → Remada &lt;curvada&gt; · descanso de 1 min 30 s depois de cada volta do grupo');
    expect(html.indexOf('Superset')).toBeLessThan(html.indexOf('Supino reto'));
    const grupoHtml = html.slice(html.indexOf('Supino reto'), html.indexOf('Rosca direta'));
    expect(grupoHtml).not.toContain('Descanso depois da série');
    // O exercício solto depois do grupo mantém o descanso da própria série.
    expect(html.slice(html.indexOf('Rosca direta'))).toContain('Descanso depois da série: 45 s');
    expect(html.match(/nesta ordem/g)).toHaveLength(1);
  });

  it('superset: o glossário explica a combinação usada', () => {
    const html = documentoTreino(dadosDoTreino(dois('SUPERSET', { descansoAposSegundos: 90 }))).corpo;
    expect(html).toContain('<td class="termo">Superset</td>');
    expect(html).not.toContain('<td class="termo">Circuito</td>');
  });

  it('pré-exaustão: cada série mantém o seu descanso', () => {
    const html = documentoTreino(dadosDoTreino(dois('PRE_EXAUSTAO', {}))).corpo;
    expect(html).toContain('<strong>Pré-exaustão</strong> · 2 exercícios, nesta ordem: Supino reto → Remada &lt;curvada&gt; · cada série mantém o seu descanso');
    expect(html.slice(html.indexOf('Supino reto'), html.indexOf('Rosca direta'))).toContain('Descanso depois da série: 1 min');
  });

  it('circuito mostra as voltas', () => {
    const conteudo = normalizarTreino({
      sessoes: [
        sessao(
          's',
          ['a', 'b', 'c'].map((u) => exercicio(u, { nome: `Exercício ${u}`, grupoUid: 'g', series: [serie(`${u}1`)] })),
          [grupo('g', 'CIRCUITO', { descansoAposSegundos: 120, voltas: 3 })],
          { nome: 'Sexta - Corpo todo', diaSemana: 5 },
        ),
      ],
    });
    const html = documentoTreino(dadosDoTreino(conteudo)).corpo;
    expect(html).toContain('<strong>Circuito</strong> · 3 exercícios, nesta ordem: Exercício a → Exercício b → Exercício c · 3 voltas · descanso de 2 min depois de cada volta do grupo');
  });
});

describe('PDF do treino: cardio', () => {
  const cardio = exercicio('c', {
    nome: 'Esteira <leve>',
    modalidade: 'CARDIO',
    unidade: 'nenhuma',
    series: [
      serie('c1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 30, distanciaKm: 5, ritmo: '6:00', zona: 2, intervalos: null } }),
      serie('c2', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { intervalos: { trabalhoSeg: 30, descansoSeg: 60, voltas: 8 } } }),
    ],
  });
  const html = documentoTreino(dadosDoTreino(treinoCom(cardio))).corpo;

  it('mostra a prescrição de cardio, sem kg, repetições nem esforço', () => {
    expect(html).toContain('1x 30 min · 5 km · ritmo 6:00 · zona 2');
    expect(html).toContain('1x 8× 30 s / 60 s de descanso');
    expect(html).not.toContain(' kg');
    expect(html).not.toContain('reps');
    expect(html).toContain('Esteira &lt;leve&gt;');
  });

  it('cardio sozinho não gera glossário', () => {
    expect(html).not.toContain('Como ler este treino');
  });
});

describe('PDF da dieta', () => {
  const dieta: ConteudoDieta = normalizarDieta({
    objetivo: 'Construção muscular',
    profissional: 'Saraiva Team',
    refeicoes: [
      {
        nome: 'Café da manhã',
        opcoes: [
          { rotulo: 'A', itens: [{ nome: 'Pão', quantidade: 50, unidade: 'g', kcal: 133, proteina: 4.2, carboidrato: 24.8, gordura: 1.6 }] },
          { rotulo: 'B', itens: [{ nome: 'Aveia', quantidade: 40, unidade: 'g', kcal: 999, proteina: 1, carboidrato: 1, gordura: 1 }] },
        ],
      },
    ],
    suplementacao: [{ uid: 's1', nome: '', dose: '', horario: '', observacao: '', link: null }],
  });
  const html = documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: [] }).corpo;

  it('"Data Início" é o começo do período da pasta, nunca a data gravada na dieta; sem período a linha não sai (22/12)', () => {
    const doPeriodo = documentoDieta({ ...base, versao: 1, conteudo: { ...dieta, dataInicio: '2026-09-15' }, pesos: [] }).corpo;
    expect(doPeriodo).toContain('Data Início');
    expect(doPeriodo).toContain('05/10/2026');
    expect(doPeriodo).not.toContain('15/09/2026');
    expect(documentoDieta({ ...base, inicio: null, versao: 1, conteudo: { ...dieta, dataInicio: '2026-09-15' }, pesos: [] }).corpo).not.toContain('Data Início');
  });

  it('total do dia só com a opção A', () => {
    expect(html).toContain('133 kcal');
    expect(html).toContain('Total do dia considerando a opção A de cada refeição.');
    expect(html).toContain('▸ OPÇÃO B');
  });

  it('total do dia com a primeira opção personalizada: o rótulo (escapado) se igual, "primeira opção" se a mistura', () => {
    const ref = (nome: string, rotulo: string) => ({ nome, opcoes: [{ rotulo, itens: [{ nome: 'Arroz', quantidade: 100, unidade: 'g' as const, kcal: 130, proteina: 2, carboidrato: 28, gordura: 0 }] }] });
    const corpoDe = (refeicoes: ReturnType<typeof ref>[]) => documentoDieta({ ...base, versao: 1, conteudo: normalizarDieta({ refeicoes }), pesos: [] }).corpo;
    const iguais = corpoDe([ref('Almoço', 'Opção <Principal>'), ref('Jantar', ' Opção <Principal> ')]);
    expect(iguais).toContain('Total do dia · Opção &lt;Principal&gt; de cada refeição.');
    expect(iguais).not.toContain('considerando a opção');
    const mistura = corpoDe([ref('Almoço', 'Opção Principal'), ref('Jantar', 'A')]);
    expect(mistura).toContain('Total do dia · primeira opção de cada refeição.');
    expect(corpoDe([ref('Almoço', 'Opção Principal'), ref('Jantar', 'Outra')])).toContain('Total do dia · primeira opção de cada refeição.');
  });

  it('rótulo personalizado vira a faixa em caixa alta, sem "OPÇÃO" duplicado', () => {
    const personalizada = normalizarDieta({
      refeicoes: [{ nome: 'Almoço', opcoes: [
        { rotulo: 'A', itens: [{ nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 130, proteina: 2, carboidrato: 28, gordura: 0 }] },
        { rotulo: 'Opção Principal', itens: [] },
      ] }],
    });
    const corpo = documentoDieta({ ...base, versao: 1, conteudo: personalizada, pesos: [] }).corpo;
    expect(corpo).toContain('▸ OPÇÃO A<');
    expect(corpo).toContain('▸ OPÇÃO PRINCIPAL<');
    expect(corpo).not.toContain('OPÇÃO OPÇÃO');
  });

  it('refeição com várias opções diz para escolher uma, sem somar nem comparar', () => {
    expect(html).toContain('<div class="escolha">Escolha uma das opções: A ou B.</div>');
    expect(html.toLowerCase()).not.toContain('equivalente');
  });

  it('modo de preparo sai no fim da refeição, com as quebras de linha e escapado; sem ele, nada aparece', () => {
    expect(html).not.toContain('Modo de preparo');
    const comPreparo = normalizarDieta({
      refeicoes: [{ nome: 'Almoço', modoDePreparo: 'Cozinhe <b>bem</b>.\nSirva.', opcoes: [{ rotulo: 'A', itens: [] }] }],
    });
    const corpo = documentoDieta({ ...base, versao: 1, conteudo: comPreparo, pesos: [] }).corpo;
    expect(corpo).toContain('<div class="preparo"><strong>Modo de preparo</strong>Cozinhe &lt;b&gt;bem&lt;/b&gt;.<br>Sirva.</div>');
    expect(corpo).not.toContain('<div class="escolha">');
  });

  it('o nome do aluno e a emissão ficam só no cabeçalho, não repetidos na identificação', () => {
    expect(html.match(/Aluno Demonstração/g)).toHaveLength(1);
    expect(html).not.toContain('<td>Nome</td>');
  });

  describe('acompanhamento de peso: cor pela meta, seta e sinal sempre', () => {
    const pesos = (meta?: 'REDUZIR' | 'AUMENTAR' | 'SEM_META') => [
      { id: 'p1', data: '2026-10-01', pesoKg: 80, variacao: null, observacao: null, metaDoPeso: meta },
      { id: 'p2', data: '2026-10-08', pesoKg: 79.3, variacao: -0.7, observacao: null, metaDoPeso: meta },
      { id: 'p3', data: '2026-10-15', pesoKg: 80.5, variacao: 1.2, observacao: null, metaDoPeso: meta },
    ];
    const corpo = (meta?: 'REDUZIR' | 'AUMENTAR' | 'SEM_META') => documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: pesos(meta) }).corpo;
    const celula = (html: string, texto: string) => html.match(new RegExp(`<td[^>]*>${texto.replace('+', '\\+')}</td>`))?.[0];

    it('REDUZIR: queda verde e aumento vermelho', () => {
      const html = corpo('REDUZIR');
      expect(celula(html, '▼ −0,7 kg')).toBe(`<td style="color:#125C32">▼ −0,7 kg</td>`);
      expect(celula(html, '▲ +1,2 kg')).toBe(`<td style="color:#B71C1C">▲ +1,2 kg</td>`);
      expect(html).toContain('<td>—</td>');
    });

    it('AUMENTAR: o contrário', () => {
      const html = corpo('AUMENTAR');
      expect(celula(html, '▼ −0,7 kg')).toBe(`<td style="color:#B71C1C">▼ −0,7 kg</td>`);
      expect(celula(html, '▲ +1,2 kg')).toBe(`<td style="color:#125C32">▲ +1,2 kg</td>`);
    });

    it('SEM_META ou sem meta: seta e sinal, sem cor; nunca a cor da marca', () => {
      for (const html of [corpo('SEM_META'), corpo()]) {
        expect(celula(html, '▼ −0,7 kg')).toBe('<td>▼ −0,7 kg</td>');
        expect(celula(html, '▲ +1,2 kg')).toBe('<td>▲ +1,2 kg</td>');
      }
      expect(corpo('REDUZIR')).not.toMatch(new RegExp(`<td style="color:${marca.corPrimaria}">[▲▼]`, 'i'));
    });

    it('as mesmas casas da tela: "+1,0 kg" e "−2,0 kg", nunca "+1 kg"; igual sai "0,0 kg"', () => {
      const inteiros = [
        { id: 'p1', data: '2026-10-01', pesoKg: 80, variacao: null, observacao: null },
        { id: 'p2', data: '2026-10-08', pesoKg: 81, variacao: 1, observacao: null },
        { id: 'p3', data: '2026-10-15', pesoKg: 79, variacao: -2, observacao: null },
        { id: 'p4', data: '2026-10-22', pesoKg: 79, variacao: 0, observacao: null },
      ];
      const html = documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: inteiros }).corpo;
      expect(celula(html, '▲ +1,0 kg')).toBe('<td>▲ +1,0 kg</td>');
      expect(celula(html, '▼ −2,0 kg')).toBe('<td>▼ −2,0 kg</td>');
      expect(celula(html, '0,0 kg')).toBe('<td>0,0 kg</td>');
      expect(html).not.toMatch(/[+−]\d+ kg/);
    });
  });

  it('suplementação vazia e peso sem registro não aparecem', () => {
    expect(html).not.toContain('Suplementação');
    expect(html).not.toContain('Acompanhamento de peso');
  });

  it('fibra (V089, 18/11): "—" sem valor, nunca zero, e "(parcial)" no total quando algum item não a tem', () => {
    expect(html).toContain('G: 1,6 g · Fibra: —');
    expect(html).toContain('<tr><td>Fibra</td><td>—</td></tr>');
    expect(html).not.toContain('Fibra parcial');
    const comFibra = normalizarDieta({
      refeicoes: [{ nome: 'Almoço', opcoes: [{ rotulo: 'A', itens: [
        { nome: 'Arroz <i>', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2, fibra: 1.6 },
        { nome: 'Frango', quantidade: 100, unidade: 'g', kcal: 160, proteina: 32, carboidrato: 0, gordura: 2.5 },
      ] }] }],
    });
    const corpo = documentoDieta({ ...base, versao: 1, conteudo: comFibra, pesos: [] }).corpo;
    expect(corpo).toContain('Arroz &lt;i&gt;');
    expect(corpo).toContain('G: 0,2 g · Fibra: 1,6 g</span>');
    expect(corpo).toContain('Total: 288 kcal · P: 34,5 g · C: 28,1 g · G: 2,7 g · Fibra: 1,6 g (parcial)');
    expect(corpo).toContain('<tr><td>Fibra</td><td>1,6 g (parcial)</td></tr>');
    expect(corpo).toContain('Fibra parcial: há itens sem fibra informada.');
    expect(corpo).toMatch(/<td>Calorias Totais<\/td><td[^>]*>288 kcal<\/td>/); // a fibra não entra na kcal
  });

  it('kcal e macros parciais (hotfix 01/12): somam só os itens com valor, "(parcial)" e a nota; sem nenhum, "—"', () => {
    const parcial = normalizarDieta({
      refeicoes: [
        { nome: 'Almoço', opcoes: [{ rotulo: 'A', itens: [
          { nome: 'Arroz', quantidade: 100, unidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2 },
          { nome: 'Legumes (fictício)', quantidade: 100, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null },
        ] }] },
        { nome: 'Lanche', opcoes: [{ rotulo: 'A', itens: [
          { nome: 'Frutas (fictício)', quantidade: 1, unidade: 'un', kcal: null, proteina: null, carboidrato: null, gordura: null },
        ] }] },
      ],
    });
    const corpo = documentoDieta({ ...base, versao: 1, conteudo: parcial, pesos: [] }).corpo;
    expect(corpo).toContain('Total: 128 kcal (parcial) · P: 2,5 g (parcial) · C: 28,1 g (parcial) · G: 0,2 g (parcial) · Fibra: —');
    expect(corpo).toContain('Total: — · P: — · C: — · G: — · Fibra: —');
    expect(corpo).toMatch(/<td>Calorias Totais<\/td><td[^>]*>128 kcal \(parcial\)<\/td>/);
    expect(corpo).toMatch(/<td>Proteína<\/td><td[^>]*>2,5 g \(parcial\)<\/td>/);
    expect(corpo).toContain('Valores parciais: há itens sem valor informado.');
    // Item sozinho nunca é parcial: o sem valor fica "—".
    expect(corpo).toContain('| — · P: — · C: — · G: — · Fibra: —</span>');
    expect(html).not.toContain('Valores parciais');
  });

  describe('o que o aluno vê dos valores (D1 de 14/12)', () => {
    const comModo = (exibicaoValores: ConteudoDieta['exibicaoValores'], conteudo: ConteudoDieta = dieta) =>
      documentoDieta({ ...base, versao: 1, conteudo: { ...conteudo, exibicaoValores }, pesos: [] }).corpo;
    const comItens = (itens: ConteudoDieta['refeicoes'][number]['opcoes'][number]['itens']): ConteudoDieta =>
      ({ ...dieta, refeicoes: [{ ...dieta.refeicoes[0], opcoes: [{ ...dieta.refeicoes[0].opcoes[0], itens }] }] });
    const [pao] = dieta.refeicoes[0].opcoes[0].itens;
    // Montados à mão: o `normalizarDieta` recalcula a kcal dos macros.
    const soKcalFaltando = comItens([pao, { ...pao, uid: 'p2', kcal: null }]);
    const gorduraFaltando = comItens([pao, { ...pao, uid: 'p3', gordura: null }]);

    it('COMPLETO e ausente: o PDF de sempre', () => {
      expect(comModo('COMPLETO')).toBe(html);
      expect(comModo(undefined)).toBe(html);
    });

    it('SEM_KCAL: nenhuma kcal nas linhas, nos totais nem na tabela; macros e fibra ficam', () => {
      const corpo = comModo('SEM_KCAL');
      expect(corpo).not.toMatch(/kcal|Calorias/i);
      expect(corpo).toContain('| P: 4,2 g · C: 24,8 g · G: 1,6 g · Fibra: —</span>');
      expect(corpo).toContain('Total: P: 4,2 g · C: 24,8 g · G: 1,6 g · Fibra: —');
      expect(corpo).toMatch(/<td>Proteína<\/td><td[^>]*>4,2 g<\/td>/);
      expect(corpo).toContain('<tr><td>Fibra</td><td>—</td></tr>');
      expect(corpo).toContain('Distribuição diária de macronutrientes');
    });

    it('SEM_KCAL: a kcal faltando não vira nota de parcial; macros parciais, sim', () => {
      expect(comModo('COMPLETO', soKcalFaltando)).toContain('Valores parciais');
      expect(comModo('SEM_KCAL', soKcalFaltando)).not.toContain('Valores parciais');
      expect(comModo('SEM_KCAL', gorduraFaltando)).toContain('Valores parciais');
    });

    it('SO_QUANTIDADES: só alimentos e quantidades, sem macros, fibra nem totais', () => {
      const corpo = comModo('SO_QUANTIDADES');
      expect(corpo).not.toMatch(/kcal|Calorias|Proteína|Fibra|P: |Total|Distribuição diária/);
      expect(corpo).toContain('• Pão <strong');
      expect(corpo).toContain('50 g</strong></div>');
      expect(corpo).toContain('<div class="escolha">Escolha uma das opções: A ou B.</div>');
    });

    it('SO_QUANTIDADES com variações: a seção da variação sem a tabela do total', () => {
      const comVariacao = normalizarDieta({ variacoes: [{ uid: 'v1', rotulo: 'Treino', dias: [1, 3], refeicoes: dieta.refeicoes }] });
      const corpo = comModo('SO_QUANTIDADES', comVariacao);
      expect(corpo).toContain('Variação · Treino');
      expect(corpo).toContain('Dias: seg, qua');
      expect(corpo).not.toMatch(/kcal|Total do dia|table class="macros"/);
    });
  });

  it('não mostra profissional nem "Elaborado por" na capa', () => {
    expect(html).not.toContain('Profissional');
    expect(html).not.toContain('Elaborado por');
  });

  it('sem lista, o HTML é o da dieta simples', () => {
    const simples = documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: [] }).corpo;
    expect(simples).toBe(html);
    expect(simples).not.toContain('Lista de compras');
  });

  it('detalhado acrescenta a lista no fim, com colunas ou sem elas', () => {
    const linha = {
      chave: 'a', nome: 'Arroz <script>', unidade: 'g' as const, quantidade: 420, cru: true, bruto: false, semFator: false,
      naDieta: 1050, quantidadeCru: 420, fatorCorrecao: null, fatorCoccao: 2.5, grupo: null,
    };
    const semFator = {
      chave: 'b', nome: 'Frango', unidade: 'g' as const, quantidade: 700, cru: false, bruto: false, semFator: true,
      naDieta: 700, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: null,
    };
    const com = documentoDieta({
      ...base, versao: 1, conteudo: dieta, pesos: [],
      lista: { periodo: 'mes', opcoes: ['Almoço: opção B'], linhas: [linha, semFator], mostrarFatores: true },
    }).corpo;
    expect(com.startsWith(html.split('<div class="fim">')[0])).toBe(true);
    expect(com).toContain('Lista de compras · 30 dias');
    expect(com).toContain('>FCc<');
    expect(com).toContain('>FC<');
    expect(com).toContain('Na dieta');
    expect(com).toContain('Arroz &lt;script&gt;');
    expect(com).not.toContain('<script>');
    expect(com).toContain('cálculo estimado');
    expect(com).toContain('—');
    expect(com.indexOf('Lista de compras')).toBeGreaterThan(com.indexOf('Sugestão de plano alimentar'));
    expect(com.indexOf('class="fim"')).toBeGreaterThan(com.indexOf('Lista de compras'));

    const semColunas = documentoDieta({
      ...base, versao: 1, conteudo: dieta, pesos: [],
      lista: { periodo: 'semana', opcoes: [], linhas: [semFator], mostrarFatores: false },
    }).corpo;
    expect(semColunas).toContain('Lista de compras · 7 dias');
    expect(semColunas).not.toContain('>FCc<');
    expect(semColunas).not.toContain('>FC<');
  });

  it('prévia do detalhado diz prévia', () => {
    const previa = documentoDieta({
      ...base, versao: null, conteudo: dieta, pesos: [],
      lista: { periodo: 'semana', opcoes: [], linhas: [], mostrarFatores: true },
    }).corpo;
    expect(previa).toContain('Prévia com os fatores atuais da biblioteca');
    expect(previa).toContain('Lista de compras · 7 dias');
  });

  describe('variações por dia da semana', () => {
    const opcaoA = (nome: string, quantidade: number, kcalDoItem: number) => ({
      rotulo: 'A', itens: [{ nome, quantidade, unidade: 'g' as const, kcal: kcalDoItem, proteina: 1, carboidrato: 1, gordura: 1 }],
    });
    const ref = (nome: string, o: ReturnType<typeof opcaoA>) => normalizarDieta({ refeicoes: [{ nome, opcoes: [o] }] }).refeicoes;
    const comVariacoes: ConteudoDieta = {
      ...dieta,
      refeicoes: [],
      variacoes: [
        { uid: 'v1', rotulo: 'Dia de <b>carbo</b> alto', dias: [5, 1, 3], refeicoes: ref('Almoço', opcaoA('Arroz', 200, 260)) },
        { uid: 'v2', rotulo: 'Dia de carbo baixo', dias: [2, 4, 6, 7], refeicoes: ref('Jantar', opcaoA('Frango', 150, 240)) },
      ],
    };
    const corpo = documentoDieta({ ...base, versao: 1, conteudo: comVariacoes, pesos: [] }).corpo;

    it('textoDosDias: em ordem, 7 = domingo, sem repetir, ignora dia inválido e vazio vira "—"', () => {
      expect(textoDosDias([5, 1, 3])).toBe('seg, qua, sex');
      expect(textoDosDias([7, 6, 6])).toBe('sáb, dom');
      expect(textoDosDias([0, 8, 2.5])).toBe('—');
      expect(textoDosDias([])).toBe('—');
    });

    it('uma seção por variação, com rótulo escapado, dias em texto, total da variação e as refeições dela', () => {
      expect(corpo).toContain('Variação · Dia de &lt;b&gt;carbo&lt;/b&gt; alto');
      expect(corpo).not.toContain('<b>carbo</b>');
      expect(corpo).toContain('Variação · Dia de carbo baixo');
      expect(corpo).toContain('Dias: seg, qua, sex');
      expect(corpo).toContain('Dias: ter, qui, sáb, dom');
      expect(corpo).toContain('260 kcal');
      expect(corpo).toContain('240 kcal');
      expect(corpo).toContain('Total do dia desta variação considerando a opção A de cada refeição.');
      expect(corpo).toContain('ALMOÇO');
      expect(corpo).toContain('JANTAR');
      // a tabela única do dia só existe sem variação
      expect(corpo).not.toContain('Distribuição diária de macronutrientes');
      expect(corpo.indexOf('Dia de carbo baixo')).toBeGreaterThan(corpo.indexOf('Dia de &lt;b&gt;carbo'));
    });

    it('a nota do total de cada variação usa o rótulo da primeira opção dela', () => {
      const personalizada: ConteudoDieta = {
        ...comVariacoes,
        variacoes: [
          { ...comVariacoes.variacoes[0], refeicoes: normalizarDieta({ refeicoes: [{ nome: 'Almoço', opcoes: [{ rotulo: 'Principal', itens: [] }] }] }).refeicoes },
          comVariacoes.variacoes[1],
        ],
      };
      const c = documentoDieta({ ...base, versao: 1, conteudo: personalizada, pesos: [] }).corpo;
      expect(c).toContain('Total do dia desta variação · Principal de cada refeição.');
      expect(c).toContain('Total do dia desta variação considerando a opção A de cada refeição.');
    });

    it('orientações e suplementação continuam globais, uma vez só', () => {
      const com = documentoDieta({
        ...base, versao: 1, pesos: [],
        conteudo: { ...comVariacoes, orientacoes: [{ titulo: 'Água', texto: 'Beba água' }] },
      }).corpo;
      expect(com.match(/Orientações e recomendações/g)).toHaveLength(1);
      expect(com.match(/Beba água/g)).toHaveLength(1);
    });

    it('orientações e observações saem com o formato do treinador (negrito, sublinhado, linhas), escapadas', () => {
      const c = documentoDieta({
        ...base, versao: 1, pesos: [],
        conteudo: { ...comVariacoes, orientacoes: [{ titulo: 'Água', texto: 'Beba **2 L**\n__sem <b>gás</b>__' }], observacoes: 'Troca só com o **treinador** & 2 ** 3' },
      }).corpo;
      expect(c).toContain('<div class="orient"><strong>Água:</strong> Beba <strong>2 L</strong><br><u>sem &lt;b&gt;gás&lt;/b&gt;</u></div>');
      expect(c).toContain('<div class="suave">Troca só com o <strong>treinador</strong> &amp; 2 ** 3</div>');
    });

    it('com lista, avisa que cada variação entra pelos dias dela; sem variação, o aviso não aparece', () => {
      const lista = { periodo: 'semana' as const, opcoes: [], linhas: [], mostrarFatores: false };
      const com = documentoDieta({ ...base, versao: 1, conteudo: comVariacoes, pesos: [], lista }).corpo;
      expect(com).toContain('Cada variação entra pelo número de dias dela na semana.');
      expect(documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: [], lista }).corpo).not.toContain('Cada variação entra');
    });

    it('uma variação só: o PDF leva só a escolhida (rótulo, dias, refeições e total dela); "todas" ou uid que sumiu leva todas', () => {
      const so = documentoDieta({ ...base, versao: 1, conteudo: comVariacoes, pesos: [], variacaoUid: 'v2' }).corpo;
      expect(so).toContain('Variação · Dia de carbo baixo');
      expect(so).toContain('Dias: ter, qui, sáb, dom');
      expect(so).toContain('JANTAR');
      expect(so).toContain('240 kcal');
      expect(so).not.toContain('carbo&lt;/b&gt; alto');
      expect(so).not.toContain('Dias: seg, qua, sex');
      expect(so).not.toContain('ALMOÇO');
      expect(so).not.toContain('260 kcal');
      // Orientações e o resto global continuam, uma vez só.
      expect(documentoDieta({
        ...base, versao: 1, pesos: [], variacaoUid: 'v1',
        conteudo: { ...comVariacoes, orientacoes: [{ titulo: 'Água', texto: 'Beba água' }] },
      }).corpo.match(/Beba água/g)).toHaveLength(1);
      expect(documentoDieta({ ...base, versao: 1, conteudo: comVariacoes, pesos: [], variacaoUid: null }).corpo).toBe(corpo);
      expect(documentoDieta({ ...base, versao: 1, conteudo: comVariacoes, pesos: [], variacaoUid: 'sumiu' }).corpo).toBe(corpo);
    });

    it('dieta sem variação ignora o uid: o PDF é o de sempre', () => {
      expect(documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: [], variacaoUid: 'v1' }).corpo)
        .toBe(documentoDieta({ ...base, versao: 1, conteudo: dieta, pesos: [] }).corpo);
    });

    it('sem variação o PDF é o de sempre: tabela do dia, sem seção de variação', () => {
      expect(html).toContain('Distribuição diária de macronutrientes');
      expect(html).not.toContain('Variação ·');
      expect(html).not.toContain('Dias:');
    });
  });

  describe('observação por alimento', () => {
    // `normalizarDieta` ainda não leva `ItemDieta.observacao`: o teste a põe depois, direto no item.
    const comObs = (c: ConteudoDieta, obs: Record<string, string | null>): ConteudoDieta => {
      const itens = (rs: ConteudoDieta['refeicoes']) => rs.map((r) => ({ ...r, opcoes: r.opcoes.map((o) => ({ ...o, itens: o.itens.map((i) => (i.nome in obs ? { ...i, observacao: obs[i.nome] } : i)) })) }));
      return { ...c, refeicoes: itens(c.refeicoes), variacoes: c.variacoes.map((v) => ({ ...v, refeicoes: itens(v.refeicoes) })) };
    };
    const gerar = (c: ConteudoDieta, extra: { variacaoUid?: string | null } = {}) => documentoDieta({ ...base, versao: 1, conteudo: c, pesos: [], ...extra }).corpo;

    it('aparece abaixo do alimento, escapada e com as quebras de linha; sem cálculo, os totais não mudam', () => {
      const sem = gerar(dieta);
      const corpo = gerar(comObs(dieta, { Pão: '<img src=x onerror=alert(1)>\nSem manteiga' }));
      expect(corpo).toContain('<div class="obs">&lt;img src=x onerror=alert(1)&gt;<br>Sem manteiga</div></div>');
      expect(corpo).not.toContain('<img');
      expect(corpo.indexOf('Pão')).toBeLessThan(corpo.indexOf('class="obs"'));
      expect(corpo.replace(/<div class="obs">.*?<\/div>/, '')).toBe(sem);
    });

    it('vazia, em branco ou nula não gera linha nem espaço', () => {
      const sem = gerar(dieta);
      for (const v of ['', '   \n ', null]) expect(gerar(comObs(dieta, { Pão: v }))).toBe(sem);
      expect(sem).not.toContain('class="obs"');
    });

    it('com variações, "todas" e uma só trazem a observação do alimento', () => {
      const v = (uid: string, rotulo: string, dias: number[], nome: string, obs: string) => ({
        uid, rotulo, dias, refeicoes: comObs(normalizarDieta({ refeicoes: [{ nome: 'Almoço', opcoes: [{ rotulo: 'A', itens: [{ nome, quantidade: 100, unidade: 'g', kcal: 130, proteina: 2, carboidrato: 28, gordura: 0 }] }] }] }), { [nome]: obs }).refeicoes,
      });
      const c: ConteudoDieta = { ...dieta, refeicoes: [], variacoes: [v('v1', 'Alta', [1, 3], 'Arroz', 'Obs do arroz'), v('v2', 'Baixa', [2, 4], 'Frango', 'Obs do frango')] };
      const todas = gerar(c);
      expect(todas).toContain('<div class="obs">Obs do arroz</div>');
      expect(todas).toContain('<div class="obs">Obs do frango</div>');
      const so = gerar(c, { variacaoUid: 'v2' });
      expect(so).toContain('<div class="obs">Obs do frango</div>');
      expect(so).not.toContain('Obs do arroz');
    });

    it('a observação da suplementação continua na tabela e não ganha a linha do alimento', () => {
      const corpo = gerar({ ...dieta, suplementacao: [{ uid: 's1', nome: 'Creatina', dose: '3 g', horario: 'Manhã', observacao: 'Todo dia', link: null }] });
      expect(corpo).toContain('<td>Todo dia</td>');
      expect(corpo).not.toContain('class="obs"');
    });

    it('a dose sai como na tela do aluno: a principal e o parêntese do fim numa linha suave, escapados', () => {
      const corpo = gerar({
        ...dieta,
        suplementacao: [{ uid: 's1', nome: 'D3', dose: '10.000 ui (2 caps de 5.000 ui)', horario: '', observacao: '', link: null }],
        ergogenicos: [{ uid: 'e1', nome: 'Item', principioAtivo: '', concentracao: '', dose: '1 <b>g</b> (2 caps)', horario: '', observacao: '', prescricao: '' }],
      });
      expect(corpo).toContain('<td>10.000 UI<br><span class="suave">2 cápsulas de 5.000 UI</span></td>');
      expect(corpo).toContain('<td>1 &lt;b&gt;g&lt;/b&gt;<br><span class="suave">2 cápsulas</span></td>');
    });
  });

  describe('link da suplementação', () => {
    const comSuplementos = (itens: { nome: string; link: string | null; cupom?: string | null }[]) =>
      documentoDieta({
        ...base,
        versao: 1,
        pesos: [],
        conteudo: { ...dieta, suplementacao: itens.map((s, i) => ({ uid: `s${i}`, dose: '', horario: '', observacao: '', ...s })) },
      }).corpo;

    it('nome vira link quando o https passa na regra', () => {
      const h = comSuplementos([{ nome: 'Item de teste A (Marca)', link: 'https://exemplo.com/produto?a=1&b=2' }]);
      expect(h).toContain('<a href="https://exemplo.com/produto?a=1&amp;b=2">Item de teste A (Marca)</a>');
    });

    it('link que tenta fechar o atributo sai escapado', () => {
      const h = comSuplementos([{ nome: 'Item de teste B', link: 'https://exemplo.com/"><script>alert(1)</script>' }]);
      expect(h).not.toContain('<script>');
      expect(h).not.toContain('com/"><');
      expect(h).toContain('<a href="https://exemplo.com/&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;">Item de teste B</a>');
    });

    it('cupom sai na linha do suplemento, escapado, sem link e sem conta', () => {
      const h = comSuplementos([{ nome: 'Item de teste E', link: null, cupom: 'PROMO <script>' }]);
      expect(h).toContain('Item de teste E · Cupom: PROMO &lt;script&gt;');
      expect(h).not.toContain('<script>');
      expect(h).not.toContain('href=');
    });

    it('nome com HTML sai escapado e link inseguro não vira link', () => {
      const h = comSuplementos([
        { nome: '<img src=x onerror=alert(1)>', link: 'https://exemplo.com/a' },
        { nome: 'Item de teste C', link: 'javascript:alert(1)' },
        { nome: 'Item de teste D', link: 'http://exemplo.com/a' },
      ]);
      expect(h).not.toContain('<img');
      expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;</a>');
      expect(h).toContain('<td>Item de teste C</td>');
      expect(h).toContain('<td>Item de teste D</td>');
      expect(h).not.toContain('javascript:');
      expect(h).not.toContain('href="http:');
    });
  });
});

describe('PDF da dieta: medicação e ergogênicos', () => {
  const base2 = normalizarDieta({ refeicoes: [] });
  const gerar = (ergogenicos: unknown) =>
    documentoDieta({ ...base, versao: 1, pesos: [], conteudo: { ...base2, ergogenicos: normalizarDieta({ ergogenicos }).ergogenicos } }).corpo;

  it('lista nula ou vazia não cria a seção', () => {
    expect(gerar(null)).not.toContain('Medicação e ergogênicos');
    expect(gerar([])).not.toContain('Medicação e ergogênicos');
  });

  it('seção entra com os campos e sem a coluna Prescrição quando nenhum item tem', () => {
    const h = gerar([{ uid: 'e1', nome: 'Item de teste A', principioAtivo: 'Princípio de Teste', concentracao: '200 mg/ml', dose: 'Dose de teste' }]);
    expect(h).toContain('Medicação e ergogênicos');
    expect(h).toContain('Item de teste A');
    expect(h).toContain('Princípio de Teste');
    // C54: concentração fica na biblioteca e no editor; o PDF mostra só a dose prescrita.
    expect(h).not.toContain('200 mg/ml');
    expect(h).not.toContain('<th>Concentração</th>');
    expect(h).toContain('<td>Dose de teste</td>');
    expect(h).toContain('<td>—</td>');
    expect(h).not.toContain('<th>Prescrição</th>');
  });

  it('coluna Prescrição aparece se algum item tem, e todo texto sai escapado', () => {
    const h = gerar([
      { uid: 'e1', nome: '<img src=x onerror=alert(1)>', prescricao: 'Prescrição <b>de teste</b>' },
      { uid: 'e2', nome: 'Item de teste B' },
    ]);
    expect(h).toContain('<th>Prescrição</th>');
    expect(h).not.toContain('<img');
    expect(h).not.toContain('<b>');
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).toContain('Prescrição &lt;b&gt;de teste&lt;/b&gt;');
  });
});

describe('PDF da mobilidade', () => {
  const conteudo = normalizarMobilidade({
    orientacoes: 'Faça <b>devagar</b>\nSem dor',
    secoes: [
      {
        uid: 's1',
        titulo: 'Aquecimento <i>geral</i>',
        itens: [
          { uid: 'i1', nome: 'Gato-camelo <script>x</script>', prescricao: '2x30s\nlado a lado', videoUrl: 'https://youtu.be/abc123' },
          { uid: 'i2', nome: 'Rotação', prescricao: null, videoUrl: 'https://youtu.be/abc"onmouseover="x' },
          { uid: 'i3', nome: 'Ponte', prescricao: '10 reps', videoUrl: 'javascript:alert(1)' },
        ],
      },
      { uid: 's2', titulo: null, itens: [] },
    ],
  });
  const dados = { ...base, versao: 3, conteudo, rodapePdf: null };
  const html = documentoMobilidade(dados).corpo;

  it('escapa todo texto do usuário e mantém as quebras de linha', () => {
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<i>');
    expect(html).toContain('Faça &lt;b&gt;devagar&lt;/b&gt;<br>Sem dor');
    expect(html).toContain('Aquecimento &lt;i&gt;geral&lt;/i&gt;');
    expect(html).toContain('Gato-camelo &lt;script&gt;x&lt;/script&gt;');
    expect(html).toContain('2x30s<br>lado a lado');
    expect(html).toContain('Consultoria &lt;Teste&gt;');
  });

  it('vídeo vira só o link; link inseguro ou prescrição ausente vira "—"', () => {
    expect(html).toContain('<a href="https://youtu.be/abc123">Vídeo</a>');
    expect(html).not.toContain('"onmouseover="');
    expect(html).toContain('abc&quot;onmouseover=&quot;x');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<td>—</td>');
  });

  it('observação do item: abaixo da prescrição, escapada, com quebras de linha; vazia ou nula não gera linha', () => {
    const doc = (observacao: string | null) => documentoMobilidade({ ...dados, conteudo: normalizarMobilidade({ secoes: [{ uid: 's', titulo: 'Seção', itens: [{ uid: 'i', nome: 'Gato-camelo', prescricao: '2x30s', videoUrl: null, observacao }] }] }) }).corpo;
    const com = doc('Sem dor <img src=x onerror=alert(1)>\nRespire');
    expect(com).toContain('2x30s<div class="pequeno">Sem dor &lt;img src=x onerror=alert(1)&gt;<br>Respire</div></td>');
    expect(com).not.toContain('<img');
    for (const vazia of ['', '  \n ', null]) expect(doc(vazia)).toBe(doc(null));
    const blocos = (h: string) => h.match(/<div class="pequeno">/g)?.length ?? 0;
    expect(blocos(com)).toBe(blocos(doc(null)) + 1);
  });

  it('seção sem itens não aparece e o título da versão publicada sai na capa', () => {
    expect(html.match(/<section/g)).toHaveLength(1);
    expect(html).toContain('Plano 16 (v3)');
    expect(html).not.toContain('RASCUNHO');
  });

  it('rascunho sai marcado e o nome do arquivo identifica o aluno', () => {
    const d = documentoMobilidade({ ...dados, versao: null });
    expect(d.corpo).toContain('RASCUNHO');
    expect(d.titulo).toBe('Mobilidade - Aluno Demonstração - Plano 16');
  });

  it('título técnico não vai ao papel: sem "(rascunho)" e o nome padrão da importação vira "<Tipo> de <aluno>"', () => {
    const m = documentoMobilidade({ ...dados, titulo: 'Importada da planilha (rascunho)' });
    expect(m.titulo).toBe('Mobilidade - Aluno Demonstração - Mobilidade de Aluno Demonstração');
    expect(m.corpo).toContain('Mobilidade de Aluno Demonstração (v');
    expect(m.corpo).not.toContain('Importada da planilha');
    expect(documentoMobilidade({ ...dados, titulo: 'Alongamento A (rascunho)', versao: null }).corpo).toContain('Alongamento A (RASCUNHO, não publicado)');
  });
});

describe('html', () => {
  it('esc e link', () => {
    expect(esc(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    expect(link('javascript:alert(1)', 'Vídeo')).toBe('—');
  });
});

describe('PDF de cargas', () => {
  const LINHA: LinhaCarga = { data: '2026-10-07', carga: null, repeticoes: null, etapas: null, cargaVariavel: false, volume: null, series: 1, semCarga: false, feitoSemCarga: false, observacoes: [] };
  const pdfDe = (...linhas: LinhaCarga[]) => documentoCargas({
    marca,
    logoDataUri: null,
    aluno: 'Aluno Demo',
    de: '2026-10-01',
    ate: '2026-10-14',
    divisoes: [{ chave: 'a', nome: 'A', exercicios: [{ chave: 'x', nome: 'Remada', linhas }] }],
    rodapePdf: null,
    emitidoEm: new Date('2026-10-14T12:00:00Z'),
  }).corpo;

  it('o peso de cada ponto sai com o nome gravado no dia', () => {
    const lado = [{ nome: 'Alavanca <1>', anilhas: [{ kg: 20, quantidade: 1 }] }, { nome: 'Alavanca 2', anilhas: [{ kg: 10, quantidade: 1 }] }];
    const montagem = { aparelhoId: 'a', apelido: 'Máquina 1', ajustes: [], esquerdo: lado, direito: lado };
    const corpo = pdfDe({ ...LINHA, montadas: [{ montagem } as never] });
    expect(corpo.replace(/\s/g, ' ')).toContain('<strong>Cada lado:</strong> 20 kg alavanca &lt;1&gt; · 10 kg alavanca 2');
  });

  it('série de trabalho feita sem carga: "Feito, sem carga" é a única exceção ao "—" (D4)', () => {
    const corpo = pdfDe({ ...LINHA, feitoSemCarga: true });
    expect(corpo).toContain('<td class="carga">Feito, sem carga</td>');
    expect(corpo).not.toContain('sem repetições');
  });

  it('série por etapa: os blocos com o total do servidor, a carga comum e o volume', () => {
    const corpo = pdfDe({ ...LINHA, carga: 40, repeticoes: 14, etapas: '4+4+4+2 = 14', volume: { valor: 560, completo: true } });
    expect(corpo).toContain('<td class="carga">40 kg</td>');
    expect(corpo).toContain('<td>4+4+4+2 = 14</td>');
    expect(corpo).toContain('Volume de carga: 560 kg');
    expect(corpo).not.toContain('14 reps');
  });

  it('carga variável sai escrita, sem inventar uma carga; sem carga numa etapa fica "—"', () => {
    const variavel = pdfDe({ ...LINHA, etapas: '4+4 = 8', repeticoes: 8, cargaVariavel: true });
    expect(variavel).toContain('<td class="carga">Carga variável</td>');
    expect(variavel).toContain('<td>4+4 = 8</td>');
    const semCarga = pdfDe({ ...LINHA, etapas: '4+4 = 8', repeticoes: 8 });
    expect(semCarga).toContain('<td class="carga">—</td>');
    expect(semCarga).not.toContain('Carga variável');
  });

  it('execução parcial aparece como parcial', () => {
    expect(pdfDe({ ...LINHA, carga: 40, etapas: '4+4 (parcial)' })).toContain('<td>4+4 (parcial)</td>');
  });

  it('série sem etapas segue como antes ("6 reps"), com o volume embaixo e a observação escapada', () => {
    const corpo = pdfDe({ ...LINHA, carga: 75, repeticoes: 6, volume: { valor: 450, completo: true }, observacoes: ['<i>x</i>'] });
    expect(corpo).toContain('<td>6 reps</td>');
    expect(corpo).toContain('Volume de carga: 450 kg');
    expect(corpo).toContain('&lt;i&gt;x&lt;/i&gt;');
    expect(corpo).not.toContain('<i>x</i>');
  });

  it('sem volume nem observação a última coluna é "—"', () => {
    expect(pdfDe({ ...LINHA, carga: 75, repeticoes: 6 })).toContain('<td>—</td></tr>');
  });

  it('agrupa por divisão, escapa texto do aluno e mostra "—" para o que não foi registrado', () => {
    const d = documentoCargas({
      marca,
      logoDataUri: null,
      aluno: 'Aluno Demo',
      de: '2026-10-01',
      ate: '2026-10-14',
      divisoes: [
        {
          chave: 'quarta - pernas',
          nome: 'Quarta - Pernas',
          exercicios: [
            {
              chave: 'mesa',
              nome: 'Mesa flexora',
              linhas: [
                { ...LINHA, data: '2026-10-07', carga: 90, repeticoes: 6, series: 5, observacoes: ['<b>forte</b>'] },
                { ...LINHA, data: '2026-10-14', series: 2 },
              ],
            },
          ],
        },
      ],
      rodapePdf: null,
      emitidoEm: new Date('2026-10-14T12:00:00Z'),
    });
    expect(d.corpo).toContain('Quarta - Pernas');
    expect(d.corpo).toContain('90 kg');
    expect(d.corpo).toContain('2 registros');
    expect(d.corpo).toContain('&lt;b&gt;forte&lt;/b&gt;');
    expect(d.corpo).not.toContain('<b>forte</b>');
    expect(d.corpo).toContain('<td class="carga">—</td>');
  });
});

describe('instruções do PDF do treino', () => {
  it('separa termo e explicação, mantém linhas seguintes sob o termo e escapa HTML', () => {
    const html = blocoInstrucoes('Feeder Set (FS): série <b>de</b> reconhecimento\n1º FS - 50%\n2º FS - 70%\nAnote a carga');
    expect(html).toContain('<td class="termo">Feeder Set (FS)</td>');
    expect(html).toContain('série &lt;b&gt;de&lt;/b&gt; reconhecimento');
    expect(html).toContain('<div class="sub">1º FS - 50%</div>');
    expect(html).toContain('<div class="sub">Anote a carga</div>');
  });
  it('texto vazio não gera bloco', () => {
    expect(blocoInstrucoes('  \n ')).toBe('');
  });
});

describe('PDF da lista de compras', () => {
  const base = { marca, logoDataUri: null, aluno: 'Aluno <Fictício>', titulo: 'Dieta & ciclo', versao: 2, emitidoEm: new Date('2026-10-19T12:00:00Z') };

  it('quantidade arredondada para cima, marca "cru" e escapa todo texto', () => {
    const d = documentoListaDeCompras({
      ...base,
      periodo: 'semana',
      opcoes: ['Café <da> manhã: opção B'],
      linhas: [
        { chave: 'a', nome: 'Arroz <b>cozido</b>', unidade: 'g', quantidade: 1225, cru: true, bruto: false, semFator: false, naDieta: 1050, quantidadeCru: 420, fatorCorrecao: null, fatorCoccao: 2.5, grupo: null },
        { chave: 'b', nome: 'Ovo', unidade: 'un', quantidade: 20.5, cru: false, bruto: false, semFator: true, naDieta: 20.5, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: null },
      ],
    });
    expect(d.titulo).toBe('Lista de compras - Aluno <Fictício> - Dieta & ciclo');
    expect(d.corpo).toContain('Lista de compras — 7 dias');
    expect(d.corpo).toContain('Arroz &lt;b&gt;cozido&lt;/b&gt; <span class="suave">(cru)</span>');
    expect(d.corpo).toContain('1,23 kg');
    expect(d.corpo).toContain('21 un');
    expect(d.corpo).toContain('Café &lt;da&gt; manhã: opção B');
    expect(d.corpo).toContain('Aluno: Aluno &lt;Fictício&gt;');
    expect(d.corpo).not.toContain('<b>cozido</b>');
    expect(d.corpo).toContain('cálculo estimado');
  });

  it('prévia do editor (sem versão) avisa que não é a publicada; modelo sai sem aluno', () => {
    const d = documentoListaDeCompras({ ...base, aluno: null, versao: null, periodo: 'semana', opcoes: [], linhas: [] });
    expect(d.titulo).toBe('Lista de compras - Modelo - Dieta & ciclo');
    expect(d.corpo).not.toContain('Aluno:');
    expect(d.corpo).toContain('Dieta &amp; ciclo (prévia, não publicada)');
    expect(d.corpo).toContain('Prévia com os fatores atuais da biblioteca');
    expect(documentoListaDeCompras({ ...base, periodo: 'semana', opcoes: [], linhas: [] }).corpo).not.toContain('Prévia com');
    const tecnico = documentoListaDeCompras({ ...base, titulo: 'Importada da planilha (rascunho)', periodo: 'semana', opcoes: [], linhas: [] });
    expect(tecnico.titulo).toBe('Lista de compras - Aluno <Fictício> - Dieta de Aluno <Fictício>');
    expect(tecnico.corpo).not.toContain('rascunho');
  });

  it('lista do aluno: ajuste e avulso marcados como dele, caixas vazias mesmo com item comprado; 14 dias no título', () => {
    const linhas = [
      { chave: 'a', nome: 'Arroz', unidade: 'g' as const, quantidade: 840, cru: true, bruto: false, semFator: false, naDieta: 2100, quantidadeCru: 840, fatorCorrecao: null, fatorCoccao: 2.5, grupo: null },
      { chave: 'b', nome: 'Ovo', unidade: 'un' as const, quantidade: 28, cru: false, bruto: false, semFator: true, naDieta: 28, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: null },
    ];
    let m = ajustarQuantidade(MARCACOES_VAZIAS, 'b', { quantidade: '2', unidade: 'cartelas' });
    m = gravarAvulso(m, { id: 'x', nome: 'Café <moído>', quantidade: null, unidade: null });
    m = alternarComprado(m, 'a');
    const d = documentoListaDeCompras({ ...base, periodo: 'duasSemanas', opcoes: [], linhas, itensDoAluno: itensDoAluno(linhas, m) });
    expect(d.corpo).toContain('Lista de compras — 14 dias');
    expect(d.corpo).toContain('Arroz <span class="suave">(cru)</span><div class="suave">Na dieta: 2,10 kg cozido</div></td><td class="qtd">840 g</td>');
    expect(d.corpo).toContain('Ovo <span class="suave origem">(ajustado por você)</span></td><td class="qtd">2 cartelas <span class="suave">(calculado: 28 un)</span></td>');
    expect(d.corpo).toContain('Café &lt;moído&gt; <span class="suave origem">(adicionado por você)</span></td><td class="qtd">—</td>');
    expect(d.corpo.match(/<span class="caixa"><\/span>/g)).toHaveLength(3);
  });

  it('agrupa pelo grupo do alimento: catálogo na ordem do mercado, grupo do treinador depois, "Outros itens" e "Adicionados por você" no fim', () => {
    const linhas = [
      { chave: 'z', nome: 'Banana', unidade: 'g' as const, quantidade: 500, cru: false, bruto: false, semFator: true, naDieta: 500, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: 'Frutas e derivados' },
      { chave: 'a', nome: 'Arroz', unidade: 'g' as const, quantidade: 840, cru: false, bruto: false, semFator: true, naDieta: 840, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados' },
      { chave: 'b', nome: 'Frango', unidade: 'g' as const, quantidade: 700, cru: false, bruto: false, semFator: true, naDieta: 700, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: 'Carnes <e> derivados' },
      { chave: 'c', nome: 'Sal', unidade: 'g' as const, quantidade: 35, cru: false, bruto: false, semFator: true, naDieta: 35, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: null },
    ];
    const posicoes = (corpo: string, textos: string[]) => textos.map((t) => corpo.indexOf(t));
    const simples = documentoListaDeCompras({ ...base, periodo: 'semana', opcoes: [], linhas }).corpo;
    expect(simples).toContain('Carnes &lt;e&gt; derivados (1)');
    const ordem = posicoes(simples, ['Frutas e derivados (1)', 'Banana', 'Cereais e derivados (1)', 'Arroz', 'Carnes &lt;e&gt; derivados (1)', 'Frango', 'Outros itens (1)', 'Sal']);
    expect(ordem.every((p, i) => p > (ordem[i - 1] ?? -1))).toBe(true);
    expect(simples.match(/<span class="caixa"><\/span>/g)).toHaveLength(4);

    const m = gravarAvulso(MARCACOES_VAZIAS, { id: 'x', nome: 'Café', quantidade: null, unidade: null });
    const doAluno = documentoListaDeCompras({ ...base, periodo: 'semana', opcoes: [], linhas, itensDoAluno: itensDoAluno(linhas, m) }).corpo;
    const ordemAluno = posicoes(doAluno, ['Cereais e derivados (1)', 'Outros itens (1)', 'Sal', 'Adicionados por você (1)', 'Café']);
    expect(ordemAluno.every((p, i) => p > (ordemAluno[i - 1] ?? -1))).toBe(true);
  });

  it('lista vazia vira "—"', () => {
    const d = documentoListaDeCompras({ ...base, periodo: 'mes', opcoes: [], linhas: [] });
    expect(d.corpo).toContain('Lista de compras — 30 dias');
    expect(d.corpo).toContain('<div class="suave">—</div>');
  });
});

describe('faixa da marca no alto dos cinco PDFs', () => {
  const dados = (m: Marca) => ({ ...base, marca: m });
  const geradores: Record<string, (m: Marca) => Documento> = {
    treino: (m) => documentoTreino({ ...dados(m), inicio: null, fim: null, versao: 1, conteudo: treino, instrucoesTreino: null }),
    dieta: (m) => documentoDieta({ ...dados(m), versao: 1, conteudo: normalizarDieta({ refeicoes: [] }), pesos: [] }),
    mobilidade: (m) => documentoMobilidade({ ...dados(m), versao: 1, conteudo: normalizarMobilidade({ secoes: [] }) }),
    cargas: (m) => documentoCargas({ ...dados(m), de: '2026-10-01', ate: '2026-10-14', divisoes: [] }),
    'lista de compras': (m) => documentoListaDeCompras({ ...dados(m), periodo: 'semana', opcoes: [], linhas: [], versao: 1 }),
  };
  const faixa = (cor: string, texto: string) => `<div class="faixa-marca" style="background:${cor};color:${texto}"><span class="faixa-nome">Consultoria &lt;Teste&gt;</span></div>`;

  describe.each(Object.entries(geradores))('%s', (_nome, gerar) => {
    it('cor escura: faixa na cor da marca com texto branco, antes de qualquer outro bloco', () => {
      const d = gerar(marca);
      expect(d.corpo.startsWith(faixa('#C62828', '#FFFFFF'))).toBe(true);
      expect(d.corpo.match(/faixa-marca/g)).toHaveLength(1);
    });

    it('cor clara: texto preto', () => {
      expect(gerar({ ...marca, corPrimaria: '#FFEB3B' }).corpo.startsWith(faixa('#FFEB3B', '#000000'))).toBe(true);
    });

    it('faixa pede para o navegador imprimir o fundo; o corpo segue preto no branco', () => {
      const css = gerar(marca).css;
      expect(css).toMatch(/\.faixa-marca \{[^}]*-webkit-print-color-adjust: exact; print-color-adjust: exact;/);
      expect(css).toContain('html, body { background: #fff; color: #111; margin: 0; }');
      expect(css).toContain('.doc { font-family');
      expect(css).not.toMatch(/\.doc \{[^}]*background/);
    });

    it.each(['red', '#FFF', '#C62828; } body { display: none', 'url(javascript:x)', '#GGGGGG', ''])('cor inválida %p não vaza: faixa neutra e nada da cor no HTML', (ruim) => {
      const d = gerar({ ...marca, corPrimaria: ruim });
      expect(d.corpo.startsWith(faixa('#333333', '#FFFFFF'))).toBe(true);
      const tudo = d.corpo + d.css;
      for (const trecho of ['display: none', 'javascript', 'GGGGGG', 'red;', 'background:red', '#FFF;']) expect(tudo).not.toContain(trecho);
    });
  });

  describe.each(Object.entries(geradores))('%s: marca clara (amarelo)', (_nome, gerar) => {
    const amarelo = '#F2C94C';
    const corDe = (css: string, seletor: string) => new RegExp(String.raw`\.doc ${seletor} \{[^}]*?(?:^|[\s;])color: (#[0-9A-Fa-f]{6})`).exec(css)?.[1] ?? '';

    it('título e títulos de seção escurecem até 4,5:1 sobre o branco, pela regra do app; linha e faixa mantêm a cor original', () => {
      const d = gerar({ ...marca, corPrimaria: amarelo });
      const titulo = corDe(d.css, 'h1');
      const secao = corDe(d.css, 'h2');
      expect(contraste(amarelo, '#FFFFFF')).toBeLessThan(4.5);
      expect(titulo).toBe(marcaParaTexto(amarelo, '#FFFFFF'));
      expect(titulo).not.toBe(amarelo);
      expect(contraste(titulo, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
      expect(secao).toBe(titulo);
      expect(d.css).toMatch(new RegExp(String.raw`\.doc h2 \{[^}]*border-bottom: 2px solid ${amarelo};`));
      expect(d.corpo.startsWith(faixa(amarelo, '#000000'))).toBe(true);
    });

    it('marca que já tem contraste fica como está', () => {
      const d = gerar(marca);
      expect(corDe(d.css, 'h1')).toBe('#C62828');
      expect(corDe(d.css, 'h2')).toBe('#C62828');
    });
  });

  it('fora da faixa, treino, mobilidade, cargas e lista de compras não têm fundo na cor da marca no corpo', () => {
    for (const nome of ['treino', 'mobilidade', 'cargas', 'lista de compras']) {
      const corpo = geradores[nome](marca).corpo;
      expect(corpo.match(/background:\s*#C62828/gi)).toHaveLength(1);
    }
  });

  describe.each(Object.keys(geradores))('%s com logo', (nome) => {
    it('a logo entra na faixa, num quadro branco, antes do nome; o resto do cabeçalho segue sobre branco', () => {
      const logo = 'data:image/png;base64,AAAA';
      const html = documentoComLogo(nome, logo);
      expect(html.startsWith(
        `<div class="faixa-marca com-logo" style="background:#C62828;color:#FFFFFF"><span class="faixa-logo"><img src="${logo}" alt="Consultoria &lt;Teste&gt;"></span><span class="faixa-nome">Consultoria &lt;Teste&gt;</span></div><div class="topo">`,
      )).toBe(true);
      expect(html.match(/<img/g)).toHaveLength(1);
    });
  });

  it('a logo é pequena e mantém a proporção (nunca esticada)', () => {
    const css = geradores.treino(marca).css;
    expect(css).toMatch(/\.faixa-logo img \{[^}]*max-height: 18pt; max-width: 90pt; width: auto; height: auto;/);
    expect(css).toMatch(/\.faixa-logo \{[^}]*background: #fff;/);
  });
});

/** O mesmo documento de `geradores`, com a logo. */
function documentoComLogo(nome: string, logo: string): string {
  const dados = { ...base, logoDataUri: logo };
  switch (nome) {
    case 'treino': return documentoTreino({ ...dados, inicio: null, fim: null, versao: 1, conteudo: treino, instrucoesTreino: null }).corpo;
    case 'dieta': return documentoDieta({ ...dados, versao: 1, conteudo: normalizarDieta({ refeicoes: [] }), pesos: [] }).corpo;
    case 'mobilidade': return documentoMobilidade({ ...dados, versao: 1, conteudo: normalizarMobilidade({ secoes: [] }) }).corpo;
    case 'cargas': return documentoCargas({ ...dados, de: '2026-10-01', ate: '2026-10-14', divisoes: [] }).corpo;
    default: return documentoListaDeCompras({ ...dados, periodo: 'semana', opcoes: [], linhas: [], versao: 1 }).corpo;
  }
}

describe('cabeçalho uniforme dos PDFs', () => {
  const emitidoEm = new Date('2026-10-11T19:30:00Z');
  const comum = { marca, logoDataUri: null, emitidoEm };

  it('tipo do documento grande; título com a versão; aluno, período e emissão à direita, tudo escapado', () => {
    const html = cabecalhoDoPdf({ ...comum, documento: 'Treino <x>', titulo: 'Plano <16>', versao: 3, aluno: 'Aluno <A>', periodo: '05/10/2026 a 20/10/2026' });
    expect(html).toContain('<div class="topo"><div class="topo-titulo"><h1>Treino &lt;x&gt;</h1><div class="doc-titulo">Plano &lt;16&gt; (v3)</div></div>');
    expect(html).toContain('<div class="topo-dados pequeno">Aluno: Aluno &lt;A&gt;<br>Período: 05/10/2026 a 20/10/2026<br>Emitido em ');
    expect(html).not.toContain('<x>');
  });

  it('versão: nula = rascunho (ou o texto pedido); ausente = documento sem versão', () => {
    expect(cabecalhoDoPdf({ ...comum, documento: 'Dieta', titulo: 'Plano', versao: null })).toContain('Plano (RASCUNHO, não publicado)');
    expect(cabecalhoDoPdf({ ...comum, documento: 'Lista', titulo: 'Plano', versao: null, semVersao: 'prévia, não publicada' })).toContain('Plano (prévia, não publicada)');
    const semVersao = cabecalhoDoPdf({ ...comum, documento: 'Relatório de cargas', aluno: 'Aluno' });
    expect(semVersao).not.toContain('doc-titulo');
    expect(semVersao).not.toContain('(v');
    expect(cabecalhoDoPdf({ ...comum, documento: 'Lista' })).not.toContain('Aluno:');
  });

  it('nomes longos quebram linha sem passar por cima da outra coluna', () => {
    const css = cssBase('#C62828');
    expect(css).toMatch(/\.topo-titulo \{[^}]*min-width: 0; overflow-wrap: anywhere;/);
    expect(css).toMatch(/\.topo-dados \{[^}]*min-width: 0; text-align: right; overflow-wrap: anywhere;/);
    expect(css).toMatch(/\.faixa-nome \{[^}]*overflow-wrap: anywhere;/);
    expect(css).toMatch(/\.topo \{[^}]*align-items: flex-start;[^}]*break-inside: avoid;/);
  });

  it.each([
    ['treino', 'Treino', 'Aluno: Aluno Demonstração'],
    ['dieta', 'Sugestão de plano alimentar', 'Aluno: Aluno Demonstração'],
    ['mobilidade', 'Mobilidade', 'Aluno: Aluno Demonstração'],
    ['cargas', 'Relatório de cargas', 'Período: 01/10/2026 a 14/10/2026'],
    ['lista de compras', 'Lista de compras', 'Aluno: Aluno Demonstração'],
  ])('%s usa o mesmo cabeçalho', (nome, documento, linha) => {
    const html = documentoComLogo(nome, '');
    expect(html.match(/<div class="topo">/g)).toHaveLength(1);
    expect(html).toContain(`<h1>${documento}</h1>`);
    expect(html).toContain(linha);
    expect(html).toContain('Emitido em ');
  });
});



test('PDF: série sem repetições mostra "—" no lugar delas ("1x - Back off") e com repetições mostra a faixa', () => {
  const backOff = s('t', 'BACK_OFF', null, null, carga('PERCENTUAL_WS', 85));
  expect(linhasDeSeries({ series: [backOff] }, CONFIGURACAO_PADRAO)).toEqual(['1x - Back off 85% da WS']);
  expect(linhasDeSeries({ series: [{ ...backOff, repsMin: 3, repsMax: 6 }] }, CONFIGURACAO_PADRAO)).toEqual(['1x3 a 6 - Back off 85% da WS']);
});

test('PDF: glossário só com o que o treino usa, com o nome da metodologia e todo texto escapado', () => {
  const config: Configuracao = {
    ...CONFIGURACAO_PADRAO,
    tecnicas: CONFIGURACAO_PADRAO.tecnicas.map((t) => (t.tipo === 'CLUSTER' ? { ...t, nome: 'Muscle <Round>', explicacao: 'Blocos <b>curtos</b>' } : t)),
  };
  const comCluster = serie('c', { tipo: 'FEEDER', carga: carga('PERCENTUAL_WS', 70), esforco: rir(0), tecnica: tecnica('CLUSTER', { blocos: [4, 2], pausaSegundos: 15 }), repsMin: 6, repsMax: 6 });
  const conteudo = { ...treinoCom(exercicio('e', { series: [comCluster] })), metodologia: { id: 'm', nome: 'M', configuracao: config } };
  const glossario = blocoGlossario(conteudo, config);
  expect(glossario).toContain('Como ler este treino');
  expect(glossario).toContain('Muscle &lt;Round&gt;');
  expect(glossario).toContain('Blocos &lt;b&gt;curtos&lt;/b&gt;');
  expect(glossario).not.toContain('<b>curtos</b>');
  expect(glossario).toContain('<td class="termo">FS</td>');
  expect(glossario).not.toContain('Rest pause');
  expect(glossario).not.toContain('Drop-set');
  expect(glossario).not.toContain('Top set');
  expect(glossario).not.toContain('FEEDER');
  const e = conteudo.sessoes[0].exercicios[0];
  expect(seriesDoPdf(e, config)).toEqual([{ linha: '1x6 - FS com Muscle <Round> · 70% da WS · até a falha', detalhes: ['blocos de 4 e 2 reps (6 no total) · pausa de 15 s'] }]);
  // A explicação da técnica fica só no glossário: a coluna Obs não a repete.
  expect(obsDoExercicio(e)).toEqual([]);
});

test('PDF: Cluster com as etapas numa linha e o descanso depois da série em outra, sem repetir no grupo', () => {
  const cluster = serie('c', {
    tipo: 'WORKING',
    carga: carga('CARGA_TRABALHO'),
    tecnica: tecnica('CLUSTER', { blocos: [4, 4], pausaSegundos: 15 }),
    descansoSegundos: 90,
    repsMin: 8,
    repsMax: 8,
  });
  const solto = exercicio('e', { series: [cluster], unidade: 'kg', observacao: 'Pegada fechada' });
  expect(seriesDoPdf(solto, CONFIGURACAO_PADRAO)).toEqual([{ linha: '1x8 - WS com Cluster', detalhes: ['2 blocos de 4 reps · pausa de 15 s', 'Descanso depois da série: 1 min 30 s'] }]);
  expect(seriesDoPdf(solto, CONFIGURACAO_PADRAO, false)[0].detalhes).toEqual(['2 blocos de 4 reps · pausa de 15 s']);
  expect(obsDoExercicio(solto)).toEqual(['Pegada fechada']);
  const html = documentoTreino(dadosDoTreino(treinoCom(solto))).corpo;
  expect(html).toContain('<div class="serie">1x8 - WS com Cluster<div class="etapas">2 blocos de 4 reps · pausa de 15 s</div><div class="etapas">Descanso depois da série: 1 min 30 s</div></div>');
  expect(html).not.toContain('Encerre ao terminar');
});

test('PDF: Rest-pause mostra a etapa inicial e as retomadas', () => {
  const rp = serie('r', { repsMin: 6, repsMax: 8, tecnica: tecnica('REST_PAUSE', { pausaSegundos: 20, pausas: 2 }) });
  expect(seriesDoPdf(exercicio('e', { series: [rp] }), CONFIGURACAO_PADRAO)).toEqual([{ linha: '1x6 a 8 - WS + Rest pause', detalhes: ['6 a 8 reps + 2 rest-pauses · pausa de 20 s'] }]);
});

test('PDF: treino sem nenhum item com explicação não gera glossário', () => {
  const vazio: Configuracao = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => ({ ...t, explicacao: null })) };
  expect(blocoGlossario(treinoCom(exercicio('e', { series: [serie('a')] })), vazio)).toBe('');
});

test('PDF: agrupar continua juntando séries iguais', () => {
  expect(agrupar([serie('a'), serie('b')])).toHaveLength(1);
});

describe('temas dos PDFs (marca.temaPdf)', () => {
  const emitidoEm = new Date('2026-10-11T19:30:00Z');
  const linhaCarga = { data: '2026-10-07', carga: 90, repeticoes: 6, etapas: '4+4 = 8', cargaVariavel: false, volume: { valor: 540, completo: true }, series: 5, semCarga: false, feitoSemCarga: false, observacoes: ['Observação do aluno'] };
  const linhaDaLista = { chave: 'a', nome: 'Arroz', unidade: 'g' as const, quantidade: 1225, cru: true, bruto: false, semFator: false, naDieta: 1050, quantidadeCru: 420, fatorCorrecao: null, fatorCoccao: 2.5, grupo: null };
  // Os seis geradores com conteúdo de verdade (a dieta e o treino de exemplo exercitam técnica, opções, suplemento e peso).
  const geradores: Record<string, (m: Marca) => Documento> = {
    treino: (m) => documentoDeExemploDeTreino(m, emitidoEm),
    dieta: (m) => documentoDeExemploDeDieta(m, emitidoEm),
    mobilidade: (m) => documentoMobilidade({ ...base, marca: m, versao: 1, conteudo: normalizarMobilidade({ secoes: [{ uid: 's', titulo: 'Seção', itens: [{ uid: 'i', nome: 'Gato-camelo', prescricao: '2x30s', videoUrl: null }] }] }) }),
    cargas: (m) =>
      documentoCargas({
        ...base, marca: m, de: '2026-10-01', ate: '2026-10-14',
        divisoes: [{ chave: 'd', nome: 'Quarta - Pernas', exercicios: [{ chave: 'x', nome: 'Mesa flexora', linhas: [linhaCarga, { ...linhaCarga, data: '2026-10-14', carga: null, etapas: null }] }] }],
      }),
    'lista de compras': (m) => documentoListaDeCompras({ ...base, marca: m, versao: 1, periodo: 'semana', opcoes: [], linhas: [linhaDaLista] }),
  };
  const comTema = (tema: unknown, cor = '#C62828'): Marca => ({ ...marca, corPrimaria: cor, temaPdf: tema as string });
  const semTags = (html: string) => html.replace(/<[^>]*>/g, '');
  const estrutura = (html: string) => [...html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)].map((t) => t[1] + [...t[2].replace(/"[^"]*"/g, '""').matchAll(/\s([a-zA-Z-]+)=/g)].map((a) => a[1]).join(','));

  describe.each(TEMAS_PDF.map((t) => t.id))('%s', (tema) => {
    it.each(Object.keys(geradores))('%s: o CSS é o do tema, vindo de marca.temaPdf', (nome) => {
      const css = geradores[nome](comTema(tema)).css;
      if (temMarcador(tema)) expect(css).toMatch(MARCADOR_DO_TEMA[tema]('#C62828'));
      expect(css.startsWith(cssBase('#C62828', tema))).toBe(true);
      if (tema === 'CLASSICO') {
        expect(css).not.toMatch(MARCADOR_DO_TEMA.MINIMALISTA());
        expect(css).not.toMatch(MARCADOR_DO_TEMA.MARCANTE('#C62828'));
      }
    });

    it.each(Object.keys(geradores))('%s: o HTML não ganha elemento nem atributo novo em relação ao CLASSICO', (nome) => {
      const classico = geradores[nome](comTema('CLASSICO')).corpo;
      const doTema = geradores[nome](comTema(tema)).corpo;
      expect(estrutura(doTema)).toEqual(estrutura(classico));
      expect(semTags(doTema)).toBe(semTags(classico));
      // Só a dieta (cores do texto e da faixa de opção) muda de atributo; o resto é idêntico caractere por caractere.
      if (nome !== 'dieta') expect(doTema).toBe(classico);
    });

    it.each(Object.keys(geradores))('%s: marca amarela (#FFEB3B) não deixa texto abaixo de 4,5:1', (nome) => {
      const d = geradores[nome](comTema(tema, '#FFEB3B'));
      // D7 (26/11): o CLASSICO também; a dieta e o relatório de cargas deixaram de pintar número com a cor crua da marca.
      expect(textosSemContraste(d.css, d.corpo)).toEqual([]);
    });

    it('cor hostil cai no neutro e o tema continua valendo', () => {
      const d = geradores.cargas(comTema(tema, 'red;}</style><script>alert(1)</script>'));
      expect(d.css).not.toContain('<script');
      expect(d.css).not.toContain('red;}');
      if (temMarcador(tema)) expect(d.css).toMatch(MARCADOR_DO_TEMA[tema]('#333333'));
    });
  });

  it.each(['OUTRO', 'minimalista', '', null, undefined, 3, '"><script>alert(1)</script>'])('temaPdf %p cai em CLASSICO em todos os geradores', (valor) => {
    for (const gerar of Object.values(geradores)) {
      const esperado = gerar(comTema('CLASSICO'));
      expect(gerar(comTema(valor))).toEqual(esperado);
    }
  });

  it('os seis modelos são diferentes entre si e a prévia usa só a parte do .doc', () => {
    const csss = TEMAS_PDF.map((t) => cssDoDoc('#C62828', t.id));
    expect(new Set(csss).size).toBe(6);
    for (const doc of csss) expect(doc).not.toContain('@page');
  });

  describe('dieta', () => {
    it('todo modelo: faixa de opção com texto legível sobre o fundo e cabeçalho de tabela sem texto escuro sobre o escuro', () => {
      // Fundo claro (marca amarela) leva o texto escuro no atributo; fundo escuro usa o branco do CSS da faixa (sem atributo).
      const classico = documentoDeExemploDeDieta(comTema('CLASSICO', '#FFEB3B'), emitidoEm);
      expect(classico.corpo).toContain('<div class="cab" style="background:#FFEB3B;color:#000000">');
      expect(documentoDeExemploDeDieta(comTema('CLASSICO'), emitidoEm).corpo).toContain('<div class="cab" style="background:#C62828">');
      for (const tema of ['CLASSICO', 'COMPACTO', 'MINIMALISTA', 'MARCANTE']) {
        const d = documentoDeExemploDeDieta(comTema(tema, '#FFEB3B'), emitidoEm);
        expect(d.corpo).toContain('<div class="cab" style="background:#FFEB3B;color:#000000">');
        expect(d.corpo).toContain('<div class="cab" style="background:#1A5276">');
        // O `th` das tabelas escuras: leve nos cabeçalhos LINHA e CARTAO; no FAIXA, o navy fixo COM texto branco (antes herdava o
        // texto escuro do destaque claro e ficava ilegível sobre o navy).
        expect(d.css).toMatch(/\.doc table\.dark th \{ background: (none|#F3F4F6|#1A1A2E; color: #fff);/);
        const titulo = /<h2 class="sec" style="color:(#[0-9A-F]{6})">/.exec(d.corpo)?.[1] ?? '';
        expect(titulo).toBe(marcaParaTexto('#FFEB3B', '#FFFFFF'));
      }
    });
  });
});

/** @jest-environment jsdom */
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import type { OpcoesPdf } from '../dominio/configuracaoPdf';
import type { ConteudoDieta, Marca } from '../api/tipos';
import { normalizarDieta } from '../dominio/dieta';
import { normalizarTreino } from '../dominio/editorTreino';
import { carga, exercicio, grupo, rir, serie, sessao, tecnica } from '../dominio/exemplosDeTreino.apoioTeste';
import { medidasVazias } from '../dominio/avaliacaoFisica';
import type { AvaliacaoFisica } from '../api/avaliacaoFisicaTipos';
import { normalizarMobilidade } from '../dominio/mobilidade';
import type { LinhaDaLista } from '../dominio/listaDeCompras';
import { documentoCompleto, type Documento } from './html';
import { documentoCargas } from './pdfCargas';
import { documentoDieta } from './pdfDieta';
import { ajustarQuantidade, gravarAvulso, itensDoAluno, MARCACOES_VAZIAS } from '../dominio/listaDeComprasDoAluno';
import { documentoListaDeCompras } from './pdfListaDeCompras';
import { documentoAvaliacaoFisica } from './pdfAvaliacaoFisica';
import { documentoContrato } from './pdfContrato';
import { documentoTermos } from './pdfTermos';
import { documentoMobilidade } from './pdfMobilidade';
import { documentoTreino } from './pdfTreino';
import { montarCorpo } from './imprimir.web';
import { TEMAS_PDF } from './temas';

jest.mock('../dominio/uid', () => ({ novoUid: () => 'uid' }));

/**
 * Trava de segurança da impressão na web: os seis geradores montam HTML por texto e `imprimir.web.ts` o lê por
 * `DOMParser` e o põe na página (sem `innerHTML`; a segunda barreira está em `imprimir.web.dom.test.ts`), então um campo de texto livre sem `esc()` viraria XSS armazenado. Aqui TODA string das entradas vira um
 * ataque (com o caminho do campo dentro dele), menos as chaves que só LIGAM objetos entre si (`LIGACAO`: se mudassem de
 * valor, o grupo perderia os exercícios e o PDF mostraria menos). Campo novo de texto livre entra no teste sozinho; se
 * ele sair sem `esc()`, o teste aponta o caminho.
 *
 * Cada gerador roda em duas variações: `tudo envenenado` (códigos, datas e enums também viram ataque, o que exercita
 * os textos de reserva, como o tipo que não está na metodologia) e `códigos preservados` (tipo, código, modalidade etc.
 * intactos, para o glossário, os grupos e as técnicas serem montados e atacados).
 */

/** Chaves que só ligam um objeto a outro (uid, referência). Nunca são texto do usuário nem aparecem no PDF. */
const LIGACAO = ['uid', 'id', 'exercicioId', 'alimentoId', 'grupoUid', 'escolhidas', 'temaPdf', 'opcoesPdf']; // temaPdf e opcoesPdf escolhem o CSS; os atacados têm caso próprio, abaixo
/** Códigos, enums e datas que escolhem uma entrada da metodologia ou um formato; o servidor os valida. */
const CODIGOS = [
  'chave', 'codigo', 'tipo', 'modo', 'papel', 'tecnica', 'modalidade', 'regiao', 'unidade', 'periodo',
  'data', 'de', 'ate', 'inicio', 'fim', 'dataInicio', 'cadencia', 'fonteTitulo', 'temaPadrao', 'logoUrl',
];
type Poupar = ReadonlySet<string>;
const VARIACOES: { nome: string; poupar: Poupar }[] = [
  { nome: 'tudo envenenado', poupar: new Set(LIGACAO) },
  { nome: 'códigos preservados', poupar: new Set([...LIGACAO, ...CODIGOS]) },
];
/** Link de vídeo/produto: o ataque precisa ser um https válido para o `<a href>` existir e a aspa ser testada de verdade. */
const LINKS = new Set(['videoUrl', 'link']);

const ataque = (caminho: string) => `"><b>${caminho}</b><img src=x onerror=alert(1)>'`;
const ataqueDeLink = (caminho: string) => `https://youtu.be/abc"onmouseover="${caminho}`;

/** Copia a entrada trocando as strings de texto livre pelo ataque; devolve também os caminhos envenenados. */
function envenenar<T>(entrada: T, poupar: Poupar): { dados: T; caminhos: string[] } {
  const caminhos: string[] = [];
  const percorrer = (v: unknown, caminho: string, chave: string): unknown => {
    if (typeof v === 'string') {
      if (poupar.has(chave)) return v;
      caminhos.push(caminho);
      return LINKS.has(chave) ? ataqueDeLink(caminho) : ataque(caminho);
    }
    if (Array.isArray(v)) return v.map((x, i) => percorrer(x, `${caminho}[${i}]`, chave));
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, percorrer(x, caminho ? `${caminho}.${k}` : k, k)]));
    }
    return v;
  };
  return { dados: percorrer(entrada, '', '') as T, caminhos };
}

const tags = (html: string) => [...html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)];
const nomesDasTags = (html: string) => new Set(tags(html).map((t) => t[1].toLowerCase()));
/** Valores entre aspas (um `alt` pode trazer o ataque já escapado, "onerror=" inclusive) não contam como atributo. */
const semValores = (resto: string) => resto.replace(/"[^"]*"/g, '""');
const atributos = (html: string) => new Set(tags(html).flatMap((t) => [...semValores(t[2]).matchAll(/\s([a-zA-Z-]+)=/g)].map((a) => a[1].toLowerCase())));
const comEvento = (html: string) => tags(html).filter((t) => /\son[a-z]+\s*=/i.test(semValores(t[2]))).map((t) => t[0]);

/**
 * `limpo` é o mesmo documento com o texto trocado por "x": as tags e os atributos que o gerador escreve por conta
 * própria. Qualquer tag ou atributo a mais no documento atacado veio do texto do usuário.
 */
function conferir(nomeDoGerador: string, gerar: (entrada: never) => Documento, entrada: unknown) {
  for (const { nome: variacao, poupar } of VARIACOES) conferirVariacao(`${nomeDoGerador} [${variacao}]`, gerar, entrada, poupar);
}

function conferirVariacao(nome: string, gerar: (entrada: never) => Documento, entrada: unknown, poupar: Poupar) {
  const { dados, caminhos } = envenenar(entrada, poupar);
  const doc = gerar(dados as never);
  const html = documentoCompleto(doc);
  const limpo = documentoCompleto(gerar(trocarPorX(entrada, poupar) as never));

  it(`${nome}: tem campos de texto para atacar`, () => {
    expect(caminhos.length).toBeGreaterThan(5);
  });

  it(`${nome}: nenhum texto vira tag, atributo ou evento`, () => {
    // Sem diferença de maiúsculas: o gerador pode mudar a caixa do texto (a refeição da dieta sai em caixa alta).
    const minusculas = html.toLowerCase();
    const vazados = caminhos.filter((c) => minusculas.includes(`<b>${c.toLowerCase()}</b>`) || minusculas.includes(`"onmouseover="${c.toLowerCase()}`));
    expect(vazados).toEqual([]);
    expect([...nomesDasTags(html)].filter((t) => !nomesDasTags(limpo).has(t))).toEqual([]);
    expect([...atributos(html)].filter((a) => !atributos(limpo).has(a))).toEqual([]);
    expect(comEvento(html)).toEqual([]);
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/<b>(texto-livre|negrito|rodape)<\/b>/);
  });

  // O que a web põe na página (montarCorpo) é igual ao HTML do gerador: a higienização não tira nada de documento real.
  const corpoPeloNavegador = (corpo: string) => {
    const raiz = document.createElement('div');
    raiz.append(montarCorpo(corpo));
    return raiz;
  };
  const corpoDeReferencia = (corpo: string) => {
    const raiz = document.createElement('div');
    raiz.innerHTML = corpo; // só o teste: o comportamento antigo a preservar
    return raiz;
  };
  it(`${nome}: montarCorpo devolve o mesmo que o innerHTML antigo, atacado ou não, e sem nó ativo`, () => {
    for (const corpo of [doc.corpo, gerar(trocarPorX(entrada, poupar) as never).corpo]) {
      const novo = corpoPeloNavegador(corpo);
      expect(novo.innerHTML).toBe(corpoDeReferencia(corpo).innerHTML);
      expect(novo.querySelectorAll('script, style, iframe, object, embed, form, svg').length).toBe(0);
      expect([...novo.querySelectorAll('*')].flatMap((e) => e.getAttributeNames()).filter((n) => /^on/i.test(n))).toEqual([]);
    }
  });

  it(`${nome}: o texto sai escapado (o ataque aparece como texto, não como marcação)`, () => {
    expect(html).toContain('&quot;&gt;&lt;b&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(doc.css).not.toContain('onerror');
  });
}

/** Mesma forma da entrada, com o texto livre trocado por "x" (links por um https válido). */
function trocarPorX<T>(entrada: T, poupar: Poupar): T {
  const percorrer = (v: unknown, chave: string): unknown => {
    if (typeof v === 'string') return poupar.has(chave) ? v : LINKS.has(chave) ? 'https://youtu.be/abc' : 'x';
    if (Array.isArray(v)) return v.map((x) => percorrer(x, chave));
    if (v && typeof v === 'object' && !(v instanceof Date)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, percorrer(x, k)]));
    return v;
  };
  return percorrer(entrada, '') as T;
}


/** Um grupo de cada combinação (tamanhos que o `ValidadorTreino` aceita), para o glossário das combinações também ser atacado. */
const COMBINACOES = [
  ['SUPERSET', 2], ['AGONISTA_ANTAGONISTA', 2], ['TRI_SET', 3], ['GIANT_SET', 4], ['CIRCUITO', 3], ['PRE_EXAUSTAO', 2], ['POS_EXAUSTAO', 2],
] as const;
const exerciciosDosGrupos = COMBINACOES.flatMap(([tipo, quantos]) =>
  Array.from({ length: quantos }, (_, i) => exercicio(`${tipo}${i}`, { nome: `${tipo} ${i}`, grupoUid: tipo, series: [serie(`${tipo}${i}s`, { descansoSegundos: 60 })] })),
);
const gruposDaSessao = COMBINACOES.map(([tipo]) => grupo(tipo, tipo, { descansoAposSegundos: tipo === 'PRE_EXAUSTAO' || tipo === 'POS_EXAUSTAO' ? null : 90, voltas: tipo === 'CIRCUITO' ? 3 : null }));

const treino = normalizarTreino({
  objetivo: 'Objetivo',
  orientacoes: 'Orientações',
  metodologia: { id: 'metodo', nome: 'Método', configuracao: { ...CONFIGURACAO_PADRAO, instrucoesTreino: 'Instruções', rodapePdf: 'Rodapé da metodologia' } },
  sessoes: [
    sessao(
      'seg',
      [
        exercicio('remada', {
          nome: 'Remada',
          videoUrl: 'https://youtu.be/abc',
          observacao: 'Observação',
          cadencia: '3-1-1-0',
          isometriaSegundos: 10,
          series: [
            serie('f1', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 50) }),
            serie('w', { tipo: 'WORKING', repsMin: 3, repsMax: 6, esforco: rir(1), alvoExtra: 'Alvo extra', descansoSegundos: 90 }),
            serie('d', { tecnica: tecnica('DROP_SET', { quedas: 2, reducaoPercentual: 20 }) }),
            serie('n', { tecnica: tecnica('NEGATIVA') }),
            // Um de cada tipo e técnica da metodologia, para o glossário (nomes e explicações) também ser atacado.
            serie('bo', { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: carga('PERCENTUAL_WS', 85) }),
            serie('wu', { tipo: 'WARM_UP', repsMin: 10, repsMax: 15, carga: carga('NENHUMA') }),
            serie('rp', { tecnica: tecnica('REST_PAUSE', { pausas: 1, pausaSegundos: 20 }) }),
            serie('cl', { repsMin: 6, repsMax: 6, tecnica: tecnica('CLUSTER', { blocos: [4, 2], pausaSegundos: 15 }) }),
            serie('my', { tecnica: tecnica('MYO_REPS', { miniSeries: 3, repsPorMiniSerie: 3, pausaSegundos: 10 }) }),
            serie('pa', { tecnica: tecnica('PARTIAL_REPS', { repsParciais: 5, regiao: 'ALONGADA' }) }),
            serie('fo', { tecnica: tecnica('FORCED_REPS', { repsAssistidas: 2 }) }),
          ],
        }),
        ...exerciciosDosGrupos,
        exercicio('esteira', {
          nome: 'Esteira',
          modalidade: 'CARDIO',
          unidade: 'nenhuma',
          series: [serie('e1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 30, distanciaKm: 5, ritmo: '6:00', zona: 2, intervalos: null } })],
        }),
      ],
      gruposDaSessao,
      { nome: 'Segunda', diaSemana: 1, observacao: 'Observação da sessão' },
    ),
    sessao('qui', [], [], { nome: 'Quinta', diaSemana: 4, tipo: 'DESCANSO_ATIVO', cardio: 'Cardio' }),
  ],
});

// `normalizarDieta` ainda não leva `ItemDieta.observacao`: o teste a põe nos itens depois, para o ataque também passar por ela.
const comObservacaoNosItens = (c: ConteudoDieta): ConteudoDieta => ({
  ...c,
  refeicoes: c.refeicoes.map((r) => ({ ...r, opcoes: r.opcoes.map((o) => ({ ...o, itens: o.itens.map((i) => ({ ...i, observacao: 'Observação do alimento\nSegunda linha' })) })) })),
});

const dieta: ConteudoDieta = comObservacaoNosItens(normalizarDieta({
  objetivo: 'Objetivo',
  profissional: 'Profissional',
  observacoes: 'Observações',
  aguaLitros: 3,
  orientacoes: [{ titulo: 'Título da orientação', texto: 'Texto da orientação' }],
  refeicoes: [
    {
      nome: 'Café',
      horario: '08:00',
      observacao: 'Observação da refeição',
      modoDePreparo: 'Modo de preparo\nSegunda linha',
      opcoes: [
        { rotulo: 'A', itens: [{ nome: 'Pão', quantidade: 50, unidade: 'g', kcal: 133, proteina: 4, carboidrato: 24, gordura: 1 }] },
        { rotulo: 'B', itens: [{ nome: 'Aveia', quantidade: 40, unidade: 'g', kcal: 99, proteina: 1, carboidrato: 1, gordura: 1 }] },
      ],
    },
  ],
  suplementacao: [{ uid: 's1', nome: 'Suplemento', dose: 'Dose', horario: 'Horário', observacao: 'Observação', link: 'https://loja.exemplo/produto' }],
  ergogenicos: [{ uid: 'e1', nome: 'Item', principioAtivo: 'Princípio', concentracao: '200 mg', dose: 'Dose', horario: 'Horário', observacao: 'Obs', prescricao: 'Prescrição' }],
}));

// Dieta por dia da semana: o rótulo da variação é texto do treinador e entra no PDF como título da seção.
const dietaComVariacoes: ConteudoDieta = {
  ...dieta,
  refeicoes: [],
  variacoes: [
    { uid: 'v1', rotulo: 'Dia de carbo alto', dias: [1, 3, 5], refeicoes: dieta.refeicoes },
    { uid: 'v2', rotulo: 'Dia de carbo baixo', dias: [2, 4, 6, 7], refeicoes: dieta.refeicoes },
  ],
};

const mobilidade = normalizarMobilidade({
  orientacoes: 'Orientações',
  secoes: [{ uid: 's1', titulo: 'Seção', itens: [{ uid: 'i1', nome: 'Gato-camelo', prescricao: '2x30s', videoUrl: 'https://youtu.be/abc', observacao: 'Observação do item' }] }],
});

const linhaDaLista = (chave: string, extra: Partial<LinhaDaLista> = {}): LinhaDaLista => ({
  chave, nome: 'Arroz', unidade: 'g', quantidade: 1225, cru: true, bruto: true, semFator: false,
  naDieta: 1050, quantidadeCru: 420, fatorCorrecao: 1.1, fatorCoccao: 2.5, grupo: 'Cereais e derivados', ...extra,
});

// Sobrescritas diferentes do padrão de todo modelo (um valor por opção, com o nome da consultoria escondido): o gerador sai
// pelo mesmo caminho, só o CSS e a faixa mudam.
const NAO_PADRAO: OpcoesPdf = {
  cores: { destaque: 'AZUL' },
  texto: { fonte: 'SERIFADA', tamanho: 'G' },
  cabecalho: { estilo: 'CARTAO', logo: 'CENTRO', tamanhoLogo: 'G', mostrarNome: false },
  tabelas: { estilo: 'LISTRADA', densidade: 'ESPACOSA' },
};
/** Rodapé e texto livre com o ataque dentro (é texto da consultoria, dado livre): em todo documento, com a ordem trocada. */
const TEXTO_ATACADO = `${ataque('texto-livre')}**${ataque('negrito')}**\n${ataqueDeLink('link')}`;
const CONTEUDO_ATACADO: OpcoesPdf = {
  ...NAO_PADRAO,
  rodape: { texto: ataque('rodape'), emissao: true, whatsapp: true, redes: true },
  treino: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO', 'INSTRUCOES', 'SESSOES'], paginaPorSessao: true },
  dieta: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO', 'LISTA', 'REFEICOES'], formaPadrao: 'DETALHADO' },
  mobilidade: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO'] },
  listaDeCompras: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO'] },
  cargas: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO'] },
  avaliacaoFisica: { textoLivre: TEXTO_ATACADO, ordem: ['TEXTO'] },
};
const CASOS: [string, string, OpcoesPdf | undefined][] = TEMAS_PDF.flatMap((x) => [
  [x.id, 'padrão', undefined] as [string, string, OpcoesPdf | undefined],
  [x.id, 'com sobrescritas', NAO_PADRAO] as [string, string, OpcoesPdf | undefined],
  [x.id, 'com rodapé e texto livre atacados', CONTEUDO_ATACADO] as [string, string, OpcoesPdf | undefined],
]);

// Os mesmos ataques e a mesma barreira (montarCorpo) valem em cada um dos seis modelos, com e sem sobrescritas: modelo e opções
// só acrescentam CSS do código, nunca texto do usuário.
describe.each(CASOS)('modelo %s (%s)', (tema, _caso, opcoesPdf) => {
const marca: Marca = { id: 'm', nome: 'Marca', corPrimaria: '#C62828', fonteTitulo: 'METAL', temaPadrao: 'ESCURO', logoUrl: null, temaPdf: tema, opcoesPdf };
const base = {
  marca,
  logoDataUri: 'data:image/png;base64,AAAA',
  aluno: 'Aluno',
  titulo: 'Título',
  inicio: '2026-10-05',
  rodapePdf: 'Rodapé',
  emitidoEm: new Date('2026-10-11T19:30:00Z'),
  contato: { whatsapp: '(45) 99999-8888', redes: { instagram: 'https://www.instagram.com/exemplo', site: 'https://exemplo.example/a' } },
};

describe('PDF do treino não deixa texto virar HTML', () => {
  conferir('treino', documentoTreino as never, { ...base, inicio: '2026-10-05', fim: '2026-10-20', versao: 2, conteudo: treino, instrucoesTreino: 'Instruções globais' });
});

describe('PDF da dieta não deixa texto virar HTML', () => {
  conferir('dieta', documentoDieta as never, { ...base, versao: 1, conteudo: dieta, pesos: [{ id: 'p', data: '2026-10-01', pesoKg: 80, variacao: -1, observacao: 'Observação do peso' }] });
  conferir('dieta com lista de compras', documentoDieta as never, {
    ...base, versao: 1, conteudo: dieta, pesos: [],
    lista: { periodo: 'mes', opcoes: ['Café: opção B'], linhas: [linhaDaLista('a'), linhaDaLista('b', { semFator: true, cru: false, bruto: false, fatorCorrecao: null, fatorCoccao: null })], mostrarFatores: true },
  });
  conferir('dieta com variações e lista de compras', documentoDieta as never, {
    ...base, versao: 1, conteudo: dietaComVariacoes, pesos: [],
    lista: { periodo: 'semana', opcoes: ['Dia de carbo alto · Café: opção B'], linhas: [linhaDaLista('a')], mostrarFatores: false },
  });
});

describe('PDF da mobilidade não deixa texto virar HTML', () => {
  conferir('mobilidade', documentoMobilidade as never, { ...base, versao: 3, conteudo: mobilidade });
});

describe('PDF de cargas não deixa texto virar HTML', () => {
  const linha = { data: '2026-10-07', carga: 90, repeticoes: 6, etapas: '4+4 = 8', cargaVariavel: false, volume: { valor: 540, completo: true }, series: 5, semCarga: false, observacoes: ['Observação do aluno'] };
  conferir('cargas', documentoCargas as never, {
    ...base, aluno: 'Aluno', de: '2026-10-01', ate: '2026-10-14',
    divisoes: [{ chave: 'd', nome: 'Quarta - Pernas', exercicios: [{ chave: 'x', nome: 'Mesa flexora', linhas: [linha, { ...linha, data: '2026-10-14', carga: null, etapas: null }] }] }],
  });
});

describe('PDF da lista de compras não deixa texto virar HTML', () => {
  conferir('lista de compras', documentoListaDeCompras as never, {
    ...base, versao: 2, periodo: 'semana', opcoes: ['Café: opção B'],
    linhas: [linhaDaLista('a'), linhaDaLista('b', { semFator: true, cru: false, bruto: false, fatorCorrecao: null, fatorCoccao: null })],
  });
  const linhas = [linhaDaLista('a'), linhaDaLista('b')];
  const marcacoes = gravarAvulso(ajustarQuantidade(MARCACOES_VAZIAS, 'a', { quantidade: '1', unidade: 'pacote' }), { id: 'x', nome: 'Café', quantidade: '2', unidade: 'kg' });
  conferir('lista de compras do aluno (ajuste e avulso)', documentoListaDeCompras as never, {
    ...base, versao: 2, periodo: 'duasSemanas', opcoes: [], linhas, itensDoAluno: itensDoAluno(linhas, marcacoes),
  });
  conferir('lista de compras (prévia, sem aluno)', documentoListaDeCompras as never, {
    ...base, aluno: null, versao: null, periodo: 'mes', opcoes: [], linhas: [linhaDaLista('a')],
  });
});

const avaliacoes: AvaliacaoFisica[] = [
  { id: 'a1', data: '2026-07-01', medidas: { ...medidasVazias(), cintura: 90, bracoDireito: 35 }, observacao: 'Observação da primeira', pesoKg: 82, versao: 0, criadoEm: '2026-07-01T10:00:00Z', alteradoEm: '2026-07-01T10:00:00Z' },
  { id: 'a2', data: '2026-10-01', medidas: { ...medidasVazias(), cintura: 85.5, bracoDireito: 36.2, quadril: 100 }, observacao: 'Observação da segunda', pesoKg: 80, versao: 0, criadoEm: '2026-10-01T10:00:00Z', alteradoEm: '2026-10-01T10:00:00Z' },
];
const dadosDaAvaliacao = { ...base, avaliacoes, escolhidas: ['a1', 'a2'] };

const graficoDaAvaliacao = {
  rotulo: 'Braço direito',
  unidade: 'cm' as const,
  pontos: [{ data: '2026-07-01', valor: 35 }, { data: '2026-10-01', valor: 36.2 }],
  serieB: { rotulo: 'Braço esquerdo', pontos: [{ data: '2026-07-01', valor: 34 }, { data: '2026-10-01', valor: 34.6 }] },
};

describe('PDF da avaliação física não deixa texto virar HTML', () => {
  conferir('avaliação física', documentoAvaliacaoFisica as never, { ...dadosDaAvaliacao, grafico: undefined });
  // Com o gráfico (um `<img>` com SVG em base64): na variação com os códigos preservados as datas valem e a imagem sai.
  conferir('avaliação física com gráfico', documentoAvaliacaoFisica as never, { ...dadosDaAvaliacao, grafico: graficoDaAvaliacao });
});

/** Comprovante do contrato: texto, nome digitado, IP, aparelho e quem gerou são dado livre; a versão do aluno não leva os três últimos. */
const dadosDoContrato = {
  ...base, titulo: 'Contrato de serviços', texto: '**Cláusula 1**\nO aluno __concorda__ com os termos.', sha256: 'a'.repeat(64),
  nome: 'Maria da Silva', assinadoEm: '2026-11-26T17:03:09Z',
};
describe('PDF do contrato não deixa texto virar HTML', () => {
  conferir('contrato (equipe)', documentoContrato as never, { ...dadosDoContrato, ip: '203.0.113.7', agente: 'Mozilla/5.0', geradoPorNome: 'Treinador' });
  conferir('contrato (aluno)', documentoContrato as never, dadosDoContrato);
  conferir('contrato em PDF (sem texto)', documentoContrato as never, { ...dadosDoContrato, texto: null, ip: '203.0.113.7', agente: 'Mozilla/5.0', geradoPorNome: 'Treinador' });
});

/** Termos: o texto vem da API, mas o contato dentro dele (nome, WhatsApp, e-mail) é escrito pela equipe. */
describe('PDF dos termos não deixa texto virar HTML', () => {
  conferir('termos', documentoTermos as never, {
    ...base,
    termos: {
      versao: '2026-10-26', aceitoEm: '2026-11-28T14:00:00Z',
      documentos: [
        { id: 'TERMO_USO', titulo: 'Termo de uso', texto: '## 1. O que é\nTexto.\n\n## 8. Contato\n- **Consultoria:** Equipe\n- **WhatsApp:** (45) 99999-8888' },
        { id: 'AVISO_PRIVACIDADE', titulo: 'Aviso de privacidade', texto: '## 1. Quem cuida\nA consultoria.' },
      ],
    },
  });
});

describe('o gráfico só passa como <img> com SVG em base64 (barreira da web)', () => {
  const noCorpo = (html: string) => {
    const raiz = document.createElement('div');
    raiz.append(montarCorpo(html));
    return raiz;
  };
  const svgBase64 = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

  it('(a) <svg><script> solto é removido', () => {
    const raiz = noCorpo('<div><svg xmlns="http://www.w3.org/2000/svg"><script>window.__x = 1</script><text>x</text></svg></div>');
    expect(raiz.querySelectorAll('svg, script').length).toBe(0);
  });

  it('(b) <img> com <script> dentro do SVG em base64 continua só como <img>, sem nó executável no fragmento', () => {
    const src = svgBase64('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><text>x</text></svg>');
    const raiz = noCorpo(`<div class="grafico"><img alt="g" src="${src}" width="560" height="220"></div>`);
    expect(raiz.querySelector('img')?.getAttribute('src')).toBe(src);
    expect(raiz.querySelectorAll('script, svg, object, embed, iframe').length).toBe(0);
    expect([...raiz.querySelectorAll('*')].map((e) => e.localName)).toEqual(['div', 'img']);
    expect([...raiz.querySelectorAll('*')].flatMap((e) => e.getAttributeNames()).filter((n) => /^on/i.test(n))).toEqual([]);
  });

  it.each([
    ['img com data:text/html', '<img src="data:text/html,<script>alert(1)</script>">', 'img', 'src'],
    ['img com javascript:', '<img src="javascript:alert(1)">', 'img', 'src'],
    ['svg base64 em <a href>', `<a href="${svgBase64('<svg/>')}">x</a>`, 'a', 'href'],
    ['svg base64 em srcset', `<img srcset="${svgBase64('<svg/>')} 1x">`, 'img', 'srcset'],
    ['svg base64 em <object data>', `<object data="${svgBase64('<svg/>')}"></object>`, 'object', 'data'],
    ['svg sem base64', '<img src="data:image/svg+xml,<svg onload=alert(1)>">', 'img', 'src'],
    ['svg utf8', '<img src="data:image/svg+xml;utf8,<svg/>">', 'img', 'src'],
    ['svg com maiúsculas no tipo', `<img src="${svgBase64('<svg/>').replace('image/svg+xml', 'image/SVG+xml')}">`, 'img', 'src'],
    ['svg com base64 inválido', '<img src="data:image/svg+xml;base64,PHN2Zz4=%3Cscript%3E">', 'img', 'src'],
    ['svg base64 em poster', `<video poster="${svgBase64('<svg/>')}"></video>`, 'video', 'poster'],
  ])('(c) endereço barrado: %s', (_nome, html, seletor, atributo) => {
    const raiz = noCorpo(html);
    expect(raiz.querySelector(seletor)?.hasAttribute(atributo) ?? false).toBe(false);
    for (const e of raiz.querySelectorAll('*')) {
      for (const n of e.getAttributeNames()) expect(e.getAttribute(n) ?? '').not.toMatch(/^\s*(data:|javascript:)/i);
    }
  });

  it('(d) rótulo atacado dentro do gráfico sai escapado no SVG e a imagem atravessa a barreira intacta', () => {
    const ataqueNoRotulo = `<script>alert("x")</script> & 'y'`;
    const { corpo } = documentoAvaliacaoFisica({
      ...dadosDaAvaliacao,
      grafico: { ...graficoDaAvaliacao, rotulo: ataqueNoRotulo, serieB: { ...graficoDaAvaliacao.serieB, rotulo: `"E" <b>` } },
    });
    const src = /<img [^>]*src="(data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2})"/.exec(corpo)?.[1] as string;
    const svg = Buffer.from(src.split(',')[1], 'base64').toString('utf8');
    expect(svg).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;');
    expect(svg).toContain('&quot;E&quot; &lt;b&gt;');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('<b>');
    const raiz = noCorpo(corpo);
    expect(raiz.querySelector('img[src^="data:image/svg+xml;base64,"]')?.getAttribute('src')).toBe(src);
    expect(raiz.querySelectorAll('script, svg').length).toBe(0);
  });
});

describe('cor da marca nunca chega crua ao CSS nem ao HTML', () => {
  const cor = 'red;}</style><script>alert(1)</script>';
  const geradores: Record<string, (m: Marca) => Documento> = {
    treino: (m) => documentoTreino({ ...base, marca: m, inicio: null, fim: null, versao: 1, conteudo: treino, instrucoesTreino: null }),
    dieta: (m) => documentoDieta({ ...base, marca: m, versao: 1, conteudo: dieta, pesos: [] }),
    mobilidade: (m) => documentoMobilidade({ ...base, marca: m, versao: 1, conteudo: mobilidade }),
    cargas: (m) => documentoCargas({ ...base, marca: m, de: '2026-10-01', ate: '2026-10-14', divisoes: [] }),
    'lista de compras': (m) => documentoListaDeCompras({ ...base, marca: m, versao: 1, periodo: 'semana', opcoes: [], linhas: [] }),
    'avaliação física': (m) => documentoAvaliacaoFisica({ ...dadosDaAvaliacao, marca: m }),
  };
  for (const [nome, gerar] of Object.entries(geradores)) {
    it(`${nome}: cor fora de #RRGGBB cai no neutro`, () => {
      const d = gerar({ ...marca, corPrimaria: cor });
      expect(d.css).not.toContain('<script');
      expect(d.css).not.toContain('red;}');
      expect(d.corpo).not.toContain('<script');
      expect(d.corpo).not.toContain('red;}');
    });
    it(`${nome}: opcoesPdf atacado cai no valor do modelo e nada dele chega ao CSS ou ao HTML`, () => {
      const hostil = {
        cores: { destaque: '"><script>alert(1)</script>' },
        texto: { fonte: 'x;}body{display:none', tamanho: { toString: 'alert(1)' } },
        cabecalho: { estilo: "'><img src=x onerror=alert(1)>", logo: 0, mostrarNome: '<b>', tamanhoLogo: ['G'] },
        tabelas: { estilo: 'url(javascript:alert(1))', densidade: null },
        '"><script>alert(1)</script>': { a: 1 },
      };
      const d = gerar({ ...marca, opcoesPdf: hostil as never });
      expect(d).toEqual(gerar({ ...marca, opcoesPdf: null }));
      expect(JSON.stringify(d)).not.toContain('alert(1)');
    });
    it(`${nome}: temaPdf atacado cai em CLASSICO e nada dele chega ao CSS ou ao HTML`, () => {
      const hostil = '"><script>alert(2)</script>;}body{display:none'; // 2: o 1 é o do rodapé e do texto livre atacados, que saem escapados
      const d = gerar({ ...marca, temaPdf: hostil });
      expect(d).toEqual(gerar({ ...marca, temaPdf: 'CLASSICO' }));
      expect(JSON.stringify(d)).not.toContain('alert(2)');
    });
  }
});
});

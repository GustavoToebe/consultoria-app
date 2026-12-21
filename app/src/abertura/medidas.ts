/**
 * Abertura e carregamento do Overtraining (plano `docs/planos/carregamento-e-abertura-21-12.md`): medidas, cores, tempos
 * e regras puras. Sem `react-native` (os specs do Playwright importam este arquivo no Node). O `public/index.html` repete
 * estes números em CSS: mudou aqui, muda lá (o teste `medidas.test.ts` confere o que dá para conferir).
 */

export const COR = {
  fundo: '#0A0A0A',
  texto: '#F2F0EC',
  secundario: '#A3A09A',
  marca: '#E11D2A',
  trilho: '#262626',
  ponto: '#3A3A3A',
  apagado: '#4A4A4A',
  canto: '#4A4A4A',
  /** Colares da barra das Anilhas. */
  colar: '#5A5A5A',
  /** Luz do Brilho (opacidades 0 → .6 → 0) e o "Tentar de novo" pressionado. */
  branco: '#FFFFFF',
  blocoCinza: 'rgba(255,255,255,0.035)',
  blocoCinzaBorda: 'rgba(255,255,255,0.07)',
  blocoVermelho: 'rgba(225,29,42,0.12)',
  blocoVermelhoBorda: 'rgba(225,29,42,0.35)',
} as const;

/**
 * As três barras da abertura nativa do Android, em dp: 126×24, espaço 17, raio 5 (altura total 106). Sem salto, a tela JS
 * usa exatamente estes números no centro da janela.
 */
export const BARRAS = { largura: 126, altura: 24, espaco: 17, raio: 5 } as const;
export const ALTURA_DO_SIMBOLO = BARRAS.altura * 3 + BARRAS.espaco * 2; // 106

/** Fim da abertura e carregamento: o símbolo encolhe (≈ 0,44×, 56 px de largura) e sobe 46 px. */
export const SIMBOLO_FINAL = { escala: 0.44, subida: 46 } as const;

export const NOME = { tamanho: 22, espacamentoEm: 0.28, espacamentoInicialEm: 0.7, barraLargura: 14, barraAltura: 4, barraEspaco: 3 } as const;

export const GRADE = { passo: 96, cruz: 9, linha: 'rgba(255,255,255,.035)', cruzCor: 'rgba(255,255,255,.22)' } as const;
export const CANTO = { tamanho: 16, margem: 16 } as const;
export const BRILHO = { cor: 'rgba(225,29,42,.18)', raioX: 0.8, raioY: 0.32, fimEm: 0.75 } as const;
export const BLOCO = { largura: 96, altura: 26, raio: 7, passo: 64, margemLateral: 28, ciclo: 2400, atraso: 400 } as const;

/** Carregamento: posições relativas ao centro da janela (cx, cy), iguais ao fim da abertura. */
export const CARREGAMENTO = {
  /** Centro do símbolo pequeno, acima do centro. */
  simboloAcima: SIMBOLO_FINAL.subida,
  /** Centro do nome, abaixo do centro. */
  nomeAbaixo: 9,
  /** Quanto o conjunto sobe quando entra a mensagem de demora. */
  subidaDaDemora: 52,
} as const;

export const TEMPO = {
  /** Abertura completa no app (sem a saída). */
  aberturaMs: 800,
  /** Saída: fade + zoom leve. */
  saidaMs: 220,
  saidaZoom: 1.03,
  /** Pronto antes do fim: a animação acelera e termina em no mínimo isto. */
  aceleradaMs: 300,
  /** Passou disto, aparece "Está demorando mais que o normal.". */
  demoraMs: 8000,
  /** Só no HTML: quanto o bundle pode levar antes de as barras viram a tela de carregamento. */
  htmlParaCarregamentoMs: 1500,
} as const;

export const TEXTOS = {
  carregando: 'Carregando…',
  demora: 'Está demorando mais que o normal.',
  demoraAjuda: 'Confira sua internet e tente de novo.',
  semConexao: 'Sem conexão.',
  tentarDeNovo: 'Tentar de novo',
  frases: ['Aquecendo…', 'Ajustando a carga…', 'Contando as séries…', 'Quase lá…'],
  frasesTrocaMs: 2000,
} as const;

export const VARIACOES_DE_CARREGAMENTO = ['base', 'anilhas', 'batimento', 'frases', 'contador'] as const;
export const VARIACOES_DE_ABERTURA = ['pulso', 'empilhar', 'desenhar', 'brilho', 'pulsar'] as const;
export type VariacaoDeCarregamento = (typeof VARIACOES_DE_CARREGAMENTO)[number];
export type VariacaoDeAbertura = (typeof VARIACOES_DE_ABERTURA)[number];

/** Última variação sorteada (não é dado do aluno): `localStorage` na web, AsyncStorage no celular. Valor = índice. */
export const CHAVE_ULTIMO_CARREGAMENTO = 'treinos:carregamento:ultimo';
export const CHAVE_ULTIMA_ABERTURA = 'treinos:abertura:ultima';
/** Quando existe (valor "1"), o app abre sem a animação: só os testes de tela usam, para não ganhar 1 s em cada abertura. */
export const CHAVE_SEM_ABERTURA = 'treinos:semAbertura';

/** Sorteia um índice de `0..total-1` diferente do anterior (`null` = sem anterior). `aleatorio` entra só nos testes. */
export function sortearSemRepetir(total: number, anterior: number | null, aleatorio: () => number = Math.random): number {
  if (total <= 1) return 0;
  const candidatos = anterior !== null && anterior >= 0 && anterior < total ? total - 1 : total;
  let indice = Math.min(candidatos - 1, Math.floor(aleatorio() * candidatos));
  if (anterior !== null && anterior >= 0 && anterior < total && indice >= anterior) indice += 1;
  return indice;
}

/** Lê o índice guardado; qualquer coisa fora de `0..total-1` vira `null`. */
export function lerIndiceGuardado(texto: string | null | undefined, total: number): number | null {
  if (texto == null || !/^\d+$/.test(texto)) return null;
  const n = Number(texto);
  return n < total ? n : null;
}

/** Grade centrada: as linhas passam pelo centro da janela (no 390×844 ficam em x = 3 + 96k e y = 38 + 96k). */
export function posicoesDaGrade(largura: number, altura: number): { xs: number[]; ys: number[] } {
  const passo = GRADE.passo;
  const volta = (tamanho: number) => {
    const centro = tamanho / 2;
    const inicio = centro - passo * Math.floor(centro / passo);
    const lista: number[] = [];
    for (let v = inicio; v <= tamanho; v += passo) lista.push(v);
    return lista;
  };
  return { xs: volta(largura), ys: volta(altura) };
}

export type Retangulo = { x: number; y: number; largura: number; altura: number };
export type BlocoDeCanto = Retangulo & { tom: 'cinza' | 'vermelho'; atraso: number };

/**
 * Onde cada parte do conteúdo pode ficar (no pior estado: com a mensagem de demora e o botão), para os blocos nunca
 * encostarem. Medidas em px, relativas ao centro (cx, cy) da janela.
 */
export function retangulosDoConteudo(largura: number, altura: number): Retangulo[] {
  const cx = largura / 2;
  const cy = altura / 2;
  const sobe = CARREGAMENTO.subidaDaDemora;
  const nome = CARREGAMENTO.nomeAbaixo; // centro do nome, relativo a cy
  const caixa = (meiaLargura: number, de: number, ate: number): Retangulo => {
    const meia = Math.min(meiaLargura, (largura - 32) / 2);
    return { x: cx - meia, y: cy + de, largura: 2 * meia, altura: ate - de };
  };
  const simbolo = CARREGAMENTO.simboloAcima;
  // Abaixo do nome: a variação (a mais alta é a barra com anilhas, 56 px) e o "Carregando…" (+28).
  const abaixoDoNome = nome + 11 + 28;
  // Mensagem de demora: texto (47 px) a 28 px do nome, depois o botão (48 px) a 28 px do texto.
  const texto = nome + 11 - sobe + 28;
  const botao = texto + 47 + 28;
  return [
    caixa(28, -simbolo - 24, -simbolo + 24), // símbolo pequeno (56 px de largura)
    caixa(125, nome - 11, nome + 11), // nome (~240 px)
    caixa(110, abaixoDoNome, abaixoDoNome + 56), // variação (a mais larga e alta: barra com anilhas, 220×56)
    caixa(42, abaixoDoNome + 56 + 28, abaixoDoNome + 56 + 28 + 18), // "Carregando…" abaixo da barra com anilhas
    caixa(28, -simbolo - 24 - sobe, -simbolo + 24 - sobe), // o mesmo, com a mensagem de demora
    caixa(125, nome - 11 - sobe, nome + 11 - sobe),
    caixa(165, texto, texto + 47), // "Está demorando mais que o normal." e a ajuda
    caixa(100, botao, botao + 48), // "Tentar de novo"
  ];
}

function seCruzam(a: Retangulo, b: Retangulo, folga: number): boolean {
  return a.x < b.x + b.largura + folga && b.x < a.x + a.largura + folga && a.y < b.y + b.altura + folga && b.y < a.y + a.altura + folga;
}

/**
 * Os seis blocos decorativos: três (cinza, vermelho, cinza) no alto à direita e três embaixo à esquerda, presos às
 * laterais da janela. Bloco que encostaria no conteúdo (janela muito baixa) não é desenhado.
 */
export function blocosDeCanto(largura: number, altura: number, folga = 12): BlocoDeCanto[] {
  const { largura: w, altura: h, passo, margemLateral } = BLOCO;
  const tons = ['cinza', 'vermelho', 'cinza'] as const;
  // Âncoras relativas ao centro da janela (no 390×844 dão y 150 e 560, como na prévia). Em proporção da altura, a janela
  // mais baixa encostaria a pilha da esquerda no botão "Tentar de novo".
  const topo = Math.max(24, Math.round(altura / 2 - 272));
  const primeiroDeBaixo = Math.round(altura / 2 + 138);
  const baseDoUltimo = primeiroDeBaixo + 2 * passo + h;
  const todos: BlocoDeCanto[] = [];
  tons.forEach((tom, i) => {
    todos.push({ x: largura - margemLateral - w, y: topo + i * passo, largura: w, altura: h, tom, atraso: i * BLOCO.atraso });
  });
  tons.forEach((tom, i) => {
    todos.push({ x: margemLateral, y: baseDoUltimo - h - (2 - i) * passo, largura: w, altura: h, tom, atraso: i * BLOCO.atraso });
  });
  const conteudo = retangulosDoConteudo(largura, altura);
  return todos.filter((b) => !conteudo.some((c) => seCruzam(b, c, folga)) && b.y >= 0 && b.y + b.altura <= altura);
}

import type { AlertaDoPost, DadosDoPost, GeracaoDoPost, PaginaDoPost, Post } from '../api/posts';
import { NOME_DO_AGENTE } from './agente';
import { CAMPOS_DO_TIPO, contagemDePaginas, escritoNaPagina, rascunhoDe, type PostEmEdicao } from './post';

/** O post escrito com o Over: o pedido, o andamento página a página e o que conferir antes de baixar. Sem tela aqui. */

// ---- Pedido ----

/** Páginas sugeridas a quem começa de um post de uma página só: gerar é para carrossel. */
export const PAGINAS_DO_CARROSSEL = 6;

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** "Sem ideia?": perguntas fixas, sem chamada à IA e sem crédito. A última diz para quem. */
export const PERGUNTAS_SEM_IDEIA = [
  { pergunta: 'Sobre o quê?', opcoes: ['Rotina de treino', 'Alimentação no dia a dia', 'Organização da semana', 'Meu atendimento'] },
  { pergunta: 'De que jeito?', opcoes: ['Erros comuns', 'Passo a passo', 'Mito x Realidade', 'Perguntas e respostas'] },
  { pergunta: 'Para quem?', opcoes: ['Quem está começando', 'Quem parou e quer voltar', 'Quem já treina', 'Meus alunos'] },
] as const;

/** A ideia montada com o que já foi respondido, na ordem das perguntas; vazia sem nenhuma resposta. */
export function ideiaDasRespostas([assunto, jeito, publico]: readonly (string | null)[]): string {
  const tema = jeito && assunto ? `${jeito} sobre ${minuscula(assunto)}` : jeito ?? assunto ?? 'Um post';
  if (!assunto && !jeito && !publico) return '';
  return `${tema}${publico ? `${tema === 'Um post' ? '' : ','} para ${minuscula(publico)}` : ''}.`;
}

/** O nome do post que ainda não tinha um: a primeira frase da ideia, cortada numa palavra inteira. */
export function nomeDaIdeia(ideia: string): string {
  const frase = ideia.trim().split(/[\n.!?]/)[0].trim();
  if (frase.length <= NOME_CURTO) return frase;
  const corte = frase.slice(0, NOME_CURTO + 1);
  return corte.slice(0, corte.lastIndexOf(' ') > 0 ? corte.lastIndexOf(' ') : NOME_CURTO).trim();
}
const NOME_CURTO = 60;

export const temTexto = (d: DadosDoPost): boolean => !!d.legenda?.trim() || d.documento.paginas.some((p) => escritoNaPagina(p) !== '');

// ---- Andamento ----

export const escrevendo = (g: GeracaoDoPost | null | undefined): g is GeracaoDoPost => g?.situacao === 'GERANDO';

/** Sem a palavra "pronta": a contagem vai na barra. */
export const textoDoAndamento = (g: GeracaoDoPost): string =>
  g.prontas >= g.paginas ? 'Escrevendo a legenda' : `Escrevendo a página ${g.prontas + 1} de ${g.paginas}`;

/**
 * O rascunho depois de uma leitura do servidor durante a escrita. Enquanto nenhuma página ficou pronta, o documento de lá ainda é o
 * de antes. No post inteiro vale tudo o que veio (também quando falha: o servidor já o devolveu ao que era). Ao refazer uma
 * página, só ela é trocada: o que a pessoa mudou nas outras continua.
 */
export function comOQueChegou(rascunho: PostEmEdicao, post: Post): PostEmEdicao {
  const g = post.geracao;
  if (!g || (g.situacao === 'GERANDO' && g.prontas === 0)) return rascunho;
  const doServidor = rascunhoDe(post);
  if (g.pagina === null) return doServidor;
  const { pagina } = g;
  return { ...rascunho, documento: { ...rascunho.documento, paginas: rascunho.documento.paginas.map((p, i) => (i === pagina ? doServidor.documento.paginas[i] ?? p : p)) } };
}

const gastou = (creditos: number | null) => (creditos === null ? '' : creditos === 1 ? ' Gastou 1 crédito.' : ` Gastou ${creditos} créditos.`);
export const textoDoPronto = (g: GeracaoDoPost): string =>
  `${g.pagina === null ? `Post pronto, com ${contagemDePaginas(g.prontas)}.` : `Página ${g.pagina + 1} refeita.`}${gastou(g.creditos)}`;

/** O que dizer quando não deu certo; a mensagem do servidor já diz que nada foi cobrado. */
export const tituloDaFalha = (g: GeracaoDoPost): string => {
  const oQue = g.pagina === null ? 'o post' : `a página ${g.pagina + 1}`;
  return g.situacao === 'RECUSADA' ? `O ${NOME_DO_AGENTE} não escreve sobre isso` : `O ${NOME_DO_AGENTE} não terminou de escrever ${oQue}`;
};

// ---- Revisão ----

/** Um texto que sai no post. `campo` é o nome que a API usa (`RevisaoDoPost.campos`). */
export interface TextoDoPost { pagina: number | null; campo: string; nome: string; valor: string }

const LADOS = ['primeira', 'segunda'];

function textosDaPagina(p: PaginaDoPost, pagina: number): TextoDoPost[] {
  const de = (campo: string, nome: string, valor: string): TextoDoPost => ({ pagina, campo, nome, valor });
  return [
    ...CAMPOS_DO_TIPO[p.tipo].flatMap((campo) => {
      if (campo === 'titulo') return [de('titulo', 'Título', p.titulo)];
      if (campo === 'texto') return [de('texto', 'Texto', p.texto)];
      if (campo === 'itens') return p.itens.map((v, i) => de(`itens[${i}]`, `Item ${i + 1}`, v));
      return p.colunas.flatMap((c, lado) => [
        de(`colunas[${lado}].titulo`, `Título da ${LADOS[lado]} coluna`, c.titulo),
        ...c.itens.map((v, i) => de(`colunas[${lado}].itens[${i}]`, `Item ${i + 1} da ${LADOS[lado]} coluna`, v)),
      ]);
    }),
    de('textoAlternativo', 'Texto alternativo', p.textoAlternativo),
  ];
}

/** Tudo o que a pessoa confere, na ordem em que sai: páginas, legenda e hashtags. Campo vazio fica de fora. */
export const textosDoPost = (d: DadosDoPost): TextoDoPost[] => [
  ...d.documento.paginas.flatMap(textosDaPagina),
  { pagina: null, campo: 'legenda', nome: 'Legenda', valor: d.legenda ?? '' },
  ...d.documento.hashtags.map((valor, i) => ({ pagina: null, campo: `hashtags[${i}]`, nome: `Hashtag ${i + 1}`, valor })),
].filter((t) => t.valor.trim() !== '');

const doTexto = (t: { pagina: number | null; campo: string }) => (a: { pagina: number | null; campo: string }) => a.pagina === t.pagina && a.campo === t.campo;

export const alertasDoTexto = (t: TextoDoPost, alertas: readonly AlertaDoPost[]): AlertaDoPost[] => alertas.filter(doTexto(t));

/** Os números sem fonte que ainda estão na tela, com o nome do campo. O servidor olhou o texto salvo: campo editado depois sai daqui. */
export function numerosSemFonte(rascunho: DadosDoPost, salvo: Pick<Post, 'alertas'> & DadosDoPost): (AlertaDoPost & { nome: string })[] {
  const antes = textosDoPost(salvo);
  const agora = textosDoPost(rascunho);
  return salvo.alertas.filter((a) => a.bloqueia).flatMap((a) => {
    const texto = agora.find(doTexto(a));
    return texto && texto.valor === antes.find(doTexto(a))?.valor ? [{ ...a, nome: texto.nome }] : [];
  });
}

export const textoDoNumero = (a: { nome: string; trecho: string }): string => `${a.nome}: “${a.trecho}” é um número sem fonte. Edite ou tire para poder baixar.`;
export const quantosNumeros = (n: number): string => (n === 1 ? '1 número sem fonte' : `${n} números sem fonte`);

/** O texto em pedaços, com o alerta de cada trecho destacado. Os alertas vêm na ordem em que aparecem, por tipo. */
export function comDestaques(valor: string, alertas: readonly AlertaDoPost[]): { texto: string; alerta: AlertaDoPost | null }[] {
  const marcas: { de: number; ate: number; alerta: AlertaDoPost }[] = [];
  const desde = { NUMERO: 0, SAUDE: 0 };
  for (const alerta of alertas) {
    const vizinho = alerta.tipo === 'NUMERO' ? /\d/ : /\p{L}/u;
    let de = valor.indexOf(alerta.trecho, desde[alerta.tipo]);
    // "3" não é o "3" de "13": o servidor já deixou aquele de fora.
    while (de >= 0 && (vizinho.test(valor[de - 1] ?? '') || vizinho.test(valor[de + alerta.trecho.length] ?? ''))) de = valor.indexOf(alerta.trecho, de + 1);
    if (de < 0) continue;
    const ate = de + alerta.trecho.length;
    desde[alerta.tipo] = ate;
    marcas.push({ de, ate, alerta });
  }
  marcas.sort((a, b) => a.de - b.de);
  const pedacos: { texto: string; alerta: AlertaDoPost | null }[] = [];
  let lido = 0;
  for (const m of marcas) {
    if (m.de < lido) continue;
    if (m.de > lido) pedacos.push({ texto: valor.slice(lido, m.de), alerta: null });
    pedacos.push({ texto: valor.slice(m.de, m.ate), alerta: m.alerta });
    lido = m.ate;
  }
  if (lido < valor.length) pedacos.push({ texto: valor.slice(lido), alerta: null });
  return pedacos;
}


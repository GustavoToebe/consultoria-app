import type { ComoEuTrabalho, PerguntaRapida, SecaoDoMetodo, SugestaoDoAgente, SugestoesDoAgente, TextoDaSecao } from '../api/tipos';
import { plural } from './formatos';
import { semAcento } from './telas';

/**
 * "Como eu trabalho" do Over (A3 de `docs/planos/over-do-treinador-24-12.md`): um combinado por linha, em seções. As regras
 * são as da API (`api/.../agente/identidade/MemoriaDoAgente`), conferidas aqui só para dizer o problema antes de enviar.
 */
export const TITULOS_DAS_SECOES: Readonly<Record<SecaoDoMetodo, string>> = {
  DIVISAO: 'Divisão de treino', VOLUME: 'Volume e séries', DESCANSO: 'Descanso', TECNICAS: 'Técnicas', EXERCICIOS: 'Exercícios preferidos e evitados',
  DIETA: 'Dieta', JEITO_DE_FALAR: 'Jeito de falar com o aluno', OUTROS: 'Outros', POSTS: 'Nos meus posts',
};
/** Onde um combinado da conversa pode ir: "Nos meus posts" só vale na escrita de post. */
export const OPCOES_DE_SECAO = (Object.keys(TITULOS_DAS_SECOES) as SecaoDoMetodo[]).filter((s) => s !== 'POSTS').map((valor) => ({ valor, rotulo: TITULOS_DAS_SECOES[valor] }));

export const TEXTO_MAXIMO_DO_COMBINADO = 240;

/** As linhas que a API guarda: sem linha em branco, espaço sobrando nem repetida (acento e maiúscula não contam). */
export function linhasDoTexto(texto: string): string[] {
  const vistas = new Set<string>();
  return texto.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => {
    const chave = semAcento(l);
    if (!l || vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}

export const combinadosDaSecao = (s: Pick<TextoDaSecao, 'texto'>): number => linhasDoTexto(s.texto).length;
/** "12 de 100 combinados". */
export const usoDosCombinados = (m: Pick<ComoEuTrabalho, 'total' | 'maximo'>): string => `${m.total} de ${m.maximo} combinados`;

/** O começo da linha entre aspas: o campo não numera as linhas, e "Linha 3" sozinho não diz qual é. */
const comTrecho = (n: number, linha: string | undefined) => (linha ? `Linha ${n} (“${linha.length > 40 ? `${linha.slice(0, 40).trimEnd()}…` : linha}”)` : `Linha ${n}`);
/** "Linha 2: não escreva…" da API, com o começo da linha 2 do texto enviado. */
export const erroComALinha = (mensagem: string, enviado: string): string =>
  mensagem.replace(/^Linha (\d+)(?=:)/, (_t, n: string) => comTrecho(Number(n), linhasDoTexto(enviado)[Number(n) - 1]));

/** Por que a seção não pode ser salva; nulo = pode. O teto só barra quem aumenta a seção, como na API. */
export function erroDaSecao(texto: string, salva: Pick<TextoDaSecao, 'texto'>, m: Pick<ComoEuTrabalho, 'total' | 'maximo'>): string | null {
  const linhas = linhasDoTexto(texto);
  const longa = linhas.findIndex((l) => l.length > TEXTO_MAXIMO_DO_COMBINADO);
  if (longa >= 0) return `${comTrecho(longa + 1, linhas[longa])}: use até ${TEXTO_MAXIMO_DO_COMBINADO} caracteres (tem ${linhas[longa].length}).`;
  const antes = combinadosDaSecao(salva);
  const sobra = m.total - antes + linhas.length - m.maximo;
  return sobra > 0 && linhas.length > antes ? `Cabem ${m.maximo} combinados na consultoria. Tire ${plural(sobra, 'linha', 'linhas')} para salvar.` : null;
}

export function erroDoCombinado(texto: string): string | null {
  const t = texto.trim();
  if (!t) return 'Escreva o combinado.';
  return t.length > TEXTO_MAXIMO_DO_COMBINADO ? `Use até ${TEXTO_MAXIMO_DO_COMBINADO} caracteres (o texto tem ${t.length}).` : null;
}
/** A recusa da API ao guardar um combinado fora da tela da seção: no teto, diz onde abrir espaço. */
export const recusaDoCombinado = (codigo: string | null | undefined, mensagem: string): string =>
  (codigo === 'AGENTE_PREFERENCIAS_LIMITE' ? 'A consultoria chegou ao limite de combinados. Tire algum em Como eu trabalho para guardar este.' : mensagem);

/** Os dois textos num só, o do servidor primeiro: a seção mudou enquanto a pessoa escrevia. */
export const juntarTextos = (doServidor: string, meu: string): string => linhasDoTexto(`${doServidor}\n${meu}`).join('\n');

/** O que a tela tem depois de salvar uma seção, sem reler as outras. */
export function comSecao(m: ComoEuTrabalho, nova: TextoDaSecao): ComoEuTrabalho {
  const secoes = m.secoes.map((s) => (s.secao === nova.secao ? nova : s));
  return { ...m, secoes, total: secoes.reduce((n, s) => n + combinadosDaSecao(s), 0) };
}

/** O Começo rápido só pergunta o que ainda não tem resposta guardada, em qualquer seção. */
export function perguntasQueFaltam(m: Pick<ComoEuTrabalho, 'secoes' | 'comecoRapido'>): PerguntaRapida[] {
  const guardados = new Set(m.secoes.flatMap((s) => linhasDoTexto(s.texto)).map(semAcento));
  return m.comecoRapido.filter((p) => !p.opcoes.some((o) => guardados.has(semAcento(o))));
}

/** O exemplo do campo vazio: as duas primeiras respostas prontas daquela seção, uma por linha. */
export function exemploDaSecao(m: Pick<ComoEuTrabalho, 'comecoRapido'>, secao: SecaoDoMetodo): string {
  const opcoes = m.comecoRapido.find((p) => p.secao === secao)?.opcoes.slice(0, 2);
  return opcoes?.length ? `Ex.: ${opcoes.join('\n')}` : 'Escreva um combinado por linha';
}

/** "Combinados que ajudam": a resposta do meio de três perguntas do Começo rápido; a seção sem pergunta fica de fora. */
export const combinadosDeExemplo = (perguntas: readonly PerguntaRapida[]): string[] =>
  (['VOLUME', 'DESCANSO', 'DIETA'] as const).flatMap((secao) => {
    const opcoes = perguntas.filter((p) => p.secao === secao).at(-1)?.opcoes ?? [];
    return opcoes.slice(Math.floor((opcoes.length - 1) / 2)).slice(0, 1);
  });

/** A situação das sugestões no cartão do topo. */
export const quantasSugestoes = (s: SugestoesDoAgente): string =>
  (!s.ativas ? 'Desligado' : s.itens.length ? plural(s.itens.length, 'sugestão', 'sugestões') : 'Nada novo');

/** O cartão de "Como aparece": fixo e fictício. */
export const SUGESTAO_DE_EXEMPLO: SugestaoDoAgente = { id: 'exemplo', secao: 'DESCANSO', texto: 'Descanso de 90 segundos entre as séries.', motivo: 'Visto em 14 de 18 alunos', origem: 'PLANOS' };

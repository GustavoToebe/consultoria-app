import type { Atualizacao, AtualizacaoDaLista, FatoDeAtencao, PontoDaLista } from '../api/tipos';
import { dataEmBrasilia, hojeEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';
import { todasAsPerguntas } from './atualizacaoQuestionario';
import { dataParaTela, numeroParaTela, SEM_DADO } from './formatos';
import { ehTipoDeRegra, legendaDaRegra, rotuloDaPergunta, TIPOS_DE_REGRA } from './regrasDeAtencao';
import { itensDaResposta } from './respostasAtualizacao';
import { pesoComCasas } from './variacaoDoPeso';

/**
 * "Pontos de atenção" (R4 de `docs/planos/regras-de-atencao.md` e `docs/planos/atualizacoes-pontos-de-atencao.md`): os fatos que
 * o servidor gravou no envio, um por linha no detalhe e como chip na lista, sempre com o mesmo texto (`textoDoPonto`). Só
 * mostra: nunca reavalia a regra. O rótulo é o da pergunta na versão do questionário da própria atualização, e valor e regra
 * vêm do fato gravado (`valorObservado`, `limiteVigente`). A comparação com a anterior ("7 → 4") fica no "O que mudou". Tipo
 * que esta versão do app não conhece fica fora (não quebra). Pura.
 */

const ROTULO_DIAS_COM_TREINO = 'Dias com treino registrado';

/**
 * O texto de um ponto de atenção, o mesmo na lista (chip), no detalhe (a linha do bloco) e em qualquer outro lugar que diga
 * o ponto: rótulo, valor e a regra. Sai só do fato gravado no envio e do rótulo da pergunta na versão respondida (`rotuloDaPergunta`,
 * nulo sem pergunta ou fora da versão), nunca reavalia. "Dias com treino registrado: 0", "Sono: 4", "Sono: caiu 3 pontos",
 * "Sentiu dores: Sim", "Peso em jejum: mudou −2,0 kg", "Quer trocar: item marcado". O aviso no celular (`ATUALIZACAO_ATENCAO`)
 * não usa: o texto do push é fixo e nunca leva o ponto (decisão do Gustavo, 27/11).
 */
export interface TextoDoPonto {
  rotulo: string;
  /** Nulo quando o fato não traz o número (nota sem observado): o texto fica só no rótulo. */
  valor: string | null;
  /** `rotulo: valor` (ou só o rótulo). */
  texto: string;
  /** "Regra: 3 dias com treino ou menos, contados no envio", com o limite gravado no envio. */
  regra: string;
}

export function textoDoPonto(f: Pick<FatoDeAtencao, 'tipo' | 'limiteVigente' | 'valorObservado'>, rotuloDaPergunta: string | null | undefined): TextoDoPonto {
  const daPergunta = rotuloDaPergunta?.trim() || null;
  const rotulo = f.tipo === 'POUCOS_TREINOS' ? ROTULO_DIAS_COM_TREINO : daPergunta ?? (f.tipo === 'PESO_MUDOU' ? 'Peso' : 'Pergunta');
  const v = numero(f.valorObservado);
  let valor: string | null = null;
  switch (f.tipo) {
    case 'NOTA_ABAIXO': valor = v === null ? null : numeroParaTela(v, 1); break;
    case 'NOTA_CAIU': valor = v === null ? null : `caiu ${numeroParaTela(Math.abs(v), 1)} ${Math.abs(v) === 1 ? 'ponto' : 'pontos'}`; break;
    case 'SIM': valor = 'Sim'; break;
    case 'PESO_MUDOU': valor = v === null ? null : `mudou ${v > 0 ? '+' : v < 0 ? '−' : ''}${pesoComCasas(Math.abs(v))} kg`; break;
    case 'POUCOS_TREINOS': valor = v === null ? null : numeroParaTela(v, 0); break;
    case 'ITEM_MARCADO': valor = 'item marcado'; break;
    default: valor = null;
  }
  return { rotulo, valor, texto: valor === null ? rotulo : `${rotulo}: ${valor}`, regra: legendaDaRegra(f.tipo, numero(f.limiteVigente), daPergunta ?? rotulo) };
}

/** Uma linha do bloco de atenção do detalhe: um fato, com o texto canônico e, no item marcado, os nomes da resposta. */
export interface PontoDeAtencao extends TextoDoPonto {
  /** Chave estável para a lista na tela. */
  id: string;
  tipo: FatoDeAtencao['tipo'];
  /** Os itens marcados (ITEM_MARCADO), da resposta ou da API; nulo nos outros tipos. */
  itens: string | null;
}

type ComAtencao = Pick<Atualizacao, 'modelo' | 'respostas' | 'atencao'>;

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** "1 ponto de atenção" ou "N pontos de atenção" (cabeça do bloco); nulo com 0, nulo ou ausente. */
export function textoDosPontos(n: number | null | undefined): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 1) return null;
  return n === 1 ? '1 ponto de atenção' : `${n} pontos de atenção`;
}

/**
 * Os pontos de atenção da atualização, um por fato, na ordem: perguntas na ordem do questionário, depois os fatos de pergunta
 * que não está nesta versão, depois os dias com treino e o peso por último (a mesma ordem que a API usa na lista,
 * `AtualizacaoService.pontosDaLinha`).
 */
export function pontosDeAtencao(atual: ComAtencao): PontoDeAtencao[] {
  const fatos = (atual.atencao ?? []).filter((f) => ehTipoDeRegra(f.tipo));
  if (!fatos.length) return [];
  const perguntas = atual.modelo ? todasAsPerguntas(atual.modelo) : [];
  const posicao = new Map(perguntas.map((p, i) => [p.id, i]));
  const porId = new Map(perguntas.map((p) => [p.id, p]));
  const grupoDo = (f: FatoDeAtencao) => {
    if (f.tipo === 'POUCOS_TREINOS') return 2;
    if (f.tipo === 'PESO_MUDOU') return 3;
    return f.perguntaId && posicao.has(f.perguntaId) ? 0 : 1;
  };
  const itensDo = (f: FatoDeAtencao) => {
    if (f.tipo !== 'ITEM_MARCADO') return null;
    const daResposta = itensDaResposta(f.perguntaId ? atual.respostas?.[f.perguntaId] : undefined).map((i) => i.nome?.trim() ?? '').filter(Boolean);
    const nomes = daResposta.length ? daResposta : (f.itensMarcados ?? []).map((n) => n.trim()).filter(Boolean);
    return nomes.length ? nomes.join(', ') : null;
  };
  return fatos
    .map((f, i) => ({ f, i }))
    .sort((a, b) => grupoDo(a.f) - grupoDo(b.f)
      || (posicao.get(a.f.perguntaId ?? '') ?? 0) - (posicao.get(b.f.perguntaId ?? '') ?? 0)
      || TIPOS_DE_REGRA.indexOf(a.f.tipo) - TIPOS_DE_REGRA.indexOf(b.f.tipo)
      || a.i - b.i)
    .map(({ f, i }) => {
      const p = f.perguntaId ? porId.get(f.perguntaId) : undefined;
      return { ...textoDoPonto(f, p ? rotuloDaPergunta(p) : null), id: `${f.tipo}:${f.perguntaId ?? ''}:${i}`, tipo: f.tipo, itens: itensDo(f) };
    });
}

/** O ponto "Poucos dias com treino" da linha, ou nulo: na lista ele pinta o chip de treino (`chipsDaAtualizacao`), não ganha outro. */
export const pontoDePoucosTreinos = (pontos: readonly PontoDaLista[] | null | undefined): PontoDaLista | null =>
  pontos?.find((p) => p.tipo === 'POUCOS_TREINOS') ?? null;

/**
 * Os chips de atenção da linha da lista: os textos dos 2 primeiros pontos (a ordem da API, a mesma do detalhe) e quantos sobram
 * ("+N"), sem o de poucos treinos, que é o chip de treino em âmbar.
 */
export function chipsDosPontos(pontos: readonly PontoDaLista[] | null | undefined, maximo = 2): { textos: string[]; mais: number } {
  const conhecidos = (pontos ?? []).filter((p) => ehTipoDeRegra(p.tipo) && p.tipo !== 'POUCOS_TREINOS');
  return { textos: conhecidos.slice(0, maximo).map((p) => textoDoPonto(p, p.rotulo).texto), mais: Math.max(0, conhecidos.length - maximo) };
}

/**
 * A linha suave da lista, embaixo do nome: "Enviada em 10/12 · há 4 dias · Pasta 01/12–15/12" (sem envio, "Data: 15/12"),
 * com a data completa do envio na dica. Dias de Brasília. `pastaAnterior` acrescenta "Plano anterior".
 */
export function linhaDaAtualizacao(
  a: Pick<AtualizacaoDaLista, 'dataAtualizacao' | 'enviadaEm' | 'inicioDaPasta' | 'fimDaPasta' | 'pastaAnterior'>,
  agora: Date = new Date(),
): { texto: string; dica: string | null } {
  const hoje = hojeEmBrasilia(agora);
  const partes: string[] = [];
  let dica: string | null = null;
  if (a.enviadaEm) {
    const dia = dataEmBrasilia(a.enviadaEm);
    const d = Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);
    partes.push(`Enviada em ${dataSemAnoCorrente(dia, hoje)}`, d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`);
    dica = `Enviada em ${dataParaTela(dia)} às ${horaEmBrasilia(a.enviadaEm)}`;
  } else {
    partes.push(`Data: ${dataSemAnoCorrente(a.dataAtualizacao, hoje)}`);
  }
  if (a.inicioDaPasta || a.fimDaPasta) {
    const ponta = (iso: string | null | undefined) => (iso ? dataSemAnoCorrente(iso, hoje) : SEM_DADO);
    partes.push(`Pasta ${ponta(a.inicioDaPasta)}–${ponta(a.fimDaPasta)}`);
  }
  if (a.pastaAnterior) partes.push('Plano anterior');
  return { texto: partes.join(' · '), dica };
}

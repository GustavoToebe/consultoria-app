import { type ConteudoMobilidade, type ItemMobilidade, OBSERVACAO_DO_ITEM_MAXIMO, type SecaoMobilidade } from './mobilidade';
import { novoUid } from './uid';
import { videoValido } from './video';

/**
 * Colar mobilidade (11/12, o "Colar treino" da mobilidade): transforma o texto copiado de um PDF, Google Docs ou Word em
 * seções e itens do editor de mobilidade. Função pura (sem rede, sem tela); o texto nunca sai do aparelho.
 *
 * O que reconhece (ver os testes):
 * - seção: linha sem prescrição que termina em ":", em MAIÚSCULAS, com `#`, ou que começa por "Dia", "Treino", "Bloco",
 *   dia da semana, "Aquecimento", "Mobilidade…", "Ativação…", "Alongamentos"… (numerada ou não). Duas seguidas sem item
 *   entre elas viram uma só ("Dia A · Aquecimento");
 * - item: nome e prescrição na mesma linha ("Gato-camelo – 2x10", "Alongamento de posterior 3x30s", "Rotação torácica: 10
 *   repetições cada lado") ou a prescrição sozinha na linha de baixo; sem prescrição, o item entra com ela vazia;
 * - vídeo: link http(s) na linha do item ou na seguinte. Só o link https do YouTube (a regra do editor, `videoValido`) vira o
 *   vídeo; outro link fica de fora com aviso (no campo, travaria o salvar);
 * - observação: linha "Obs:" (ou "Dica:", "Nota:") vai para o item de cima.
 *
 * A mobilidade não tem biblioteca (o item não tem vínculo): o nome entra como está no texto. Nada é inventado: prescrição só
 * a escrita; o que não se entende vira aviso ou linha ignorada. Os limites são os da API (`ConteudoMobilidade.java`).
 */

export interface LeituraDaMobilidade {
  secoes: SecaoMobilidade[];
  resumo: { secoes: number; itens: number; comVideo: number; semPrescricao: number };
  avisos: string[];
  /** Linhas que não viraram nada (cabeçalho do documento, prescrição sem item...), cortadas em 60 caracteres. */
  ignoradas: string[];
}

export const SECOES_MAXIMAS = 10;
export const ITENS_POR_SECAO = 40;
const TITULO_MAXIMO = 80;
const NOME_MAXIMO = 120;
const PRESCRICAO_MAXIMA = 120;
const MAXIMO_DE_IGNORADAS = 8;

// ---- Texto ----

/** Minúsculas e sem acento, com o MESMO tamanho do original (para os índices valerem nos dois). */
function simples(linha: string): string {
  const p = Array.from(linha).map((ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()).join('');
  return p.length === linha.length ? p : linha.toLowerCase();
}

function limparLinha(bruta: string): string {
  return bruta
    .normalize('NFC')
    .replace(/[   ​﻿\t]/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/[×✕✖]/g, 'x')
    .replace(/[“”″]/g, '"')
    .replace(/[‘’′]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const cortar = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1).trimEnd()}…` : texto);

/** Tira marcadores (`•`, `-`, `*`, `1.`, `2)`, `3 -`) do começo. */
function semMarcadores(texto: string): string {
  let t = texto;
  for (let i = 0; i < 4; i++) {
    const antes = t;
    t = t.replace(/^[\s•·▪►→*>◦○●■□\-]+/, '').replace(/^\d{1,2}\s*[.)]\s+/, '').replace(/^\d{1,2}\s+-\s+/, '');
    if (t === antes) break;
  }
  return t.trim();
}

const semPontaSeparadora = (t: string) => t.replace(/^[\s\-:|,;=]+/, '').replace(/[\s\-:|,;=(]+$/, '').trim();

// ---- Prescrição ----

const NUMERO = String.raw`\d{1,3}(?:[.,]\d)?`;
const FAIXA = String.raw`${NUMERO}(?:\s*(?:a|-|ate|/)\s*${NUMERO})?`;
const UNIDADE = String.raw`(?:s|seg|segs|segundos?|min|mins|minutos?|reps?|repeticao|repeticoes|vezes|x|respiracoes|ciclos?|series?|passos|metros|m)(?![a-z])|"|''`;
/** Começo da prescrição: "2x10", "3 x 30s", "10 repetições", "30s", "8 a 12 reps", "2 séries de 10". */
const PRESCRICAO = new RegExp(String.raw`(?<![a-z0-9/])(?:\d{1,2}\s*x\s*${FAIXA}|${FAIXA}\s*(?:${UNIDADE}))`);

/** Índice onde a prescrição começa (no texto `simples`), ou -1. */
const inicioDaPrescricao = (plain: string) => PRESCRICAO.exec(plain)?.index ?? -1;

/** Nome e prescrição de uma linha de item; sem número, o texto depois de " - ", ":" ou "|" é a prescrição. */
function separar(linha: string): { nome: string; prescricao: string } {
  const p = inicioDaPrescricao(simples(linha));
  if (p > 0) {
    let prescricao = linha.slice(p).trim();
    const nome = semPontaSeparadora(linha.slice(0, p));
    // "Gato-camelo (2x10)": o parêntese aberto ficou no nome (já tirado) e o fechado no fim da prescrição.
    if (/\($/.test(linha.slice(0, p).trimEnd()) && prescricao.endsWith(')') && !prescricao.includes('(')) prescricao = prescricao.slice(0, -1).trim();
    return { nome, prescricao };
  }
  const m = /^(.+?)(?:\s+-\s+|\s*:\s+|\s+\|\s+)(.+)$/.exec(linha);
  if (m) return { nome: semPontaSeparadora(m[1]), prescricao: semPontaSeparadora(m[2]) };
  return { nome: semPontaSeparadora(linha), prescricao: '' };
}

// ---- Linhas especiais ----

const DIA_DA_SEMANA = /^(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?\b/;
const TITULO = new RegExp([
  String.raw`^(?:dia|treino|sessao|parte|bloco|fase|semana|rotina|circuito|etapa)\b`,
  String.raw`^(?:aquecimento|desaquecimento|ativacao|mobilidade|alongamentos|volta a calma|pre[- ]?treino|pos[- ]?treino|antes do treino|depois do treino|apos o treino|warm[- ]?up|cool[- ]?down)\b`,
  String.raw`^alongamento(?:\s+(?:final|geral|inicial|estatico|dinamico|passivo|ativo))?$`,
  String.raw`^(?:manha|tarde|noite|liberacao miofascial)$`,
].join('|'));

/** "Obs: …", "Obs. …", "Dica - …": com o separador, para não engolir um item chamado "Atenção plena". */
const OBSERVACAO = /^(?:obs|observacao|observacoes|nota|dica|atencao|importante)\b\.?\s*[:-]\s*|^obs\.\s*/;
const OBSERVACAO_NA_LINHA = /\s(?:obs|observacao)\b\.?\s*[:.-]\s*/;
const CABECALHO_DE_TABELA = /^(?:exercicios?|itens?|series?|repeticoes|reps|prescricao|tempo|links?|videos?|obs\w*|nome)(?:\s+(?:exercicios?|itens?|series?|repeticoes|reps|prescricao|tempo|links?|videos?|obs\w*|nome|x|e|\/))*$/;
const CABECALHO_DO_DOCUMENTO = /^(?:(?:objetivo|aluno|aluna|nome|periodo|data|professor|professora|treinador|treinadora|consultoria|plano)\b[^:]{0,30}:|pagina\s*\d)/;
const ENFEITE = /^[\s\-_=*#.•|]+$|^\d{1,3}$/;
const URL = /https?:\/\/[^\s<>"]+/gi;
const ROTULO_DE_LINK = /(?:^|\s|[-:(])(?:assista|veja|video|link|youtube)\s*[:\-]?\s*$/;

function ehTitulo(plain: string, original: string): boolean {
  if (inicioDaPrescricao(plain) >= 0) return false;
  const t = plain.replace(/:+$/, '').trim();
  if (!t) return false;
  const letras = Array.from(original).filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  const maiusculas = letras.length >= 3 && letras.every((ch) => ch === ch.toUpperCase());
  return original.startsWith('#') || /:$/.test(plain) || maiusculas || DIA_DA_SEMANA.test(t) || TITULO.test(t);
}

/** "AQUECIMENTO" vira "Aquecimento" (a seção não grita); o resto fica como veio. */
function tituloLegivel(t: string): string {
  const letras = Array.from(t).filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  if (letras.length < 2 || !letras.every((ch) => ch === ch.toUpperCase())) return t;
  const baixo = t.toLocaleLowerCase('pt-BR');
  return baixo.charAt(0).toLocaleUpperCase('pt-BR') + baixo.slice(1);
}

// ---- Leitura ----

/** Lê o texto colado (PDF, Docs, Word) em seções e itens de mobilidade. */
export function lerMobilidadeDeTexto(texto: string): LeituraDaMobilidade {
  const linhas = texto.split(/\r?\n/).map(limparLinha);
  const secoes: SecaoMobilidade[] = [];
  const avisos = new Set<string>();
  const ignoradas: string[] = [];
  let secao: SecaoMobilidade | null = null;
  let ultimo: ItemMobilidade | null = null;
  let cheia = false;
  let semEspaco = false;

  const ignorar = (l: string) => { if (ignoradas.length < MAXIMO_DE_IGNORADAS) ignoradas.push(cortar(l, 60)); };
  const nomeDe = (i: ItemMobilidade) => `“${cortar(i.nome, 40)}”`;
  const abrirSecao = (titulo: string): SecaoMobilidade | null => {
    if (secoes.length >= SECOES_MAXIMAS) {
      semEspaco = true;
      avisos.add(`A mobilidade tem no máximo ${SECOES_MAXIMAS} seções: o que vinha depois ficou de fora.`);
      return null;
    }
    if (titulo.length > TITULO_MAXIMO) avisos.add(`O título “${cortar(titulo, 40)}” passou de ${TITULO_MAXIMO} caracteres e foi cortado.`);
    const nova: SecaoMobilidade = { uid: novoUid(), titulo: cortar(titulo, TITULO_MAXIMO), itens: [] };
    secoes.push(nova);
    cheia = false;
    return nova;
  };
  const porVideo = (item: ItemMobilidade, url: string) => {
    if (item.videoUrl) { ignorar(url); return; }
    if (videoValido(url)) item.videoUrl = url;
    else avisos.add(`${nomeDe(item)}: o link não é do YouTube (https) e ficou de fora; o vídeo do item aceita só YouTube.`);
  };
  const porObservacao = (item: ItemMobilidade, obs: string) => {
    const junta = [item.observacao, obs].filter(Boolean).join(' ');
    if (junta.length > OBSERVACAO_DO_ITEM_MAXIMO) avisos.add(`${nomeDe(item)}: a observação passou de ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres e foi cortada.`);
    item.observacao = cortar(junta, OBSERVACAO_DO_ITEM_MAXIMO);
  };
  const porPrescricao = (item: ItemMobilidade, prescricao: string) => {
    if (prescricao.length > PRESCRICAO_MAXIMA) avisos.add(`${nomeDe(item)}: a prescrição passou de ${PRESCRICAO_MAXIMA} caracteres e foi cortada.`);
    item.prescricao = cortar(prescricao, PRESCRICAO_MAXIMA);
  };
  const proximaComTexto = (i: number) => linhas.slice(i + 1).find((l) => l.length > 0) ?? '';

  for (let i = 0; i < linhas.length && !semEspaco; i++) {
    const bruta = linhas[i];
    if (!bruta) continue;
    const urls = (bruta.match(URL) ?? []).map((u) => u.replace(/[).,;]+$/, ''));
    let linha = bruta.replace(URL, ' ').replace(/\s+/g, ' ').trim();
    if (urls.length && ROTULO_DE_LINK.test(simples(linha))) linha = linha.replace(/(?:assista|veja|v[ií]deo|link|youtube)\s*[:\-]?\s*$/i, '').trim();
    linha = linha.replace(/[\s\-:(|]+$/, (fim) => (urls.length ? '' : fim)).trim();
    urls.slice(1).forEach(ignorar);

    // Só o link: o vídeo do item de cima.
    if (!semMarcadores(linha)) {
      if (urls.length && ultimo) porVideo(ultimo, urls[0]);
      else if (urls.length) ignorar(urls[0]);
      continue;
    }
    const plainBruto = simples(linha).trim();
    if (ENFEITE.test(plainBruto) || CABECALHO_DE_TABELA.test(simples(semMarcadores(linha)))) continue;
    if (CABECALHO_DO_DOCUMENTO.test(plainBruto)) { ignorar(linha); continue; }

    const limpa = semMarcadores(linha.replace(/^#+\s*/, ''));
    const plain = simples(limpa);

    const obs = OBSERVACAO.exec(plain);
    if (obs) {
      const textoObs = limpa.slice(obs[0].length).trim();
      if (ultimo && textoObs) porObservacao(ultimo, textoObs);
      else if (textoObs) ignorar(linha);
      continue;
    }

    // A prescrição sozinha ("3x30s", "10 repetições cada lado"): a do item de cima, se ele ainda não tem.
    if (inicioDaPrescricao(plain) === 0) {
      if (ultimo && !ultimo.prescricao) porPrescricao(ultimo, limpa);
      else ignorar(linha);
      continue;
    }

    // Título de seção, a não ser que a linha seguinte seja a prescrição dele (aí é um item com a prescrição embaixo).
    const seguinte = semMarcadores(proximaComTexto(i).replace(URL, '').trim());
    if (ehTitulo(plain, linha) && inicioDaPrescricao(simples(seguinte)) !== 0) {
      const titulo = tituloLegivel(semPontaSeparadora(limpa.replace(/:+$/, '')));
      if (urls.length) ignorar(urls[0]);
      if (secao && secao.itens.length === 0) {
        const junto = [secao.titulo, titulo].filter(Boolean).join(' · ');
        if (junto.length > TITULO_MAXIMO) avisos.add(`O título “${cortar(junto, 40)}” passou de ${TITULO_MAXIMO} caracteres e foi cortado.`);
        secao.titulo = cortar(junto, TITULO_MAXIMO);
      } else {
        secao = abrirSecao(titulo);
      }
      ultimo = null;
      continue;
    }

    // Item.
    const corteObs = OBSERVACAO_NA_LINHA.exec(simples(limpa));
    const principal = corteObs ? limpa.slice(0, corteObs.index) : limpa;
    const { nome, prescricao } = separar(principal);
    if (!nome) { ignorar(linha); continue; }
    if (!secao) secao = abrirSecao('');
    if (!secao) break;
    if (secao.itens.length >= ITENS_POR_SECAO) {
      if (!cheia) avisos.add(`${secao.titulo ? `“${cortar(secao.titulo, 40)}”` : 'Uma seção'} passou de ${ITENS_POR_SECAO} itens: os demais ficaram de fora.`);
      cheia = true;
      ultimo = null;
      continue;
    }
    if (nome.length > NOME_MAXIMO) avisos.add(`O nome “${cortar(nome, 40)}” passou de ${NOME_MAXIMO} caracteres e foi cortado.`);
    const item: ItemMobilidade = { uid: novoUid(), nome: cortar(nome, NOME_MAXIMO), prescricao: '', videoUrl: '', observacao: '' };
    if (prescricao) porPrescricao(item, prescricao);
    if (corteObs) porObservacao(item, limpa.slice(corteObs.index + corteObs[0].length).trim());
    if (urls.length) porVideo(item, urls[0]);
    secao.itens.push(item);
    ultimo = item;
  }

  // Título sem nenhum item embaixo não vira seção (o editor recusaria a seção vazia).
  const comItens = secoes.filter((s) => s.itens.length > 0);
  if (comItens.length < secoes.length && comItens.length > 0) avisos.add('Título sem nenhum item embaixo não virou seção.');
  const itens = comItens.flatMap((s) => s.itens);
  return {
    secoes: comItens,
    resumo: {
      secoes: comItens.length,
      itens: itens.length,
      comVideo: itens.filter((i) => i.videoUrl).length,
      semPrescricao: itens.filter((i) => !i.prescricao).length,
    },
    avisos: [...avisos],
    ignoradas,
  };
}

// ---- Para o editor ----

const itemVazio = (i: ItemMobilidade) => !i.nome.trim() && !i.prescricao.trim() && !i.videoUrl.trim() && !i.observacao.trim();

/**
 * Substituir quando o plano ainda não tem item preenchido (o plano novo é uma seção com um item em branco); senão,
 * acrescentar as seções lidas ao fim.
 */
export function modoDeTrazer(atual: Pick<ConteudoMobilidade, 'secoes'>): 'SUBSTITUIR' | 'ADICIONAR' {
  return atual.secoes.every((s) => s.itens.every(itemVazio)) ? 'SUBSTITUIR' : 'ADICIONAR';
}

/** Quantas das seções lidas cabem no plano (a API aceita até 10 seções). */
export function secoesQueCabem(atual: Pick<ConteudoMobilidade, 'secoes'>, lidas: number): number {
  return modoDeTrazer(atual) === 'SUBSTITUIR' ? Math.min(lidas, SECOES_MAXIMAS) : Math.max(0, Math.min(lidas, SECOES_MAXIMAS - atual.secoes.length));
}

/** O conteúdo do editor depois de trazer as seções lidas (as orientações não mudam; o que não cabe fica de fora). */
export function trazerMobilidadeParaOEditor(atual: ConteudoMobilidade, lidas: SecaoMobilidade[]): ConteudoMobilidade {
  const cabem = lidas.slice(0, secoesQueCabem(atual, lidas.length));
  return modoDeTrazer(atual) === 'SUBSTITUIR' ? { ...atual, secoes: cabem } : { ...atual, secoes: [...atual.secoes, ...cabem] };
}

/** "2 seções · 5 itens", como a Folha mostra (singular quando for um). */
export function textoDoResumo(r: Pick<LeituraDaMobilidade['resumo'], 'secoes' | 'itens'>): string {
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  return `${plural(r.secoes, 'seção', 'seções')} · ${plural(r.itens, 'item', 'itens')}`;
}

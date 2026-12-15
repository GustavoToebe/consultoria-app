import {
  Bold,
  Code,
  Eye,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Strikethrough,
  Tag,
  Underline,
} from 'lucide-react-native';
import {
  createElement,
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ClipboardEvent,
} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
} from 'react-native';

import { trechosComTags } from '../../dominio/destaqueDeTags';
import type { TagLayout } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../Botao';
import { Campo, MensagemDeErro } from '../Campo';
import { IconeBotao } from '../IconeBotao';
import { sobre } from '../sobre';
import { Texto } from '../Texto';
import type { EditorInserivelHandle } from './EditorWhatsApp';

export type { EditorInserivelHandle } from './EditorWhatsApp';
export { PreviaFolhaDocumento, type PreviaFolhaDocumentoProps } from './PreviaFolhaDocumento';

export interface EditorDocumentoRicoProps {
  valor: string;
  aoMudar: (html: string) => void;
  permitirLinks?: boolean;
  limite?: number;
  maxLength?: number;
  erro?: string | null;
  ajuda?: string;
  desabilitado?: boolean;
  rotulo?: string;
  placeholder?: string;
  /** Ocupa a altura que o pai der e rola por dentro (a coluna do Editar layout, 11/12). Sem isto, cresce com o texto. */
  preencher?: boolean;
  /**
   * As tags que o texto aceita (14/12, editor de modelo de contrato): com elas, as `#TAGS#` ganham destaque no modo visual da
   * web (CSS Custom Highlight, sem mexer no HTML) e a desconhecida, o sublinhado âmbar e a nota `avisoDaTagDesconhecida`. Só
   * aviso: nada aqui bloqueia o salvar (quem recusa, se recusar, é a API).
   */
  tags?: readonly TagLayout[];
  avisoDaTagDesconhecida?: (lista: string) => string;
  /** "Inserir tag" na barra (no estreito, quando a coluna das tags sai): abre a lista de quem chama. */
  aoInserirTag?: () => void;
  /** O contador "944 / 100.000" no canto inferior direito da caixa, em vez de ao lado do rótulo. */
  contadorEmbaixo?: boolean;
}

/** Nomes dos destaques no `CSS.highlights` (um editor de tags por tela). */
const DESTAQUE_DA_TAG = 'tag-do-editor';
const DESTAQUE_DA_DESCONHECIDA = 'tag-desconhecida-do-editor';

type RegistroDeDestaques = { set: (nome: string, h: unknown) => void; delete: (nome: string) => void };
const destaquesDoNavegador = (): { registro: RegistroDeDestaques; Destaque: new (...r: Range[]) => unknown } | null => {
  if (typeof CSS === 'undefined' || typeof window === 'undefined') return null;
  const registro = (CSS as unknown as { highlights?: RegistroDeDestaques }).highlights;
  const Destaque = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  return registro && Destaque ? { registro, Destaque } : null;
};

/**
 * Destaca as `#TAGS#` do `<div>` editável sem tocar no HTML (o cursor e o desfazer ficam intactos): uma faixa por tag
 * conhecida e outra, sublinhada, por desconhecida. Sem a API (navegador antigo), só a nota embaixo do campo avisa.
 */
function destacarTags(div: HTMLElement, conhecidas: Set<string>, cores: { acaoSuave: string; atencaoSuave: string; atencao: string }) {
  const api = destaquesDoNavegador();
  if (!api) return;
  const tag: Range[] = [];
  const desconhecida: Range[] = [];
  const andador = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  for (let no = andador.nextNode(); no; no = andador.nextNode()) {
    for (const m of (no.textContent ?? '').matchAll(/#[A-Z_]+\.[A-Z_]+#/g)) {
      const r = document.createRange();
      r.setStart(no, m.index);
      r.setEnd(no, m.index + m[0].length);
      (conhecidas.has(m[0]) ? tag : desconhecida).push(r);
    }
  }
  api.registro.set(DESTAQUE_DA_TAG, new api.Destaque(...tag));
  api.registro.set(DESTAQUE_DA_DESCONHECIDA, new api.Destaque(...desconhecida));
  let estilo = document.getElementById('estilo-dos-destaques-de-tag');
  if (!estilo) {
    estilo = document.createElement('style');
    estilo.id = 'estilo-dos-destaques-de-tag';
    document.head.appendChild(estilo);
  }
  estilo.textContent = `::highlight(${DESTAQUE_DA_TAG}){background-color:${cores.acaoSuave}}`
    + `::highlight(${DESTAQUE_DA_DESCONHECIDA}){background-color:${cores.atencaoSuave};text-decoration:underline solid ${cores.atencao}}`;
}

function formatarInteiro(n: number): string {
  return String(Math.max(0, Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function escaparTextoHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const TAGS_PERMITIDAS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
  'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'hr',
]);
const TAGS_VAZIAS = new Set(['br', 'hr']);
const TAGS_BLOCO_ALINHAMENTO = new Set(['p', 'h1', 'h2', 'h3', 'li', 'blockquote']);
const TAGS_DESCARTAR_CONTEUDO = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'noscript', 'template',
  // O HTML colado do Word traz `<head>`, `<title>` e `<xml>` com metadados que não são texto do documento.
  'head', 'title', 'xml',
]);
const ALINHAMENTOS_PERMITIDOS = new Set(['left', 'center', 'right']);

function extrairAtributo(atributos: string, nomeAlvo: string): string | null {
  const re = new RegExp(`(?:^|\\s)${nomeAlvo}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`, 'i');
  const m = re.exec(atributos);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null;
}

/**
 * Sanitizador HTML em whitelist estrita (caractere a caractere):
 * - Permite apenas tags de formatação/estrutura listadas + `data-align` (`left|center|right`)
 *   e `<a>` somente quando `permitirLinks` e `href` inicia estritamente com `https://`.
 * - Descarta por completo o conteúdo de `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, `<noscript>`, `<template>`.
 * - Remove qualquer outra tag (`<img>`, `<details>`, etc.) e todo atributo `on*` / `javascript:` / `data:`.
 * - Escapa `<` soltos ou malformados para `&lt;`, impedindo reconstrução de tags por aninhamento.
 * - Descarta comentários (`<!-- -->`, os condicionais do Word) e declarações (`<!DOCTYPE>`, `<?xml?>`).
 * - `<div>` vira `<p>`: é a linha nova do Enter em alguns navegadores e do HTML colado; sem isso as linhas se juntariam.
 */
export function sanitizarHtmlEditor(html: string, permitirLinks: boolean): string {
  const saida: string[] = [];
  let i = 0;
  const n = html.length;
  let descartandoTag: string | null = null;

  while (i < n) {
    const ch = html[i];
    if (ch !== '<') {
      if (!descartandoTag) saida.push(ch);
      i += 1;
      continue;
    }

    if (html.startsWith('<!--', i)) {
      const fimComentario = html.indexOf('-->', i + 4);
      i = fimComentario === -1 ? n : fimComentario + 3;
      continue;
    }
    if (html[i + 1] === '!' || html[i + 1] === '?') {
      const fimDeclaracao = html.indexOf('>', i + 2);
      i = fimDeclaracao === -1 ? n : fimDeclaracao + 1;
      continue;
    }

    const fim = html.indexOf('>', i + 1);
    if (fim === -1) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const interior = html.slice(i + 1, fim);
    // Se houver outro '<' dentro antes de '>', o primeiro '<' é solto (ex.: `<scr<x>ipt>`): escapa e avança só 1.
    if (interior.includes('<')) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const match = /^\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)\b([\s\S]*)$/.exec(interior);
    if (!match) {
      if (!descartandoTag) saida.push('&lt;');
      i += 1;
      continue;
    }

    const fechamento = match[1] === '/';
    const nomeDaTag = match[2].toLowerCase();
    const tag = nomeDaTag === 'div' ? 'p' : nomeDaTag;
    const atributos = match[3] ?? '';

    if (descartandoTag) {
      if (fechamento && tag === descartandoTag) {
        descartandoTag = null;
      }
      i = fim + 1;
      continue;
    }

    if (TAGS_DESCARTAR_CONTEUDO.has(tag)) {
      const autoFechada = /\/\s*$/.test(atributos);
      if (!fechamento && !autoFechada) {
        descartandoTag = tag;
      }
      i = fim + 1;
      continue;
    }

    if (tag === 'a') {
      if (permitirLinks) {
        if (fechamento) {
          saida.push('</a>');
        } else {
          const hrefBruto = (extrairAtributo(atributos, 'href') ?? '').trim();
          if (/^https:\/\/[^\s"'<>]+$/i.test(hrefBruto)) {
            saida.push(`<a href="${escaparTextoHtml(hrefBruto)}" rel="noopener noreferrer">`);
          }
        }
      }
      i = fim + 1;
      continue;
    }

    if (TAGS_PERMITIDAS.has(tag)) {
      if (TAGS_VAZIAS.has(tag)) {
        if (!fechamento) saida.push(`<${tag}>`);
      } else if (fechamento) {
        saida.push(`</${tag}>`);
      } else if (TAGS_BLOCO_ALINHAMENTO.has(tag)) {
        const align = (extrairAtributo(atributos, 'data-align') ?? '').trim().toLowerCase();
        if (ALINHAMENTOS_PERMITIDOS.has(align)) {
          saida.push(`<${tag} data-align="${align}">`);
        } else {
          saida.push(`<${tag}>`);
        }
      } else {
        saida.push(`<${tag}>`);
      }
    }

    i = fim + 1;
  }

  return saida.join('');
}

const PODE_WYSIWYG = Platform.OS === 'web' && typeof document !== 'undefined';

/** Dica do botão de ícone no mouse (`title`): o react-native-web não repassa `title`, então vai direto no elemento. */
function dicaNaWeb(texto: string) {
  return (no: unknown) => {
    if (typeof HTMLElement !== 'undefined' && no instanceof HTMLElement) no.setAttribute('title', texto);
  };
}

export const EditorDocumentoRico = forwardRef<EditorInserivelHandle, EditorDocumentoRicoProps>(
  function EditorDocumentoRico(
    {
      valor,
      aoMudar,
      permitirLinks = false,
      limite = 50_000,
      maxLength,
      erro,
      ajuda,
      desabilitado = false,
      rotulo = 'Conteúdo do documento',
      placeholder = 'Escreva o conteúdo do documento…',
      preencher = false,
      tags,
      avisoDaTagDesconhecida = (lista) => `Tag desconhecida: não será trocada (${lista}).`,
      aoInserirTag,
      contadorEmbaixo = false,
    },
    ref,
  ) {
    const limiteEfetivo = maxLength ?? limite;
    const { cores } = useTema();
    const idDaNota = useId();
    const [modoCodigo, setModoCodigo] = useState(!PODE_WYSIWYG);
    const [foco, setFoco] = useState(false);
    const [painelLinkAberto, setPainelLinkAberto] = useState(false);
    const [urlLink, setUrlLink] = useState('https://');
    const [textoLink, setTextoLink] = useState('');
    const [erroLink, setErroLink] = useState<string | null>(null);

    const selecaoRef = useRef<{ start: number; end: number }>({
      start: valor.length,
      end: valor.length,
    });
    const inputRef = useRef<TextInput | null>(null);
    const divEditavelRef = useRef<HTMLElement | null>(null);
    // O elemento que já recebeu o HTML inicial: o ref é chamado de novo a cada renderização (função nova) e só a montagem
    // escreve; depois disso só o efeito abaixo escreve, e só quando o valor veio de fora (escrever a cada tecla faria o
    // cursor pular e, no `<div>` do Enter, juntaria as linhas).
    const elementoIniciadoRef = useRef<HTMLElement | null>(null);
    const ultimoHtmlWebRef = useRef<string>(valor);
    const rangeSalvoRef = useRef<Range | null>(null);

    const emModoVisualWeb = PODE_WYSIWYG && !modoCodigo;

    // Destaque das tags no modo visual: refeito a cada mudança do texto; sai ao desmontar ou sair do modo visual.
    const codigosDasTags = tags?.map((t) => t.codigo).join('|') ?? '';
    useEffect(() => {
      const div = divEditavelRef.current;
      if (!emModoVisualWeb || !div || !codigosDasTags) return;
      destacarTags(div, new Set(codigosDasTags.split('|')), cores);
      return () => {
        const api = destaquesDoNavegador();
        api?.registro.delete(DESTAQUE_DA_TAG);
        api?.registro.delete(DESTAQUE_DA_DESCONHECIDA);
      };
    }, [emModoVisualWeb, codigosDasTags, valor, cores]);

    useEffect(() => {
      if (!emModoVisualWeb || !divEditavelRef.current) return;
      if (divEditavelRef.current.innerHTML !== valor && ultimoHtmlWebRef.current !== valor) {
        divEditavelRef.current.innerHTML = sanitizarHtmlEditor(valor, permitirLinks);
      }
      ultimoHtmlWebRef.current = valor;
    }, [emModoVisualWeb, permitirLinks, valor]);

    /** Colar entra já higienizado: o editor mostra o que será gravado (sem os estilos e `<span>` do Word). */
    const colarNoDivWeb = (e: ClipboardEvent<HTMLElement>) => {
      if (desabilitado || typeof document.execCommand !== 'function') return;
      const html = e.clipboardData.getData('text/html');
      const texto = e.clipboardData.getData('text/plain');
      e.preventDefault();
      if (html) document.execCommand('insertHTML', false, sanitizarHtmlEditor(html, permitirLinks));
      else document.execCommand('insertText', false, texto);
    };

    const sincronizarDoDivWeb = () => {
      if (!divEditavelRef.current) return;
      const higienizado = sanitizarHtmlEditor(divEditavelRef.current.innerHTML, permitirLinks);
      ultimoHtmlWebRef.current = higienizado;
      aoMudar(higienizado);
    };

    const salvarSelecaoWeb = () => {
      if (!emModoVisualWeb || typeof window === 'undefined') return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !divEditavelRef.current) return;
      const range = sel.getRangeAt(0);
      if (divEditavelRef.current.contains(range.commonAncestorContainer)) {
        rangeSalvoRef.current = range.cloneRange();
      }
    };

    const restaurarSelecaoWeb = (): boolean => {
      if (!emModoVisualWeb || typeof window === 'undefined' || !divEditavelRef.current) return false;
      divEditavelRef.current.focus();
      const sel = window.getSelection();
      if (!sel) return false;
      if (rangeSalvoRef.current && divEditavelRef.current.contains(rangeSalvoRef.current.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(rangeSalvoRef.current);
        return true;
      }
      return false;
    };

    const obterSelecaoTexto = () => {
      const inicio = Math.max(0, Math.min(selecaoRef.current.start, valor.length));
      const fim = Math.max(inicio, Math.min(selecaoRef.current.end, valor.length));
      return { start: inicio, end: fim };
    };

    const inserirNoTexto = (trecho: string) => {
      const { start, end } = obterSelecaoTexto();
      const proximo = `${valor.slice(0, start)}${trecho}${valor.slice(end)}`;
      const novoCursor = start + trecho.length;
      selecaoRef.current = { start: novoCursor, end: novoCursor };
      aoMudar(proximo);
      inputRef.current?.focus();
    };

    const inserirNoCursor = (texto: string) => {
      if (desabilitado) return;
      if (emModoVisualWeb && divEditavelRef.current && typeof document !== 'undefined') {
        const restaurou = restaurarSelecaoWeb();
        const sel = window.getSelection();
        if (restaurou && sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const noTexto = document.createTextNode(texto);
          range.insertNode(noTexto);
          range.setStartAfter(noTexto);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          rangeSalvoRef.current = range.cloneRange();
        } else {
          divEditavelRef.current.innerHTML = `${divEditavelRef.current.innerHTML}${escaparTextoHtml(texto)}`;
        }
        sincronizarDoDivWeb();
        return;
      }
      inserirNoTexto(texto);
    };

    useImperativeHandle(ref, () => ({
      inserirNoCursor,
    }));

    const aplicarTagTexto = (abertura: string, fechamento: string, padrao: string) => {
      if (desabilitado) return;
      const { start, end } = obterSelecaoTexto();
      const selecionado = valor.slice(start, end) || padrao;
      inserirNoTexto(`${abertura}${selecionado}${fechamento}`);
    };

    const executarComando = (
      comandoWeb: string,
      valorWeb: string | undefined,
      abertura: string,
      fechamento: string,
      padrao: string,
    ) => {
      if (desabilitado) return;
      if (emModoVisualWeb && typeof document !== 'undefined') {
        restaurarSelecaoWeb();
        if (typeof document.execCommand === 'function') {
          document.execCommand(comandoWeb, false, valorWeb);
          salvarSelecaoWeb();
          sincronizarDoDivWeb();
          return;
        }
      }
      aplicarTagTexto(abertura, fechamento, padrao);
    };

    const confirmarLink = () => {
      const url = urlLink.trim();
      if (!/^https:\/\/[^\s]+$/i.test(url)) {
        setErroLink('Informe um endereço completo começando com https://');
        return;
      }
      const rotuloLink = textoLink.trim() || url;
      const htmlLink = `<a href="${escaparTextoHtml(url)}" rel="noopener noreferrer">${escaparTextoHtml(rotuloLink)}</a>`;

      if (emModoVisualWeb && typeof document !== 'undefined') {
        restaurarSelecaoWeb();
        if (typeof document.execCommand === 'function') {
          document.execCommand('insertHTML', false, htmlLink);
          salvarSelecaoWeb();
          sincronizarDoDivWeb();
        } else if (divEditavelRef.current) {
          divEditavelRef.current.innerHTML = `${divEditavelRef.current.innerHTML}${htmlLink}`;
          sincronizarDoDivWeb();
        }
      } else {
        inserirNoTexto(htmlLink);
      }

      setErroLink(null);
      setUrlLink('https://');
      setTextoLink('');
      setPainelLinkAberto(false);
    };

    const aoMudarSelecao = (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      selecaoRef.current = e.nativeEvent.selection;
    };

    const excedeu = valor.length > limiteEfetivo;
    const desconhecidas = tags ? [...new Set(trechosComTags(valor, tags).filter((t) => t.tipo === 'desconhecida').map((t) => t.texto))] : [];
    const temNota = Boolean(erro || excedeu || ajuda || desconhecidas.length > 0);
    const corBorda = erro || excedeu ? cores.perigo : foco ? cores.anelFoco : cores.bordaCampo;

    const botoesBarra = [
      {
        chave: 'h1',
        rotulo: 'Título 1',
        Icone: Heading1,
        aoTocar: () => executarComando('formatBlock', 'H1', '<h1>', '</h1>', 'Título principal'),
      },
      {
        chave: 'h2',
        rotulo: 'Título 2',
        Icone: Heading2,
        aoTocar: () => executarComando('formatBlock', 'H2', '<h2>', '</h2>', 'Subtítulo'),
      },
      {
        chave: 'p',
        rotulo: 'Parágrafo',
        Icone: Pilcrow,
        aoTocar: () => executarComando('formatBlock', 'P', '<p>', '</p>', 'Texto do parágrafo'),
      },
      {
        chave: 'b',
        rotulo: 'Negrito',
        Icone: Bold,
        aoTocar: () => executarComando('bold', undefined, '<strong>', '</strong>', 'negrito'),
      },
      {
        chave: 'i',
        rotulo: 'Itálico',
        Icone: Italic,
        aoTocar: () => executarComando('italic', undefined, '<em>', '</em>', 'itálico'),
      },
      {
        chave: 'u',
        rotulo: 'Sublinhado',
        Icone: Underline,
        aoTocar: () => executarComando('underline', undefined, '<u>', '</u>', 'sublinhado'),
      },
      {
        chave: 's',
        rotulo: 'Tachado',
        Icone: Strikethrough,
        aoTocar: () => executarComando('strikeThrough', undefined, '<s>', '</s>', 'tachado'),
      },
      {
        chave: 'ol',
        rotulo: 'Lista numerada',
        Icone: ListOrdered,
        aoTocar: () =>
          executarComando('insertOrderedList', undefined, '<ol>\n  <li>', '</li>\n</ol>', 'Item da lista'),
      },
      {
        chave: 'ul',
        rotulo: 'Lista com marcadores',
        Icone: List,
        aoTocar: () =>
          executarComando('insertUnorderedList', undefined, '<ul>\n  <li>', '</li>\n</ul>', 'Item da lista'),
      },
    ];

    return (
      <View style={[estilos.container, preencher ? estilos.cresce : null]}>
        <View style={estilos.cabecalho}>
          <Texto variante="rotulo" style={{ color: cores.texto }}>
            {rotulo}
          </Texto>
          {contadorEmbaixo ? null : (
            <Texto variante="pequeno" numerico cor={excedeu ? cores.perigo : cores.textoSuave}>
              {`${formatarInteiro(valor.length)} / ${formatarInteiro(limiteEfetivo)}`}
            </Texto>
          )}
        </View>

        <View
          style={[
            estilos.caixa,
            preencher ? estilos.cresce : null,
            {
              backgroundColor: cores.campo,
              borderColor: corBorda,
              borderWidth: foco || erro || excedeu ? 2 : 1,
            },
          ]}>
          <View
            style={[
              estilos.barra,
              { backgroundColor: cores.superficie2, borderBottomColor: cores.divisor },
            ]}>
            {botoesBarra.map(({ chave, rotulo: rotuloBotao, Icone, aoTocar }) => (
              <View key={chave} ref={dicaNaWeb(rotuloBotao)}>
                <IconeBotao Icone={Icone} rotulo={rotuloBotao} aoTocar={aoTocar} desabilitado={desabilitado} />
              </View>
            ))}

            {permitirLinks ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Inserir link https"
                accessibilityState={{ disabled: desabilitado, expanded: painelLinkAberto }}
                disabled={desabilitado}
                onPress={() => {
                  salvarSelecaoWeb();
                  setErroLink(null);
                  setPainelLinkAberto((aberto) => !aberto);
                }}
                style={(estado) => [
                  estilos.botaoBarraTexto,
                  {
                    backgroundColor:
                      painelLinkAberto || (sobre(estado) && !desabilitado)
                        ? cores.sobre
                        : 'transparent',
                    opacity: desabilitado ? 0.5 : 1,
                  },
                ]}>
                <Link2 size={17} color={cores.texto} strokeWidth={2} />
                <Texto variante="pequeno" style={{ color: cores.texto }}>
                  Link
                </Texto>
              </Pressable>
            ) : null}

            {aoInserirTag ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Inserir tag"
                accessibilityState={{ disabled: desabilitado }}
                disabled={desabilitado}
                onPress={() => {
                  salvarSelecaoWeb();
                  aoInserirTag();
                }}
                style={(estado) => [
                  estilos.botaoBarraTexto,
                  { backgroundColor: sobre(estado) && !desabilitado ? cores.sobre : 'transparent', opacity: desabilitado ? 0.5 : 1 },
                ]}>
                <Tag size={16} color={cores.texto} strokeWidth={2} />
                <Texto variante="pequeno" style={{ color: cores.texto }}>
                  Inserir tag
                </Texto>
              </Pressable>
            ) : null}

            {PODE_WYSIWYG ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={modoCodigo ? 'Alternar para modo visual' : 'Alternar para código HTML'}
                accessibilityState={{ disabled: desabilitado }}
                disabled={desabilitado}
                onPress={() => setModoCodigo((atual) => !atual)}
                style={(estado) => [
                  estilos.botaoBarraTexto,
                  estilos.botaoModo,
                  {
                    backgroundColor:
                      sobre(estado) && !desabilitado ? cores.sobre : 'transparent',
                    opacity: desabilitado ? 0.5 : 1,
                  },
                ]}>
                {modoCodigo ? (
                  <Eye size={16} color={cores.texto} strokeWidth={2} />
                ) : (
                  <Code size={16} color={cores.texto} strokeWidth={2} />
                )}
                <Texto variante="pequeno" style={{ color: cores.texto }}>
                  {modoCodigo ? 'Modo visual' : 'HTML'}
                </Texto>
              </Pressable>
            ) : null}
          </View>

          {permitirLinks && painelLinkAberto ? (
            <View
              style={[
                estilos.painelLink,
                { backgroundColor: cores.superficie3, borderBottomColor: cores.divisor },
              ]}>
              <Texto variante="pequeno" style={{ color: cores.texto, fontFamily: fontes.semi }}>
                Inserir link seguro (https://)
              </Texto>
              <Campo
                rotulo="Endereço do link"
                rotuloAcessivel="Endereço do link https"
                valor={urlLink}
                aoMudar={(t) => {
                  setUrlLink(t);
                  if (erroLink) setErroLink(null);
                }}
                erro={erroLink}
                placeholder="https://exemplo.com.br"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Campo
                rotulo="Texto do link (opcional)"
                rotuloAcessivel="Texto do link"
                valor={textoLink}
                aoMudar={setTextoLink}
                ajuda="Sem texto, o link mostra o endereço."
              />
              <View style={estilos.acoesLink}>
                <Botao
                  rotulo="Inserir link"
                  tipo="acao"
                  tamanho="pequeno"
                  aoTocar={confirmarLink}
                />
                <Botao
                  rotulo="Cancelar"
                  tipo="secundario"
                  tamanho="pequeno"
                  aoTocar={() => {
                    setErroLink(null);
                    setPainelLinkAberto(false);
                  }}
                />
              </View>
            </View>
          ) : null}

          {emModoVisualWeb ? (
            <View style={[estilos.areaVisualWeb, preencher ? estilos.cresce : null]}>
              {createElement('div', {
                ref: (el: HTMLElement | null) => {
                  divEditavelRef.current = el;
                  if (el && el !== elementoIniciadoRef.current) {
                    elementoIniciadoRef.current = el;
                    el.innerHTML = sanitizarHtmlEditor(valor, permitirLinks);
                    ultimoHtmlWebRef.current = valor;
                  }
                },
                contentEditable: !desabilitado,
                suppressContentEditableWarning: true,
                role: 'textbox',
                'aria-multiline': true,
                'aria-label': rotulo,
                'aria-placeholder': placeholder,
                'aria-invalid': Boolean(erro || excedeu),
                'aria-describedby': temNota ? idDaNota : undefined,
                'aria-disabled': desabilitado || undefined,
                'data-placeholder': placeholder,
                onInput: () => {
                  salvarSelecaoWeb();
                  sincronizarDoDivWeb();
                },
                onPaste: colarNoDivWeb,
                onKeyUp: salvarSelecaoWeb,
                onMouseUp: salvarSelecaoWeb,
                onFocus: () => {
                  // Enter cria `<p>` (o Chrome criaria `<div>`).
                  document.execCommand('defaultParagraphSeparator', false, 'p');
                  setFoco(true);
                },
                onBlur: () => {
                  salvarSelecaoWeb();
                  setFoco(false);
                },
                style: {
                  minHeight: 260,
                  ...(preencher ? { flex: 1, overflowY: 'auto' } : null),
                  padding: 12,
                  color: cores.texto,
                  fontFamily: fontes.normal,
                  fontSize: 15,
                  lineHeight: '1.55',
                  outline: 'none',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                },
              })}
            </View>
          ) : (
            <TextInput
              ref={inputRef}
              value={valor}
              onChangeText={aoMudar}
              onSelectionChange={aoMudarSelecao}
              onFocus={() => setFoco(true)}
              onBlur={() => setFoco(false)}
              multiline
              editable={!desabilitado}
              placeholder={placeholder}
              placeholderTextColor={cores.textoSuave}
              accessibilityLabel={rotulo}
              aria-invalid={Boolean(erro || excedeu)}
              // O RN não tipa `aria-describedby`; o react-native-web o leva ao `textarea` (como no `Campo`).
              {...(temNota ? ({ 'aria-describedby': idDaNota } as object) : null)}
              style={[
                estilos.entradaTexto,
                preencher ? estilos.cresce : null,
                {
                  color: cores.texto,
                  fontFamily: modoCodigo && PODE_WYSIWYG ? fontes.mono : fontes.normal,
                },
              ]}
            />
          )}
          {contadorEmbaixo ? (
            <View style={[estilos.contadorEmbaixo, { borderTopColor: cores.divisor }]}>
              <Texto variante="pequeno" numerico cor={excedeu ? cores.perigo : cores.textoSuave}>
                {`${formatarInteiro(valor.length)} / ${formatarInteiro(limiteEfetivo)}`}
              </Texto>
            </View>
          ) : null}
        </View>

        {/* Sem nota, nada: uma `View` vazia ganharia o `gap` do container. */}
        {temNota ? (
          <View id={idDaNota}>
            {erro ? <MensagemDeErro erro={erro} /> : null}
            {!erro && excedeu ? (
              <MensagemDeErro erro={`O documento excede o limite de ${formatarInteiro(limiteEfetivo)} caracteres.`} />
            ) : null}
            {!erro && !excedeu && ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
            {!erro && desconhecidas.length > 0 ? (
              <Texto variante="pequeno" cor={cores.atencao}>{avisoDaTagDesconhecida(desconhecidas.join(', '))}</Texto>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  },
);

const estilos = StyleSheet.create({
  container: {
    gap: espaco(0.75),
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(1),
  },
  caixa: {
    borderRadius: RAIO_CONTROLE,
    overflow: 'hidden',
  },
  barra: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espaco(0.5),
    paddingHorizontal: espaco(1),
    paddingVertical: espaco(0.5),
    borderBottomWidth: 1,
  },
  botaoBarraTexto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.75),
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(1.25),
    borderRadius: RAIO_CONTROLE,
  },
  botaoModo: {
    marginLeft: 'auto',
  },
  painelLink: {
    padding: espaco(1.5),
    gap: espaco(1),
    borderBottomWidth: 1,
  },
  acoesLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
  },
  cresce: { flex: 1, minHeight: 0 },
  contadorEmbaixo: { alignItems: 'flex-end', paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5), borderTopWidth: 1 },
  areaVisualWeb: {
    minHeight: 260,
  },
  entradaTexto: {
    minHeight: 260,
    padding: espaco(1.5),
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
});

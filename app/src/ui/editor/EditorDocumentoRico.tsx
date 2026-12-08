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
  Underline,
} from 'lucide-react-native';
import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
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

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../Botao';
import { MensagemDeErro } from '../Campo';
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
  erro?: string | null;
  desabilitado?: boolean;
  rotulo?: string;
  placeholder?: string;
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

function higienizarHtmlBasico(html: string, permitirLinks: boolean): string {
  let limpo = html
    .replace(/<(script|style|iframe|object|embed|svg|img)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|img)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  if (!permitirLinks) {
    limpo = limpo.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1');
  }
  return limpo;
}

const PODE_WYSIWYG = Platform.OS === 'web' && typeof document !== 'undefined';

export const EditorDocumentoRico = forwardRef<EditorInserivelHandle, EditorDocumentoRicoProps>(
  function EditorDocumentoRico(
    {
      valor,
      aoMudar,
      permitirLinks = false,
      limite = 50_000,
      erro,
      desabilitado = false,
      rotulo = 'Conteúdo do documento',
      placeholder = 'Escreva o conteúdo do documento...',
    },
    ref,
  ) {
    const { cores } = useTema();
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
    const ultimoHtmlWebRef = useRef<string>(valor);
    const rangeSalvoRef = useRef<Range | null>(null);

    const emModoVisualWeb = PODE_WYSIWYG && !modoCodigo;

    useEffect(() => {
      if (!emModoVisualWeb || !divEditavelRef.current) return;
      if (divEditavelRef.current.innerHTML !== valor && ultimoHtmlWebRef.current !== valor) {
        divEditavelRef.current.innerHTML = higienizarHtmlBasico(valor, permitirLinks);
      }
      ultimoHtmlWebRef.current = valor;
    }, [emModoVisualWeb, permitirLinks, valor]);

    const sincronizarDoDivWeb = () => {
      if (!divEditavelRef.current) return;
      const higienizado = higienizarHtmlBasico(divEditavelRef.current.innerHTML, permitirLinks);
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

    const excedeu = valor.length > limite;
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
      <View style={estilos.container}>
        <View style={estilos.cabecalho}>
          <Texto variante="rotulo" style={{ color: cores.texto }}>
            {rotulo}
          </Texto>
          <Texto variante="pequeno" numerico cor={excedeu ? cores.perigo : cores.textoSuave}>
            {`${formatarInteiro(valor.length)} / ${formatarInteiro(limite)}`}
          </Texto>
        </View>

        <View
          style={[
            estilos.caixa,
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
              <Pressable
                key={chave}
                accessibilityRole="button"
                accessibilityLabel={rotuloBotao}
                accessibilityState={{ disabled: desabilitado }}
                disabled={desabilitado}
                onPress={aoTocar}
                style={(estado) => [
                  estilos.botaoBarra,
                  {
                    backgroundColor:
                      sobre(estado) && !desabilitado ? cores.sobre : 'transparent',
                    opacity: desabilitado ? 0.5 : 1,
                  },
                ]}>
                <Icone size={17} color={cores.texto} strokeWidth={2} />
              </Pressable>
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
              <TextInput
                value={urlLink}
                onChangeText={(t) => {
                  setUrlLink(t);
                  if (erroLink) setErroLink(null);
                }}
                placeholder="https://exemplo.com.br"
                placeholderTextColor={cores.textoSuave}
                accessibilityLabel="Endereço do link https"
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  estilos.entradaLink,
                  {
                    color: cores.texto,
                    backgroundColor: cores.campo,
                    borderColor: erroLink ? cores.perigo : cores.bordaCampo,
                  },
                ]}
              />
              <TextInput
                value={textoLink}
                onChangeText={setTextoLink}
                placeholder="Texto visível do link (opcional)"
                placeholderTextColor={cores.textoSuave}
                accessibilityLabel="Texto do link"
                style={[
                  estilos.entradaLink,
                  {
                    color: cores.texto,
                    backgroundColor: cores.campo,
                    borderColor: cores.bordaCampo,
                  },
                ]}
              />
              {erroLink ? <MensagemDeErro erro={erroLink} /> : null}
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
            <View style={estilos.areaVisualWeb}>
              {createElement('div', {
                ref: (el: HTMLElement | null) => {
                  divEditavelRef.current = el;
                  if (el && el.innerHTML !== valor) {
                    el.innerHTML = higienizarHtmlBasico(valor, permitirLinks);
                  }
                },
                contentEditable: !desabilitado,
                suppressContentEditableWarning: true,
                role: 'textbox',
                'aria-multiline': true,
                'aria-label': rotulo,
                'data-placeholder': placeholder,
                onInput: () => {
                  salvarSelecaoWeb();
                  sincronizarDoDivWeb();
                },
                onKeyUp: salvarSelecaoWeb,
                onMouseUp: salvarSelecaoWeb,
                onFocus: () => setFoco(true),
                onBlur: () => {
                  salvarSelecaoWeb();
                  setFoco(false);
                },
                style: {
                  minHeight: 260,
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
              style={[
                estilos.entradaTexto,
                {
                  color: cores.texto,
                  fontFamily: modoCodigo && PODE_WYSIWYG ? fontes.mono : fontes.normal,
                },
              ]}
            />
          )}
        </View>

        {erro ? <MensagemDeErro erro={erro} /> : null}
        {!erro && excedeu ? (
          <MensagemDeErro erro={`O documento excede o limite de ${formatarInteiro(limite)} caracteres.`} />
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
  botaoBarra: {
    minWidth: ALVO_TOQUE,
    minHeight: ALVO_TOQUE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RAIO_CONTROLE,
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
  entradaLink: {
    minHeight: ALVO_TOQUE,
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
    paddingHorizontal: espaco(1.5),
    fontFamily: fontes.normal,
    fontSize: 14,
  },
  acoesLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
  },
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

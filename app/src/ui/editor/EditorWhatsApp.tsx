import { AlertTriangle, Bold, Code, Italic, Strikethrough, Tag, type LucideIcon } from 'lucide-react-native';
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text as Trecho,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputScrollEventData,
  type TextInputSelectionChangeEventData,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { trechosComTags, type TrechoDoTexto } from '../../dominio/destaqueDeTags';
import type { TagLayout } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro } from '../Campo';
import { sobre } from '../sobre';
import { Texto } from '../Texto';

export { PreviaBalaoWhatsApp, type PreviaBalaoWhatsAppProps } from './PreviaBalaoWhatsApp';

export interface EditorInserivelHandle {
  inserirNoCursor: (texto: string) => void;
}

export interface EditorWhatsAppProps {
  valor: string;
  aoMudar: (texto: string) => void;
  limite?: number;
  maxLength?: number;
  erro?: string | null;
  ajuda?: string;
  desabilitado?: boolean;
  rotulo?: string;
  placeholder?: string;
  /** Tags do tipo de layout: com elas, as `#TAGS#` do texto ganham destaque e a desconhecida, o sublinhado âmbar e a nota. */
  tags?: readonly TagLayout[];
  /** Botão "Inserir tag" na barra (abre a lista de tags; no celular é o único caminho até ela). */
  aoInserirTag?: () => void;
  /** Ocupa a altura que o pai der (coluna do Editar layout); o campo rola por dentro. Sem isto, campo de 240 px. */
  preencher?: boolean;
}

function formatarInteiro(n: number): string {
  return String(Math.max(0, Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const ACOES_FORMATO = [
  { chave: 'negrito', rotulo: 'Negrito', marcador: '*', Icone: Bold },
  { chave: 'italico', rotulo: 'Itálico', marcador: '_', Icone: Italic },
  { chave: 'tachado', rotulo: 'Tachado', marcador: '~', Icone: Strikethrough },
  { chave: 'mono', rotulo: 'Monoespaçado', marcador: '```', Icone: Code },
] as const;

/** Abaixo desta largura da barra, os botões de formato ficam só com o ícone (o nome continua no leitor de tela). */
const BARRA_COM_ROTULOS = 560;
/** Quanto tempo a tag recém-inserida fica sublinhada na cor de ação. */
const DESTAQUE_DO_INSERIDO_MS = 1200;

const NA_WEB = Platform.OS === 'web';
// Web: a mesma faixa de barra de rolagem no campo e no espelho, para os dois quebrarem a linha no mesmo lugar.
const FAIXA_DA_BARRA = (NA_WEB ? { scrollbarGutter: 'stable' } : {}) as ViewStyle;
// Web: sem a alça de redimensionar do `textarea` (o campo tem a altura da coluna, e o espelho não acompanharia).
const SEM_ALCA = (NA_WEB ? { resize: 'none' } : {}) as TextStyle;

/** Topo da rolagem do campo: o RN nativo manda `contentOffset`; o react-native-web repassa o evento do DOM. */
function topoDaRolagem(e: NativeSyntheticEvent<TextInputScrollEventData>): number {
  const doDom = e.target as unknown as { scrollTop?: number };
  return e.nativeEvent?.contentOffset?.y ?? doDom.scrollTop ?? 0;
}

/**
 * Editor de mensagem do WhatsApp: barra de formatação (e "Inserir tag"), campo e contador no canto de baixo. O destaque das
 * `#TAGS#` (web) é uma camada espelhada ATRÁS do campo: o `TextInput` não pinta trechos, então ele fica com fundo transparente
 * e dono do texto visível (cursor, seleção, acentos e leitor de tela intactos), e o espelho, com o mesmo texto, a mesma fonte e o
 * mesmo recuo, desenha só o fundo das tags e o sublinhado (letras transparentes), rolando junto pelo `onScroll`. Como o
 * ponteiro fica no campo, a tag desconhecida também vira uma nota escrita abaixo dele (no nativo, só a nota).
 */
export const EditorWhatsApp = forwardRef<EditorInserivelHandle, EditorWhatsAppProps>(
  function EditorWhatsApp(
    {
      valor,
      aoMudar,
      limite = 4096,
      maxLength,
      erro,
      ajuda,
      desabilitado = false,
      rotulo = 'Mensagem do WhatsApp',
      placeholder = 'Escreva a mensagem. Toque numa tag para inserir na posição do cursor.',
      tags,
      aoInserirTag,
      preencher = false,
    },
    ref,
  ) {
    const limiteEfetivo = maxLength ?? limite;
    const { cores } = useTema();
    const idDaNota = useId();
    const [foco, setFoco] = useState(false);
    const [larguraDaBarra, setLarguraDaBarra] = useState(0);
    const [rolagem, setRolagem] = useState(0);
    const [inserido, setInserido] = useState<{ inicio: number; fim: number } | null>(null);
    const selecaoRef = useRef<{ start: number; end: number }>({
      start: valor.length,
      end: valor.length,
    });
    const inputRef = useRef<TextInput | null>(null);

    // O sublinhado da tag recém-inserida some sozinho (sem animação: vale igual com o movimento reduzido).
    useEffect(() => {
      if (!inserido) return;
      const t = setTimeout(() => setInserido(null), DESTAQUE_DO_INSERIDO_MS);
      return () => clearTimeout(t);
    }, [inserido]);

    const obterSelecaoSegura = () => {
      const inicio = Math.max(0, Math.min(selecaoRef.current.start, valor.length));
      const fim = Math.max(inicio, Math.min(selecaoRef.current.end, valor.length));
      return { start: inicio, end: fim };
    };

    const inserirTexto = (texto: string) => {
      if (desabilitado) return;
      const { start, end } = obterSelecaoSegura();
      const proximo = `${valor.slice(0, start)}${texto}${valor.slice(end)}`;
      const novoCursor = start + texto.length;
      selecaoRef.current = { start: novoCursor, end: novoCursor };
      aoMudar(proximo);
      setInserido({ inicio: start, fim: novoCursor });
      inputRef.current?.focus();
    };

    const envolverCom = (marcador: string) => {
      if (desabilitado) return;
      const { start, end } = obterSelecaoSegura();
      const selecionado = valor.slice(start, end);
      const miolo = selecionado || 'texto';
      const inserido = `${marcador}${miolo}${marcador}`;
      const proximo = `${valor.slice(0, start)}${inserido}${valor.slice(end)}`;
      const novoCursor = start + inserido.length;
      selecaoRef.current = { start: novoCursor, end: novoCursor };
      aoMudar(proximo);
      inputRef.current?.focus();
    };

    useImperativeHandle(ref, () => ({
      inserirNoCursor: inserirTexto,
    }));

    const aoMudarSelecao = (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      selecaoRef.current = e.nativeEvent.selection;
    };

    const aoAlterarTexto = (novo: string) => {
      const el = inputRef.current as unknown as { selectionStart?: number | null; selectionEnd?: number | null } | null;
      if (typeof el?.selectionStart === 'number' && typeof el?.selectionEnd === 'number') {
        selecaoRef.current = { start: el.selectionStart, end: el.selectionEnd };
      } else {
        selecaoRef.current = { start: novo.length, end: novo.length };
      }
      setInserido(null);
      aoMudar(novo);
    };

    const trechos = tags ? trechosComTags(valor, tags) : [];
    const desconhecidas = [...new Set(trechos.filter((t) => t.tipo === 'desconhecida').map((t) => t.texto))];
    const excedeu = valor.length > limiteEfetivo;
    const corBorda = erro || excedeu ? cores.perigo : foco ? cores.anelFoco : cores.bordaCampo;
    const comRotulos = larguraDaBarra >= BARRA_COM_ROTULOS;
    const temNota = !!(erro || excedeu || ajuda || desconhecidas.length > 0);

    const estiloDoTrecho = (t: TrechoDoTexto): TextStyle | null => {
      const recem = inserido && t.inicio >= inserido.inicio && t.inicio < inserido.fim;
      if (t.tipo === 'texto') return null;
      if (t.tipo === 'desconhecida') {
        return { backgroundColor: cores.atencaoSuave, textDecorationLine: 'underline', textDecorationColor: cores.atencao, textDecorationStyle: 'solid' };
      }
      return {
        backgroundColor: cores.acaoSuave,
        borderRadius: 4,
        ...(recem ? { textDecorationLine: 'underline', textDecorationColor: cores.acao } : null),
      };
    };

    const botaoDaBarra = (chave: string, rotuloBotao: string, Icone: LucideIcon, aoTocar: () => void, comTexto: boolean) => (
      <Pressable
        key={chave}
        accessibilityRole="button"
        accessibilityLabel={rotuloBotao}
        accessibilityState={{ disabled: desabilitado }}
        disabled={desabilitado}
        onPress={aoTocar}
        style={(estado) => [
          estilos.botaoBarra,
          comTexto ? null : estilos.botaoSoIcone,
          { backgroundColor: sobre(estado) && !desabilitado ? cores.sobre : 'transparent', opacity: desabilitado ? 0.5 : 1 },
        ]}>
        <Icone size={17} color={cores.texto} strokeWidth={2} />
        {comTexto ? (
          <Texto variante="pequeno" style={{ color: cores.texto }}>
            {rotuloBotao}
          </Texto>
        ) : null}
      </Pressable>
    );

    return (
      <View style={[estilos.painel, preencher ? estilos.cresce : null, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
        <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
          {rotulo}
        </Texto>

        <View
          style={[
            estilos.caixa,
            preencher ? estilos.cresce : null,
            { backgroundColor: cores.campo, borderColor: corBorda, borderWidth: foco || erro || excedeu ? 2 : 1 },
          ]}>
          <View
            accessibilityRole="toolbar"
            accessibilityLabel="Formatação da mensagem"
            onLayout={(e) => setLarguraDaBarra(Math.round(e.nativeEvent.layout.width))}
            style={[estilos.barra, { backgroundColor: cores.superficie2, borderBottomColor: cores.divisor }]}>
            {ACOES_FORMATO.map(({ chave, rotulo: rotuloBotao, marcador, Icone }) =>
              botaoDaBarra(chave, rotuloBotao, Icone, () => envolverCom(marcador), comRotulos),
            )}
            {aoInserirTag ? (
              <View style={estilos.fimDaBarra}>{botaoDaBarra('tag', 'Inserir tag', Tag, aoInserirTag, true)}</View>
            ) : null}
          </View>

          <View style={[estilos.area, preencher ? estilos.cresce : estilos.alturaFixa]}>
            {NA_WEB && trechos.some((t) => t.tipo !== 'texto') ? (
              <View aria-hidden style={[StyleSheet.absoluteFill, estilos.espelho, FAIXA_DA_BARRA]}>
                <Trecho style={[estilos.texto, estilos.letrasDoEspelho, { transform: [{ translateY: -rolagem }] }]}>
                  {trechos.map((t, i) => (
                    <Trecho key={`${t.inicio}:${i}`} style={estiloDoTrecho(t)}>{t.texto}</Trecho>
                  ))}
                </Trecho>
              </View>
            ) : null}
            <TextInput
              ref={inputRef}
              value={valor}
              onChangeText={aoAlterarTexto}
              onSelectionChange={aoMudarSelecao}
              onScroll={(e) => setRolagem(topoDaRolagem(e))}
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
              style={[estilos.texto, estilos.entrada, FAIXA_DA_BARRA, SEM_ALCA, { color: cores.texto }]}
            />
          </View>

          <View style={estilos.rodape}>
            <Texto variante="pequeno" numerico cor={excedeu ? cores.perigo : cores.textoSuave}>
              {`${formatarInteiro(valor.length)} / ${formatarInteiro(limiteEfetivo)}`}
            </Texto>
          </View>
        </View>

        {/* Sem nota, nada: uma `View` vazia ganharia o `gap` do painel. */}
        {temNota ? (
          <View id={idDaNota} style={estilos.notas}>
            {erro ? <MensagemDeErro erro={erro} /> : null}
            {!erro && excedeu ? (
              <MensagemDeErro erro={`A mensagem excede o limite de ${formatarInteiro(limiteEfetivo)} caracteres.`} />
            ) : null}
            {!erro && desconhecidas.length > 0 ? (
              <View style={estilos.aviso}>
                <AlertTriangle size={16} color={cores.atencao} strokeWidth={2} />
                <Texto variante="pequeno" cor={cores.texto} style={estilos.textoDoAviso}>
                  {`Tag desconhecida: não será trocada no envio (${desconhecidas.join(', ')}).`}
                </Texto>
              </View>
            ) : null}
            {!erro && !excedeu && ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
          </View>
        ) : null}
      </View>
    );
  },
);

const estilos = StyleSheet.create({
  painel: {
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(2),
    gap: espaco(1.5),
  },
  cresce: { flex: 1, minHeight: 0 },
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
  fimDaBarra: { marginLeft: 'auto' },
  botaoBarra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.75),
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(1.25),
    borderRadius: RAIO_CONTROLE,
  },
  botaoSoIcone: { minWidth: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: 0 },
  area: { position: 'relative' },
  alturaFixa: { height: 240 },
  espelho: { overflow: 'hidden', pointerEvents: 'none' },
  // Campo e espelho com a mesma fonte, a mesma linha e o mesmo recuo: é isso que põe o destaque embaixo da tag certa.
  texto: {
    padding: espaco(1.5),
    fontFamily: fontes.normal,
    fontSize: 15,
    lineHeight: 22,
  },
  letrasDoEspelho: { color: 'transparent' },
  // Por cima do espelho (que é `absolute` e, sem isto, seria pintado na frente do texto).
  entrada: {
    flex: 1,
    position: 'relative',
    zIndex: 1,
    backgroundColor: 'transparent',
    textAlignVertical: 'top',
  },
  rodape: {
    alignItems: 'flex-end',
    paddingHorizontal: espaco(1.5),
    paddingBottom: espaco(0.75),
  },
  notas: { gap: espaco(0.5) },
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  textoDoAviso: { flex: 1 },
});

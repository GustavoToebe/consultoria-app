import { Bold, Code, Italic, Strikethrough } from 'lucide-react-native';
import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
} from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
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
    },
    ref,
  ) {
    const limiteEfetivo = maxLength ?? limite;
    const { cores } = useTema();
    const idDaNota = useId();
    const [foco, setFoco] = useState(false);
    const selecaoRef = useRef<{ start: number; end: number }>({
      start: valor.length,
      end: valor.length,
    });
    const inputRef = useRef<TextInput | null>(null);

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
      aoMudar(novo);
    };

    const excedeu = valor.length > limiteEfetivo;
    const corBorda = erro || excedeu ? cores.perigo : foco ? cores.anelFoco : cores.bordaCampo;

    return (
      <View style={estilos.container}>
        <View style={estilos.cabecalho}>
          <Texto variante="rotulo" style={{ color: cores.texto }}>
            {rotulo}
          </Texto>
          <Texto
            variante="pequeno"
            numerico
            cor={excedeu ? cores.perigo : cores.textoSuave}>
            {`${formatarInteiro(valor.length)} / ${formatarInteiro(limiteEfetivo)}`}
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
            {ACOES_FORMATO.map(({ chave, rotulo: rotuloBotao, marcador, Icone }) => (
              <Pressable
                key={chave}
                accessibilityRole="button"
                accessibilityLabel={rotuloBotao}
                accessibilityState={{ disabled: desabilitado }}
                disabled={desabilitado}
                onPress={() => envolverCom(marcador)}
                style={(estado) => [
                  estilos.botaoBarra,
                  {
                    backgroundColor:
                      sobre(estado) && !desabilitado ? cores.sobre : 'transparent',
                    opacity: desabilitado ? 0.5 : 1,
                  },
                ]}>
                <Icone size={17} color={cores.texto} strokeWidth={2} />
                <Texto variante="pequeno" style={{ color: cores.texto }}>
                  {rotuloBotao}
                </Texto>
              </Pressable>
            ))}
          </View>

          <TextInput
            ref={inputRef}
            value={valor}
            onChangeText={aoAlterarTexto}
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
            {...(erro || excedeu || ajuda ? ({ 'aria-describedby': idDaNota } as object) : null)}
            style={[estilos.entrada, { color: cores.texto }]}
          />
        </View>

        {/* Sem nota, nada: uma `View` vazia ganharia o `gap` do container. */}
        {erro || excedeu || ajuda ? (
          <View id={idDaNota}>
            {erro ? <MensagemDeErro erro={erro} /> : null}
            {!erro && excedeu ? (
              <MensagemDeErro erro={`A mensagem excede o limite de ${formatarInteiro(limiteEfetivo)} caracteres.`} />
            ) : null}
            {!erro && !excedeu && ajuda ? <Texto variante="pequeno">{ajuda}</Texto> : null}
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
  botaoBarra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.75),
    minHeight: ALVO_TOQUE,
    paddingHorizontal: espaco(1.25),
    borderRadius: RAIO_CONTROLE,
  },
  entrada: {
    minHeight: 180,
    padding: espaco(1.5),
    fontFamily: fontes.normal,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
});

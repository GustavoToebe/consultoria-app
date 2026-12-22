import { Plus } from 'lucide-react-native';
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type NativeSyntheticEvent, type TextInput, type TextInputKeyPressEventData } from 'react-native';

import { sugestoesPara } from '../dominio/exames';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../tema/tokens';
import { BalaoAncorado } from '../ui/Balao';
import { Campo } from '../ui/Campo';
import { Texto } from '../ui/Texto';

/** Quanto o campo espera depois de perder o foco para fechar a lista (o toque numa sugestão chega depois do blur). */
const ESPERA_PARA_FECHAR_MS = 180;

interface Props {
  ref?: Ref<TextInput>;
  rotulo: string;
  rotuloOculto?: boolean;
  rotuloAcessivel?: string;
  valor: string;
  aoMudar: (texto: string) => void;
  /** Um nome da lista foi escolhido, ou o digitado ficou (Enter ou "Criar"). */
  aoConfirmar?: (nome: string) => void;
  /** Enter: depois de confirmar, para onde vai o foco. */
  aoAvancar?: () => void;
  nomes: readonly string[];
  /** Nome que ninguém usou ainda: oferece `Criar “nome”`; sem isto o campo aceita o texto livre em silêncio. */
  criar?: boolean;
  maxLength: number;
  erro?: string | null;
  placeholder?: string;
}

/**
 * Campo de texto livre com sugestões do que já foi usado (combobox da WAI-ARIA): setas andam, Enter escolhe a destacada, Esc fecha
 * só a lista. O foco nunca sai do campo. No PC a lista abre por cima (`BalaoAncorado`); no celular, em linha sob o campo, para o
 * teclado virtual não a cobrir. Primo do `CampoDeTags`, que grava na hora e por isso não serve aqui.
 */
export function CampoComSugestoes({ ref, rotulo, rotuloOculto, rotuloAcessivel, valor, aoMudar, aoConfirmar, aoAvancar, nomes, criar, maxLength, erro, placeholder }: Props) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const [aberta, setAberta] = useState(false);
  // -1 = nada destacado (campo vazio: o Enter não escolhe a primeira por engano).
  const [destaque, setDestaque] = useState(-1);
  const [largura, setLargura] = useState(0);
  const caixa = useRef<View>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefixo = `sugestao-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const { opcoes: existentes, igual } = sugestoesPara(valor, nomes);
  const opcoes = [...existentes.map((nome) => ({ nome, criar: false })), ...(criar && valor.trim() && !igual ? [{ nome: valor.trim(), criar: true }] : [])];
  const atual = destaque < opcoes.length ? destaque : -1;
  const listaAberta = aberta && opcoes.length > 0;

  const parar = () => { if (relogio.current) clearTimeout(relogio.current); relogio.current = null; };
  useEffect(() => parar, []);
  const fechar = () => { parar(); setAberta(false); setDestaque(-1); };
  const confirmar = (nome: string) => { fechar(); aoConfirmar?.(nome); };

  const tecla = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const k = e.nativeEvent.key;
    if (k === 'Escape') {
      // Tratado aqui: a `Folha` ignora este Esc e só a lista fecha.
      if (listaAberta) e.preventDefault();
      fechar();
      return;
    }
    // Digitou o nome inteiro e saiu pelo Tab: vale como escolher (a unidade vem junto).
    if (k === 'Tab' && igual) { confirmar(igual); return; }
    if (k !== 'ArrowDown' && k !== 'ArrowUp') return;
    e.preventDefault();
    setAberta(true);
    if (!opcoes.length) return;
    const passo = k === 'ArrowDown' ? 1 : -1;
    setDestaque(atual < 0 ? (passo > 0 ? 0 : opcoes.length - 1) : (atual + passo + opcoes.length) % opcoes.length);
  };

  const idDaOpcao = (i: number) => `${prefixo}-${i}`;
  const lista = !listaAberta ? null : (
    <View nativeID={`${prefixo}-lista`} {...({ role: 'listbox' } as object)} aria-label={`Sugestões de ${rotuloAcessivel ?? rotulo}`}
      // O clique numa opção não tira o foco do campo (a trava de foco do modal não entra no meio).
      {...(Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null)}
      style={[estilos.lista, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
      {opcoes.map((o, i) => (
        <Pressable key={o.criar ? 'criar' : o.nome} nativeID={idDaOpcao(i)} role="option" aria-selected={i === atual} {...({ tabIndex: -1 } as object)}
          accessibilityLabel={o.criar ? `Criar “${o.nome}”` : o.nome}
          onPressIn={parar} onHoverIn={() => setDestaque(i)} onPress={() => confirmar(o.nome)}
          style={(estado) => [estilos.opcao, { backgroundColor: i === atual || estado.pressed ? cores.sobre : 'transparent' }]}>
          {o.criar ? <Plus size={16} color={cores.texto} strokeWidth={2.5} aria-hidden /> : null}
          <Texto numberOfLines={2} style={estilos.nome}>{o.criar ? `Criar “${o.nome}”` : o.nome}</Texto>
        </Pressable>
      ))}
    </View>
  );
  const porCima = Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL;
  return (
    <View ref={caixa} collapsable={false} style={estilos.raiz} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <Campo ref={ref} rotulo={rotulo} rotuloOculto={rotuloOculto} rotuloAcessivel={rotuloAcessivel} valor={valor} maxLength={maxLength} erro={erro}
        placeholder={placeholder} autoCorrect={false} autoCapitalize="sentences" submitBehavior="submit" returnKeyType={aoAvancar ? 'next' : 'done'}
        aoMudar={(t) => { aoMudar(t); setAberta(true); setDestaque(t.trim() ? 0 : -1); }}
        onKeyPress={tecla}
        onSubmitEditing={() => { confirmar(listaAberta && atual >= 0 ? opcoes[atual].nome : valor); aoAvancar?.(); }}
        onFocus={() => { parar(); setAberta(true); }}
        onBlur={() => { parar(); relogio.current = setTimeout(fechar, ESPERA_PARA_FECHAR_MS); }}
        // Combobox da WAI-ARIA; os `aria-*` que o tipo do RN não tem, o react-native-web repassa.
        {...({
          role: 'combobox', autoComplete: 'off', 'aria-expanded': listaAberta, 'aria-autocomplete': 'list',
          'aria-controls': listaAberta ? `${prefixo}-lista` : undefined, 'aria-activedescendant': listaAberta && atual >= 0 ? idDaOpcao(atual) : undefined,
        } as object)} />
      {lista && porCima ? <BalaoAncorado ancora={caixa} largura={Math.max(largura, 240)}>{lista}</BalaoAncorado> : lista}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(0.5) },
  lista: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(0.5) },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  nome: { flexShrink: 1 },
});

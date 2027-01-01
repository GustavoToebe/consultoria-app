import type { LucideIcon } from 'lucide-react-native';
import { useId, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { coresDaEdicao } from './selecao';
import { Selo, type TipoSelo } from './Selo';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useFaixaDeLargura } from './useFaixaDeLargura';

type Focavel = { focus: () => void };

export interface OpcaoEmCartao<T extends string> {
  valor: T;
  titulo: string;
  /** Ao lado do título, só de enfeite (o nome do rádio continua sendo o título). */
  Icone?: LucideIcon;
  /** Valor em destaque sob o título ("R$ 59,90" + "por mês"); entra na descrição do rádio. */
  destaque?: { valor: string; sufixo: string };
  /** Selo dentro do cartão, escolhido ou não; entra na descrição do rádio. */
  selo?: string;
  /** Situação do selo (verde, âmbar…); sem ela, o chip neutro. */
  seloTipo?: TipoSelo;
  /** Uma ou duas linhas sob o título; o leitor de tela a ouve como descrição do rádio (o nome é só o título). */
  descricao?: string;
  /** Mostrado dentro do cartão, abaixo do título, só com a opção escolhida (o campo que a opção pede). Fica fora do rádio. */
  conteudo?: ReactNode;
}

interface Props<T extends string> {
  /** Rótulo visível do grupo e nome do `radiogroup`. */
  rotulo: string;
  opcoes: readonly OpcaoEmCartao<T>[];
  /** `null` = nada escolhido (o primeiro cartão recebe o Tab). */
  valor: T | null;
  aoMudar: (valor: T) => void;
  /** Lado a lado, em colunas iguais, quando a área dá {@link MINIMO_DA_COLUNA} para cada; senão, empilhados. */
  emColunas?: boolean;
  /** Leva o foco ao rádio que está no Tab (o escolhido). */
  ref?: Ref<Focavel | null>;
}

/** Círculo do rádio (22) + o vão até o título: o recuo do `conteudo`, que fica alinhado ao título. */
const CIRCULO = 22;
const VAO = espaco(1.5);
const web = Platform.OS === 'web';
const MINIMO_DA_COLUNA = 235;

/**
 * Escolha única em cartões empilhados (30/11, Prazo para assinar): cada cartão tem o rádio, o título e a descrição e, quando
 * escolhido, o `conteudo` da opção dentro do próprio cartão. Escolhido: contorno de 2 px e rádio cheio na cor de ação, fundo
 * tingido a 8% (o `fundoDoBloco` de `ui/selecao`, em que o contorno de um campo dentro ainda passa 3:1); o rádio cheio com o
 * ponto e o contorno mais grosso dizem a escolha sem depender da cor. Teclado: o `radiogroup` da APG (só o escolhido no Tab,
 * setas movem foco e escolha, Espaço escolhe). As setas ficam em cada rádio, não no grupo: dentro do `conteudo` elas são do
 * campo. Peça diferente do `OpcaoCartao` (seleção neutra, sem conteúdo nem setas) e do `Escolha` (botões lado a lado).
 */
export function EscolhaEmCartoes<T extends string>({ rotulo, opcoes, valor, aoMudar, emColunas, ref }: Props<T>) {
  const { cores } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const lado = !!emColunas && largura >= opcoes.length * MINIMO_DA_COLUNA;
  const id = useId();
  const radios = useRef<(Focavel | null)[]>([]);
  const marcada = opcoes.findIndex((o) => o.valor === valor);
  const noTab = marcada >= 0 ? marcada : 0;
  useImperativeHandle(ref, () => ({ focus: () => radios.current[noTab]?.focus() }), [noTab]);
  const tingido = coresDaEdicao(cores).fundoDoBloco;

  const escolher = (i: number, focar: boolean) => {
    const opcao = opcoes[i];
    if (!opcao) return;
    if (opcao.valor !== valor) aoMudar(opcao.valor);
    if (focar) radios.current[i]?.focus();
  };
  const aoTeclar = (i: number) => (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    const n = opcoes.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') escolher((i + 1) % n, true);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') escolher((i - 1 + n) % n, true);
    else if (e.key === ' ') { if (!e.repeat) escolher(i, false); }
    else return;
    e.preventDefault();
  };

  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      <View role="radiogroup" accessibilityLabel={rotulo} onLayout={emColunas ? aoMedir : undefined} style={[estilos.lista, lado && estilos.colunas]}>
        {opcoes.map((o, i) => {
          const escolhida = i === marcada;
          const falada = [o.destaque && `${o.destaque.valor} ${o.destaque.sufixo}`, o.descricao, o.selo].filter(Boolean).join('. ');
          const idDaDescricao = falada ? `${id}-${i}` : undefined;
          // A borda cresce 1 px para dentro: o conteúdo não pula ao escolher.
          const recuo = espaco(1.5) - (escolhida ? 1 : 0);
          return (
            <View key={o.valor} testID="opcao-em-cartao"
              style={[estilos.cartao, lado && estilos.coluna, escolhida
                ? { borderColor: cores.acao, borderWidth: 2, backgroundColor: tingido }
                : { borderColor: cores.bordaCampo, borderWidth: 1, backgroundColor: cores.superficie }]}>
              <Pressable
                ref={(no) => { radios.current[i] = no as Focavel | null; }}
                accessibilityRole="radio"
                accessibilityState={{ checked: escolhida }}
                // Na web o `accessibilityState` não vira `aria-checked`.
                aria-checked={escolhida}
                accessibilityLabel={o.titulo}
                // Descrição: `aria-describedby` na web (o texto à vista); no celular, a dica do leitor de tela.
                accessibilityHint={web ? undefined : falada || undefined}
                aria-describedby={web ? idDaDescricao : undefined}
                tabIndex={i === noTab ? 0 : -1}
                onPress={() => escolher(i, false)}
                {...({ onKeyDown: aoTeclar(i) } as object)}
                style={(estado) => [estilos.radio, { padding: recuo, backgroundColor: !escolhida && sobre(estado) ? cores.superficie2 : 'transparent' }]}>
                <View aria-hidden style={[estilos.circulo, { borderColor: escolhida ? cores.acao : cores.bordaCampo, backgroundColor: escolhida ? cores.acao : 'transparent' }]}>
                  {escolhida ? <View style={[estilos.ponto, { backgroundColor: cores.sobreAcao }]} /> : null}
                </View>
                <View style={estilos.textos}>
                  {o.Icone ? (
                    <View style={estilos.tituloComIcone}>
                      <o.Icone size={18} color={cores.textoSuave} aria-hidden />
                      <Texto variante="bloco" style={estilos.titulo}>{o.titulo}</Texto>
                    </View>
                  ) : <Texto variante="bloco">{o.titulo}</Texto>}
                  {falada ? (
                    <View nativeID={idDaDescricao} style={estilos.detalhes}>
                      {o.destaque ? <Texto variante="titulo">{o.destaque.valor} <Texto variante="suave">{o.destaque.sufixo}</Texto></Texto> : null}
                      {o.descricao ? <Texto variante="suave">{o.descricao}</Texto> : null}
                      {o.selo ? <Selo texto={o.selo} tipo={o.seloTipo} pilula={!o.seloTipo} /> : null}
                    </View>
                  ) : null}
                </View>
              </Pressable>
              {escolhida && o.conteudo ? (
                <View style={[estilos.conteudo, { paddingLeft: recuo + CIRCULO + VAO, paddingRight: recuo, paddingBottom: recuo }]}>{o.conteudo}</View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  lista: { gap: espaco(1) },
  colunas: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { flex: 1, minWidth: 0 },
  detalhes: { gap: 2, alignItems: 'flex-start' },
  cartao: { borderRadius: RAIO },
  // Os cantos do rádio seguem os do cartão: o anel de foco (`:focus-visible`) acompanha a curva.
  radio: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'flex-start', gap: VAO, borderRadius: RAIO - 1 },
  // Alinhado à primeira linha do título.
  circulo: { width: CIRCULO, height: CIRCULO, borderRadius: CIRCULO / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  tituloComIcone: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  titulo: { flexShrink: 1 },
  conteudo: { gap: espaco(1) },
});

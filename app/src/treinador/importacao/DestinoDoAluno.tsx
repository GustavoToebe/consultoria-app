import { router, type Href } from 'expo-router';
import { CornerDownRight, ExternalLink } from 'lucide-react-native';
import { useId, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import type { OpcaoDoDestino, ValorDoDestino } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { Alerta } from '../../ui/Estados';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { Focavel } from './useFocoAoEntrar';

const CIRCULO = 22;
/** Largura mínima de um cartão: abaixo dela a grade passa de todos numa linha para 2 por linha, e depois para 1. */
const MINIMO_DO_CARTAO = 240;
const VAO = espaco(1);
const web = Platform.OS === 'web';

/** Todos numa linha quando cabem; senão 2 por linha; senão 1. A última linha estica, então nunca sobra buraco. */
export function colunasDosDestinos(quantos: number, largura: number): number {
  const cabem = (n: number) => n * MINIMO_DO_CARTAO + (n - 1) * VAO <= largura;
  if (cabem(quantos)) return quantos;
  return quantos > 2 && cabem(2) ? 2 : 1;
}

type PropsDeAncora = PressableProps & { href: string; hrefAttrs: { target: string; rel: string } };

/** "Abrir a ficha ↗": na web abre em outra aba (o `<a target="_blank">`), no celular navega. Fica fora do rádio. */
function AbrirAFicha({ alunoId, rotulo }: { alunoId: string; rotulo: string }) {
  const { cores } = useTema();
  const href = `/treinador/alunos/${alunoId}`;
  const props: PressableProps = web
    ? ({ href, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } as PropsDeAncora)
    : { onPress: () => router.push(href as Href) };
  return (
    <Pressable {...props} accessibilityRole="link" accessibilityLabel={`Abrir a ficha de ${rotulo} (abre em outra aba)`} style={estilos.link}>
      <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Abrir a ficha</Texto>
      <ExternalLink size={14} color={cores.texto} aria-hidden />
    </Pressable>
  );
}

/**
 * "Destino" do aluno em cartões de escolha (10/12; três linhas iguais em 15/12): cada cartão tem o título com o rádio, a
 * descrição (no aluno já cadastrado, "Parecido pelo mesmo nome · Abrir a ficha ↗") e, embaixo, "O que vai ser gravado"
 * (`OpcaoDoDestino.gravado`, a mesma regra da barra da gravação). O rádio é a camada do cartão inteiro, por baixo do
 * texto, e o link da ficha fica por cima dela: nada clicável dentro de clicável. Os cartões de uma linha têm a mesma
 * altura e a linha "O que vai ser gravado" fica no pé de cada um. Escolhido: contorno de 2 px e rádio cheio na cor de
 * ação, fundo tingido. Teclado: só o escolhido (ou o primeiro) no Tab; setas movem o foco, Espaço e Enter escolhem (a
 * seta não escolhe sozinha porque cada escolha grava na API). Desabilitado: cinza, com o motivo no lugar da descrição.
 */
export function DestinoDoAluno({ opcoes, valor, aoMudar, aviso, podeVerFicha, ref }: {
  opcoes: readonly OpcaoDoDestino[];
  /** `null` = nada escolhido (o aluno parecido ainda sem resposta). */
  valor: ValorDoDestino | null;
  aoMudar: (valor: ValorDoDestino) => void;
  /** O aviso do aluno parecido, curto, dentro do bloco. */
  aviso?: string | null;
  /** Com `ALUNO_LER`: "Abrir a ficha" no aluno já cadastrado. */
  podeVerFicha: boolean;
  /** Foco ao entrar na tela (T-206): vai ao rádio que está no Tab. */
  ref?: Ref<Focavel | null>;
}) {
  const { cores } = useTema();
  const radios = useRef<(View | null)[]>([]);
  const id = useId();
  const [largura, setLargura] = useState(0);
  const marcada = opcoes.findIndex((o) => o.valor === valor);
  const noTab = marcada >= 0 ? marcada : Math.max(0, opcoes.findIndex((o) => !o.desabilitada));
  useImperativeHandle(ref, () => ({ focus: () => radios.current[noTab]?.focus() }), [noTab]);
  const tingido = coresDaEdicao(cores).fundoDoBloco;
  const cinza = coresDoDesabilitado(cores);

  const aoTeclar = (i: number) => (e: { key: string; preventDefault: () => void }) => {
    // Espaço escolhe (o Enter o react-native-web já leva ao `onPress`; o Espaço, só em botão).
    if (e.key === ' ') {
      e.preventDefault();
      const o = opcoes[i];
      if (i !== marcada && !o.desabilitada) aoMudar(o.valor);
      return;
    }
    const passo = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    radios.current[(i + passo + opcoes.length) % opcoes.length]?.focus();
  };

  const cartao = (o: OpcaoDoDestino, i: number) => {
    const escolhida = i === marcada;
    const desabilitada = !!o.desabilitada;
    const borda = desabilitada
      ? { borderColor: cinza.borda, borderWidth: 1, backgroundColor: cinza.fundo }
      : escolhida ? { borderColor: cores.acao, borderWidth: 2, backgroundColor: tingido } : { borderColor: cores.bordaCampo, borderWidth: 1, backgroundColor: cores.superficie };
    const recuo = espaco(1.5) - (escolhida ? 1 : 0);
    const descricao = desabilitada ? o.motivo : o.descricao;
    return (
      <View key={o.valor} testID={`destino-${o.valor}`} style={[estilos.cartao, borda]}>
        <Pressable
          ref={(no) => { radios.current[i] = no; }}
          accessibilityRole="radio"
          accessibilityState={{ checked: escolhida, disabled: desabilitada }}
          aria-checked={escolhida}
          aria-disabled={desabilitada}
          accessibilityLabel={o.rotulo}
          // A descrição e o que vai ser gravado descrevem o rádio: na web pelos ids, no celular pela dica.
          accessibilityHint={web ? undefined : `${descricao ?? ''}. ${o.gravado}`}
          aria-describedby={web ? `${id}-${i}-d ${id}-${i}-g` : undefined}
          tabIndex={i === noTab ? 0 : -1}
          disabled={desabilitada}
          onPress={() => { if (!escolhida) aoMudar(o.valor); }}
          {...({ onKeyDown: aoTeclar(i) } as object)}
          style={(estado) => [StyleSheet.absoluteFill, estilos.camada, { backgroundColor: !escolhida && !desabilitada && sobre(estado) ? cores.superficie2 : 'transparent' }]}
        />
        <View style={[estilos.conteudo, estilos.atravessa, { padding: recuo }]}>
          <View aria-hidden style={[estilos.circulo, estilos.semToque, { borderColor: desabilitada ? cinza.texto : escolhida ? cores.acao : cores.bordaCampo, backgroundColor: escolhida ? cores.acao : 'transparent' }]}>
            {escolhida ? <View style={[estilos.ponto, { backgroundColor: cores.sobreAcao }]} /> : null}
          </View>
          <View style={[estilos.textos, estilos.atravessa]}>
            <Texto variante="bloco" aria-hidden cor={desabilitada ? cinza.texto : undefined} style={estilos.semToque}>{o.rotulo}</Texto>
            <View style={[estilos.linhaDaDescricao, estilos.atravessa]}>
              <Texto variante="suave" nativeID={`${id}-${i}-d`} style={estilos.semToque}>{descricao}</Texto>
              {o.alunoId && podeVerFicha && !desabilitada ? (
                <>
                  <Texto variante="suave" aria-hidden style={estilos.semToque}>·</Texto>
                  <AbrirAFicha alunoId={o.alunoId} rotulo={o.rotulo.replace(/^É o aluno /, '').replace(/ \(já cadastrado\)$/, '')} />
                </>
              ) : null}
            </View>
            <View style={[estilos.gravado, estilos.semToque]}>
              <CornerDownRight size={14} color={cores.textoSuave} aria-hidden />
              <Texto variante="pequeno" nativeID={`${id}-${i}-g`} cor={cores.textoSuave} style={estilos.encolher}>{o.gravado}</Texto>
            </View>
          </View>
        </View>
      </View>
    );
  };

  const colunas = colunasDosDestinos(opcoes.length, largura);
  const linhas: OpcaoDoDestino[][] = [];
  for (let i = 0; i < opcoes.length; i += colunas) linhas.push(opcoes.slice(i, i + colunas));

  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo" cor={cores.texto}>Destino</Texto>
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
      <View role="radiogroup" accessibilityLabel="Destino" style={estilos.grade} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        {linhas.map((linha, l) => (
          <View key={l} style={estilos.linha}>
            {linha.map((o, j) => cartao(o, l * colunas + j))}
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  grade: { gap: VAO },
  // Os cartões de uma linha esticam até a mesma altura (`stretch`) e dividem a largura igual.
  linha: { flexDirection: 'row', gap: VAO, alignItems: 'stretch' },
  cartao: { borderRadius: RAIO, flex: 1, minWidth: 0 },
  camada: { borderRadius: RAIO - 1 },
  conteudo: { flex: 1, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'stretch', gap: espaco(1.5) },
  semToque: { pointerEvents: 'none' },
  // O toque passa por estas caixas até o rádio de baixo; só o link da ficha o pega.
  atravessa: { pointerEvents: 'box-none' },
  circulo: { width: CIRCULO, height: CIRCULO, borderRadius: CIRCULO / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  linhaDaDescricao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75) },
  link: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: 4, marginVertical: -espaco(1) },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
  // "O que vai ser gravado" no pé do cartão: a sobra de altura fica acima dela, nunca embaixo.
  gravado: { marginTop: 'auto', paddingTop: espaco(0.5), flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  encolher: { flex: 1, minWidth: 0 },
});

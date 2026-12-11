import type { Href } from 'expo-router';
import { useId, useImperativeHandle, useRef, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { OpcaoDoDestino, ValorDoDestino } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../../tema/tokens';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { Alerta } from '../../ui/Estados';
import { LinkTexto } from '../../ui/LinkTexto';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { Focavel } from './useFocoAoEntrar';

const CIRCULO = 22;
const web = Platform.OS === 'web';

/**
 * "Destino" do aluno em cartões de escolha (10/12): um cartão por opção, com o rádio, o título ("É o aluno Ana Souza (já
 * cadastrado)", "Criar aluno novo"…) e a linha do que faz; no aluno já cadastrado, "Abrir a ficha" fora do rádio (nada
 * clicável dentro de clicável). Escolhido: contorno de 2 px e rádio cheio na cor de ação, fundo tingido a 8% (o desenho do
 * `ui/EscolhaEmCartoes`, que não tem opção desabilitada nem link fora do rádio). O aviso do aluno parecido fica dentro do
 * bloco, em âmbar, acima dos cartões. Teclado: só o escolhido (ou o primeiro) no Tab; setas movem o foco, Espaço e Enter
 * escolhem. A seta não escolhe sozinha porque cada escolha grava na API. Desabilitado: cinza, com o motivo no lugar da linha.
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

  return (
    <View style={estilos.bloco}>
      <Texto variante="rotulo" cor={cores.texto}>Destino</Texto>
      {aviso ? <Alerta tom="atencao" texto={aviso} /> : null}
      <View role="radiogroup" accessibilityLabel="Destino" style={estilos.grade}>
        {opcoes.map((o, i) => {
          const escolhida = i === marcada;
          const desabilitada = !!o.desabilitada;
          const recuo = espaco(1.5) - (escolhida ? 1 : 0);
          return (
            <View key={o.valor} style={[estilos.cartao, desabilitada
              ? { borderColor: cinza.borda, borderWidth: 1, backgroundColor: cinza.fundo }
              : escolhida ? { borderColor: cores.acao, borderWidth: 2, backgroundColor: tingido } : { borderColor: cores.bordaCampo, borderWidth: 1, backgroundColor: cores.superficie }]}>
              <Pressable
                ref={(no) => { radios.current[i] = no; }}
                accessibilityRole="radio"
                accessibilityState={{ checked: escolhida, disabled: desabilitada }}
                aria-checked={escolhida}
                aria-disabled={desabilitada}
                accessibilityLabel={o.rotulo}
                // A linha do que faz (ou o motivo) é a descrição do rádio: na web pelo id da linha, no celular pela dica.
                accessibilityHint={web ? undefined : desabilitada ? o.motivo : o.descricao}
                aria-describedby={web ? `${id}-${i}` : undefined}
                tabIndex={i === noTab ? 0 : -1}
                disabled={desabilitada}
                onPress={() => { if (!escolhida) aoMudar(o.valor); }}
                {...({ onKeyDown: aoTeclar(i) } as object)}
                style={(estado) => [estilos.radio, { padding: recuo, backgroundColor: !escolhida && !desabilitada && sobre(estado) ? cores.superficie2 : 'transparent' }]}>
                <View aria-hidden style={[estilos.circulo, { borderColor: desabilitada ? cinza.texto : escolhida ? cores.acao : cores.bordaCampo, backgroundColor: escolhida ? cores.acao : 'transparent' }]}>
                  {escolhida ? <View style={[estilos.ponto, { backgroundColor: cores.sobreAcao }]} /> : null}
                </View>
                <View style={estilos.textos}>
                  <Texto variante="bloco" cor={desabilitada ? cinza.texto : undefined}>{o.rotulo}</Texto>
                  <Texto variante="suave" nativeID={`${id}-${i}`}>{desabilitada ? o.motivo : o.descricao}</Texto>
                </View>
              </Pressable>
              {o.alunoId && podeVerFicha ? (
                <View style={[estilos.ficha, { paddingLeft: recuo + CIRCULO + espaco(1.5), paddingBottom: recuo }]}>
                  <LinkTexto href={`/treinador/alunos/${o.alunoId}` as Href} texto="Abrir a ficha" />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  // Os cartões lado a lado quando cabem (a linha toda na tela larga, sem sobra esticada), empilhados no celular.
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  cartao: { borderRadius: RAIO, flexGrow: 1, flexBasis: 240, minWidth: 0 },
  radio: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), borderRadius: RAIO - 1 },
  circulo: { width: CIRCULO, height: CIRCULO, borderRadius: CIRCULO / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  ficha: { marginTop: -espaco(0.5) },
});

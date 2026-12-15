import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { useEffect, useId, useState } from "react";
import {
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  passoDoDeslize,
  textoDaPosicao,
  vizinho,
} from "../dominio/visualizadorDeFotos";
import { useTema } from "../tema/TemaProvider";
import {
  ALVO_TOQUE,
  ESCURO,
  espaco,
  LARGURA_MENU_LATERAL,
  LINHA_DA_FAIXA,
} from "../tema/tokens";
import { ComMargemDaJanela } from "../ui/FaixaDeAtualizacao";
import { useFolhaNoHistorico } from "../ui/historicoDasFolhas";
import { IconeBotao } from "../ui/IconeBotao";
import { Texto } from "../ui/Texto";
import { FotoNoPalco } from "./FotoNoPalco";
import {
  semPapelNoModal,
  SetaDoPalco,
  useFocoDoDialogo,
} from "./VisualizadorDeFotos";

/** No PC as setas ficam na margem do palco, fora da foto; no celular, por cima das bordas dela (como no de evolução). */
const MARGEM_DAS_SETAS = ALVO_TOQUE + espaco(3);

/** Uma imagem do visualizador: `chave` muda quando a imagem é outra; `carregar` baixa pela API (com token). */
export interface ImagemDoVisualizador {
  chave: string;
  descricao: string;
  carregar: () => Promise<Blob>;
}

interface Props {
  imagens: readonly ImagemDoVisualizador[];
  inicial: number;
  /** Nome do diálogo para o leitor de tela ("Fotos da publicação de Ana", "Foto de Ana"); com uma imagem, também o título. */
  titulo: string;
  aoFechar: () => void;
}

/**
 * Visualizador simples de imagens em tela cheia (Comunidade: fotos da publicação e a foto do perfil do colega): o mesmo palco
 * escuro do `VisualizadorDeFotos` (foto inteira, `contain`; setas ‹ › com o anel branco, ← → no teclado da web, deslizar no
 * celular), "2 de 3" no topo e o X. Sem Comparar, miniaturas nem "Dados da foto": esses são da foto de evolução e aqui
 * seriam falsos. Diálogo modal; Esc e o voltar (navegador e Android) fecham só ele, a folha de baixo continua aberta.
 */
export function VisualizadorDeImagens({
  imagens,
  inicial,
  titulo,
  aoFechar,
}: Props) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const margem = useSafeAreaInsets();
  const largo = width >= LARGURA_MENU_LATERAL;
  const total = imagens.length;
  const [indice, setIndice] = useState(() =>
    Math.min(Math.max(0, inicial), Math.max(0, total - 1)),
  );
  const atual = imagens[indice];
  const ir = (passo: -1 | 1) => setIndice((i) => vizinho(i, total, passo) ?? i);

  const portal = useId();
  useFolhaNoHistorico(aoFechar, { nome: portal, elemento: null });
  useFocoDoDialogo();
  // ← → trocam de foto na web (no celular é o deslize). Campo e lista aberta ficam com as próprias setas.
  useEffect(() => {
    if (Platform.OS !== "web" || total < 2) return;
    const tecla = (evento: KeyboardEvent) => {
      if (
        evento.defaultPrevented ||
        evento.altKey ||
        evento.ctrlKey ||
        evento.metaKey
      )
        return;
      if (
        (evento.target as HTMLElement | null)?.closest?.(
          'input, textarea, [role="listbox"]',
        )
      )
        return;
      const passo =
        evento.key === "ArrowLeft" ? -1 : evento.key === "ArrowRight" ? 1 : 0;
      if (!passo) return;
      evento.preventDefault();
      setIndice((i) => vizinho(i, total, passo) ?? i);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [total]);

  const [medida, setMedida] = useState({ largura: 0, altura: 0 });
  if (!atual) return null;
  const folgaX = largo && total > 1 ? MARGEM_DAS_SETAS : espaco(1);
  const area = {
    largura: medida.largura - 2 * folgaX,
    altura: medida.altura - 2 * espaco(largo ? 3 : 1),
  };
  // Arrastar na horizontal troca de foto; o vertical não faz nada (sem painel embaixo).
  const deslize = Gesture.Pan()
    .runOnJS(true)
    .enabled(total > 1)
    .activeOffsetX([-16, 16])
    .failOffsetY([-24, 24])
    .onEnd((evento) => {
      const passo = passoDoDeslize(evento.translationX);
      if (passo) ir(passo);
    });

  return (
    <Modal
      ref={semPapelNoModal}
      transparent
      visible
      animationType="none"
      onRequestClose={aoFechar}
    >
      <ComMargemDaJanela>
        <GestureHandlerRootView style={estilos.raiz}>
          <View
            role="dialog"
            aria-modal
            aria-label={titulo}
            accessibilityViewIsModal
            style={[
              estilos.raiz,
              { backgroundColor: ESCURO.fundo, paddingBottom: margem.bottom },
            ]}
          >
            <View
              style={[
                estilos.topo,
                {
                  backgroundColor: cores.superficie3,
                  borderBottomColor: cores.bordaCampo,
                  paddingTop: espaco(1) + margem.top,
                },
              ]}
            >
              <Texto
                variante="bloco"
                nivel={2}
                numerico={total > 1}
                style={estilos.titulo}
                numberOfLines={1}
              >
                {total > 1 ? textoDaPosicao(indice, total) : titulo}
              </Texto>
              <View {...({ dataSet: { fecharVisualizador: "sim" } } as object)}>
                <IconeBotao
                  Icone={X}
                  rotulo="Fechar"
                  aoTocar={aoFechar}
                  moldura
                />
              </View>
            </View>
            <GestureDetector gesture={deslize}>
              <View
                style={estilos.palco}
                onLayout={(e) =>
                  setMedida({
                    largura: Math.floor(e.nativeEvent.layout.width),
                    altura: Math.floor(e.nativeEvent.layout.height),
                  })
                }
              >
                {area.largura > 0 && area.altura > 0 ? (
                  <FotoNoPalco
                    chave={`visualizador:${atual.chave}`}
                    carregar={atual.carregar}
                    descricao={atual.descricao}
                    largura={area.largura}
                    altura={area.altura}
                  />
                ) : null}
                {total > 1 ? (
                  <>
                    <SetaDoPalco
                      Icone={ChevronLeft}
                      rotulo="Foto anterior"
                      motivo="Esta é a primeira foto."
                      lado="esquerda"
                      desabilitada={vizinho(indice, total, -1) === null}
                      aoTocar={() => ir(-1)}
                    />
                    <SetaDoPalco
                      Icone={ChevronRight}
                      rotulo="Próxima foto"
                      motivo="Esta é a última foto."
                      lado="direita"
                      desabilitada={vizinho(indice, total, 1) === null}
                      aoTocar={() => ir(1)}
                    />
                  </>
                ) : null}
              </View>
            </GestureDetector>
          </View>
        </GestureHandlerRootView>
      </ComMargemDaJanela>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  topo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: espaco(1.5),
    paddingLeft: espaco(2),
    paddingRight: espaco(1.5),
    paddingBottom: espaco(1),
    borderBottomWidth: LINHA_DA_FAIXA,
  },
  titulo: { flexShrink: 1 },
  palco: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});

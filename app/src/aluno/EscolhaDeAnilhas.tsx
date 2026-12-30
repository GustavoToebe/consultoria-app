import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ANILHAS_POR_SUPORTE_MAXIMO, type AnilhaNoSuporte } from '../dominio/aparelho';
import { ANILHAS_COMUNS } from '../dominio/cargasPossiveis';
import { numeroParaTela } from '../dominio/formatos';
import { unidadeColada } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoPrincipal, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { coresDaSelecao } from '../ui/selecao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { OutroPeso } from './conta/FolhaMinhaAcademia';

/** Nove pesos e o "Outro" fecham duas linhas de cinco; o que não cabe se digita no "Outro". */
const PESOS_NA_GRADE = 9;

/**
 * A grade de anilhas (kg) da folha "Carga e ajustes" e das etapas do Cluster e do Rest-pause: cada toque num peso põe mais uma
 * e o selo diz quantas; embaixo, um botão por peso posto tira uma por vez e "Limpar" tira todas. Os pesos são os da Minha
 * academia ou, sem ela, os comuns. `de` diz de onde são, só para o leitor de tela ("do lado esquerdo").
 */
export function EscolhaDeAnilhas({ rotulo, acao, de, anilhas, aoTocar, aoLimpar }: {
  rotulo: string;
  /** À direita do rótulo ("Minhas anilhas"). */
  acao?: ReactNode;
  de: string;
  anilhas: readonly AnilhaNoSuporte[];
  /** Mais uma (`1`) ou menos uma (`-1`) desse peso. */
  aoTocar: (kg: number, delta: 1 | -1) => void;
  aoLimpar: () => void;
}) {
  const { cores, preferencias } = useTema();
  const [digitando, setDigitando] = useState(false);
  const daAcademia = preferencias.academia?.anilhasKg;
  const pesos = [...(daAcademia?.length ? daAcademia : ANILHAS_COMUNS)].sort((a, b) => b - a).slice(0, PESOS_NA_GRADE);
  const cheio = anilhas.length >= ANILHAS_POR_SUPORTE_MAXIMO;
  const selo = coresDoBotaoPrincipal(cores);
  const tecla = (escolhida: boolean, bloqueada = false) => {
    const c = coresDaSelecao(cores, escolhida);
    return (estado: { pressed: boolean }) => [estilos.tecla, { backgroundColor: sobre(estado) && !bloqueada ? cores.sobre : c.fundo, borderColor: escolhida ? cores.texto : c.borda, opacity: bloqueada ? 0.5 : 1 }];
  };
  return (
    <View role="group" aria-label={`${rotulo} ${de}`} style={estilos.bloco}>
      <View style={estilos.topo}>
        <Texto variante="rotulo" cor={cores.texto} style={estilos.rotulo}>{rotulo}</Texto>
        {acao}
      </View>
      <View style={estilos.grade}>
        {pesos.map((kg) => {
          const quantidade = anilhas.find((a) => a.kg === kg)?.quantidade ?? 0;
          // No teto de pesos diferentes, só os que já estão na lista ainda somam (o "Outro" diz o limite).
          const bloqueada = cheio && !quantidade;
          return (
            <View key={kg} style={estilos.celula}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Adicionar anilha de ${numeroParaTela(kg)} kg ${de}${quantidade ? `, ${quantidade} agora` : ''}`}
                disabled={bloqueada} accessibilityState={{ disabled: bloqueada }} onPress={() => aoTocar(kg, 1)} style={tecla(quantidade > 0, bloqueada)}>
                <Texto style={estilos.peso}>{numeroParaTela(kg)}</Texto>
              </Pressable>
              {quantidade ? (
                <View aria-hidden pointerEvents="none" style={[estilos.selo, { backgroundColor: selo.fundo }]}>
                  <Texto numerico style={estilos.quantidade} cor={selo.texto}>{quantidade}×</Texto>
                </View>
              ) : null}
            </View>
          );
        })}
        <View style={estilos.celula}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Outro peso de anilha ${de}`} aria-expanded={digitando} accessibilityState={{ expanded: digitando }}
            onPress={() => setDigitando(!digitando)} style={tecla(digitando)}>
            <Texto style={estilos.outro}>Outro</Texto>
          </Pressable>
        </View>
      </View>
      {digitando ? (
        <OutroPeso autoFocus rotulo="Peso da anilha" rotuloAcessivel={`Peso da anilha ${de}`} lista={anilhas.map((a) => a.kg)} maximo={ANILHAS_POR_SUPORTE_MAXIMO} aoAdicionar={(kg) => aoTocar(kg, 1)} />
      ) : null}
      {anilhas.length ? (
        <View style={estilos.postas}>
          {anilhas.map((a) => (
            <Pressable key={a.kg} accessibilityRole="button" accessibilityLabel={`Tirar uma anilha de ${numeroParaTela(a.kg)} kg ${de}`} onPress={() => aoTocar(a.kg, -1)}
              style={(estado) => [estilos.posta, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.borda }]}>
              <Texto style={estilos.textoDaPosta}>{unidadeColada(`${a.quantidade > 1 ? `${a.quantidade} × ` : ''}${numeroParaTela(a.kg)} kg`)}</Texto>
              <X size={16} color={cores.textoSuave} strokeWidth={2} />
            </Pressable>
          ))}
          <View style={estilos.limpar}>
            <Botao rotulo="Limpar" rotuloAcessivel={`Limpar as anilhas ${de}`} tipo="fantasma" tamanho="pequeno" aoTocar={aoLimpar} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  rotulo: { flexShrink: 1 },
  // Cinco por linha em qualquer largura: a célula é 20% e o vão é o recuo dela.
  grade: { flexDirection: 'row', flexWrap: 'wrap', margin: -espaco(0.5) },
  celula: { width: '20%', padding: espaco(0.5) },
  tecla: { minHeight: ALVO_TOQUE + espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  peso: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22 },
  // 12, e não 13: com a letra maior em 320 px a palavra ainda cabe inteira na tecla.
  outro: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 18 },
  selo: { position: 'absolute', top: -espaco(0.5), right: -espaco(0.25), minWidth: 26, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 11, alignItems: 'center' },
  quantidade: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 18 },
  postas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  posta: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5) },
  textoDaPosta: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  limpar: { marginLeft: 'auto' },
});

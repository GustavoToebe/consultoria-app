import { Minus, Plus } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';

import type { AnilhaNoSuporte } from '../dominio/aparelho';
import { numeroParaTela } from '../dominio/formatos';
import { indiceDaPlaca, janelaDaPilha, kgDasPlacas, placaVizinha, type PesosDaMaquina } from '../dominio/pilhaDaMaquina';
import { numeroDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/**
 * A pilha da máquina de pino como ela é: as anilhas em cima, cinco placas à vista com a escolhida no meio e o pino nela; as que
 * sobem ficam mais claras. Tocar numa placa a escolhe; − e + andam uma. Para o leitor de tela é um controle de ajuste só: o que
 * está dentro fica escondido dele e fora do Tab (no teclado, setas, Home e End).
 */
export function PilhaDaMaquina({ rotulo, pesos, kg, anilhas, aoEscolher }: {
  rotulo: string;
  pesos: PesosDaMaquina;
  /** O peso no pino, em kg; fora das placas (digitado) não marca nenhuma. */
  kg: number | null;
  anilhas: readonly AnilhaNoSuporte[];
  aoEscolher: (indice: number) => void;
}) {
  const { cores, modo } = useTema();
  const unidade = useUnidadeDeCarga();
  const kgs = kgDasPlacas(pesos, unidade);
  const total = kgs.length;
  const escolhida = indiceDaPlaca(kgs, kg);
  const meio = escolhida >= 0 ? escolhida : placaVizinha(kgs, kg, 1);
  const { inicio, fim, acima, abaixo } = janelaDaPilha(total, meio);
  const ir = (i: number) => aoEscolher(Math.max(0, Math.min(total - 1, i)));
  const andar = (sentido: 1 | -1) => ir(placaVizinha(kgs, kg, sentido));
  const texto = escolhida < 0 ? `Nenhuma placa escolhida, ${total} placas`
    : `${numeroDaCarga(kgs[escolhida]!, unidade)} ${unidade === 'lb' ? 'libras' : 'quilos'}, placa ${escolhida + 1} de ${total}`;

  const aoTeclar = (ev: { key: string; preventDefault?: () => void }) => {
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') andar(1);
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') andar(-1);
    else if (ev.key === 'Home') ir(0);
    else if (ev.key === 'End') ir(total - 1);
    else return;
    ev.preventDefault?.();
  };
  const aoAcessibilidade = (ev: AccessibilityActionEvent) => {
    if (ev.nativeEvent.actionName === 'increment') andar(1);
    if (ev.nativeEvent.actionName === 'decrement') andar(-1);
  };

  const claro = modo === 'CLARO';
  const [solta, parada] = claro ? [cores.superficie, cores.superficie3] : [cores.superficie3, cores.superficie2];
  const botao = (sentido: 1 | -1) => (
    <Pressable testID={sentido > 0 ? 'placa-mais' : 'placa-menos'} tabIndex={-1} aria-hidden onPress={() => andar(sentido)}
      style={(estado) => [estilos.botao, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie }]}>
      {sentido > 0 ? <Plus size={20} color={cores.texto} strokeWidth={2} /> : <Minus size={20} color={cores.texto} strokeWidth={2} />}
    </Pressable>
  );
  const barra = (conteudo: string, fundo: string) => (
    <View style={estilos.linha}>
      <View style={estilos.lugar} />
      <View style={[estilos.barra, { backgroundColor: fundo, borderColor: cores.divisor }]}><Texto variante="pequeno" style={estilos.centrado}>{conteudo}</Texto></View>
      <View style={estilos.lugar} />
    </View>
  );

  return (
    <View testID="pilha" accessible accessibilityRole="adjustable" accessibilityLabel={rotulo}
      aria-valuemin={1} aria-valuemax={total} aria-valuenow={meio + 1} aria-valuetext={texto}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={aoAcessibilidade}
      {...(Platform.OS === 'web' ? { tabIndex: 0 as const, onKeyDown: aoTeclar } : {})}
      style={estilos.pilha}>
      <View pointerEvents="none" style={[estilos.haste, estilos.hasteEsquerda, { backgroundColor: cores.divisor }]} />
      <View pointerEvents="none" style={[estilos.haste, estilos.hasteDireita, { backgroundColor: cores.divisor }]} />
      {anilhas.map((a) => (
        <View key={a.kg} style={[estilos.anilha, { backgroundColor: cores.texto }]}>
          <Texto numerico variante="pequeno" cor={cores.fundo} style={estilos.centrado}>{a.quantidade > 1 ? `${a.quantidade} × ` : ''}{numeroParaTela(a.kg, 2)}</Texto>
        </View>
      ))}
      {acima ? barra(`mais ${acima} acima`, escolhida >= 0 ? solta : parada) : null}
      {pesos.placas.slice(inicio, fim).map((placa, j) => {
        const i = inicio + j;
        const sel = i === escolhida;
        const sobe = i <= escolhida;
        const outra = unidade === 'lb' ? `${numeroParaTela(placa.kg, 2)} kg` : pesos.unidade === 'lb' ? `${numeroParaTela(placa.escrito, 2)} lb` : '';
        return (
          <View key={i} style={estilos.linha}>
            {i === meio ? botao(-1) : <View style={estilos.lugar} />}
            <Pressable testID={`placa-${i + 1}`} tabIndex={-1} aria-hidden onPress={() => ir(i)}
              style={[estilos.placa, { backgroundColor: sobe ? solta : parada, borderColor: sel ? cores.texto : sobe ? cores.bordaCampo : cores.divisor }, sel && estilos.escolhida]}>
              <Texto numerico variante="pequeno" style={estilos.outra}>{outra}</Texto>
              <View style={[estilos.furo, sel ? { backgroundColor: cores.acao, borderColor: cores.acao } : { backgroundColor: cores.fundo, borderColor: cores.bordaCampo }]}>
                {sel ? <View style={[estilos.pino, { backgroundColor: cores.fundo }]} /> : null}
              </View>
              <Texto numerico cor={sobe ? cores.texto : cores.textoSuave} style={estilos.valor}>{numeroDaCarga(kgs[i]!, unidade)}</Texto>
            </Pressable>
            {i === meio ? botao(1) : <View style={estilos.lugar} />}
          </View>
        );
      })}
      {abaixo ? barra(`mais ${abaixo} embaixo`, parada) : null}
    </View>
  );
}

const HASTE = ALVO_TOQUE + espaco(1) + espaco(3);
const estilos = StyleSheet.create({
  pilha: { alignSelf: 'center', width: '100%', maxWidth: 400, gap: 2, paddingVertical: espaco(1), borderRadius: RAIO_CONTROLE },
  haste: { position: 'absolute', top: 0, bottom: 0, width: 6, borderRadius: 3 },
  hasteEsquerda: { left: HASTE },
  hasteDireita: { right: HASTE },
  anilha: { alignSelf: 'center', minWidth: 96, borderRadius: 4, paddingHorizontal: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  lugar: { width: ALVO_TOQUE },
  botao: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  barra: { flex: 1, marginHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE / 2 },
  centrado: { textAlign: 'center' },
  placa: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5) },
  escolhida: { minHeight: ALVO_TOQUE + espaco(1), borderWidth: 2 },
  outra: { flex: 1 },
  furo: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pino: { width: 6, height: 6, borderRadius: 3 },
  valor: { flex: 1, textAlign: 'right', fontFamily: fontes.negrito, fontSize: 18, lineHeight: 24 },
});

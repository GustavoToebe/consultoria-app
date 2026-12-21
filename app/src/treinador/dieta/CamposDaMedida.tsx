import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { numeroParaTela } from '../../dominio/formatos';
import { mascaraDaMedida, numeroDaMedida, PASSO_DAS_MEDIDAS, passoDaQuantidade } from '../../dominio/medidaCaseira';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Número da medida caseira (peso de 1 medida, quantas): a máscara deixa entrar só algarismos e uma vírgula, então não há
 * "Número inválido" depois de digitar; "1," a caminho de "1,5" já vale 1. Guarda o texto enquanto a pessoa digita e
 * acompanha a mudança de fora (chip de medida cadastrada, "−"/"+"). Teclado decimal no celular.
 */
export function CampoDaMedida({ rotulo, rotuloAcessivel, rotuloOculto, valor, aoMudar, sufixo }: {
  rotulo: string;
  /** Nome lido pelo leitor de tela; começa pelo rótulo visível (WCAG 2.5.3). */
  rotuloAcessivel?: string;
  rotuloOculto?: boolean;
  valor: number | null;
  aoMudar: (valor: number | null) => void;
  /** A unidade dentro da caixa ("g", "ml"); fora do nome acessível. */
  sufixo?: string;
}) {
  const [texto, setTexto] = useState(valor === null ? '' : numeroParaTela(valor));
  const [anterior, setAnterior] = useState(valor);
  if (valor !== anterior) {
    // Valor mudou por fora: o campo acompanha (estado derivado de prop, padrão do React).
    setAnterior(valor);
    if (numeroDaMedida(texto) !== valor) setTexto(valor === null ? '' : numeroParaTela(valor));
  }
  const mudar = (digitado: string) => {
    const t = mascaraDaMedida(digitado);
    const n = numeroDaMedida(t);
    setTexto(t);
    setAnterior(n);
    aoMudar(n);
  };
  return (
    <Campo rotulo={rotulo} rotuloAcessivel={rotuloAcessivel} rotuloOculto={rotuloOculto} numerico valor={texto} aoMudar={mudar}
      sufixo={sufixo} keyboardType="decimal-pad" inputMode="decimal" maxLength={8} selectTextOnFocus />
  );
}

/** "Quantas medidas" como `[−] 1 [+]`, de meia em meia medida (aceita digitar 1,5); o "−" para em ½, com o motivo. */
export function QuantasMedidas({ valor, aoMudar }: { valor: number | null; aoMudar: (valor: number | null) => void }) {
  const { cores } = useTema();
  const noMinimo = valor !== null && valor <= PASSO_DAS_MEDIDAS;
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>Quantas medidas</Texto>
      <View style={estilos.linha}>
        <BotaoDoPasso sentido={-1} desabilitado={noMinimo} aoTocar={() => aoMudar(passoDaQuantidade(valor, -1))} />
        <View style={estilos.numero}>
          <CampoDaMedida rotulo="Quantas medidas" rotuloOculto valor={valor} aoMudar={aoMudar} />
        </View>
        <BotaoDoPasso sentido={1} aoTocar={() => aoMudar(passoDaQuantidade(valor, 1))} />
      </View>
    </View>
  );
}

function BotaoDoPasso({ sentido, desabilitado, aoTocar }: { sentido: 1 | -1; desabilitado?: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const cinza = coresDoDesabilitado(cores);
  const Icone = sentido === 1 ? Plus : Minus;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${sentido === 1 ? 'Aumentar' : 'Diminuir'} meia medida`}
      accessibilityState={{ disabled: !!desabilitado }} aria-disabled={!!desabilitado} disabled={desabilitado}
      accessibilityHint={desabilitado ? 'O mínimo é meia medida.' : undefined} onPress={aoTocar}
      style={(estado) => [estilos.passo, desabilitado
        ? { borderColor: cinza.borda, backgroundColor: cinza.fundo }
        : { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.campo }]}>
      <Icone size={20} color={desabilitado ? cinza.texto : cores.texto} strokeWidth={2.5} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  numero: { flex: 1, minWidth: 56 },
  passo: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
});

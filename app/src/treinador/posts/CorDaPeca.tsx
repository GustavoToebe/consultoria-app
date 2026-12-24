import { Pipette } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { SeletorDeCorPersonalizada } from '../../ui/SeletorDeCorPersonalizada';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * Uma cor da peça, com o nome dela e o código: abre o seletor livre. Não é o `BotaoCorPersonalizada` porque ali o nome é
 * sempre "Personalizada", e aqui são três cores lado a lado.
 */
export function CorDaPeca({ nome, cor, aoMudar, previa }: { nome: string; cor: string; aoMudar: (hex: string) => void; previa: (hex: string, largura: number) => ReactNode }) {
  const { cores } = useTema();
  const botao = useRef<View>(null);
  const [ancora, setAncora] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const abrir = () => botao.current?.measureInWindow((x, y, w, h) => setAncora({ x, y, w, h }));
  const fechar = () => {
    setAncora(null);
    if (Platform.OS === 'web') setTimeout(() => (botao.current as unknown as HTMLElement | null)?.focus?.(), 0);
  };
  return (
    <>
      <Pressable ref={botao} accessibilityRole="button" accessibilityLabel={`Cor ${nome.toLowerCase()}: ${cor}`} aria-haspopup="dialog" aria-expanded={ancora !== null} onPress={abrir}
        style={(estado) => [estilos.linha, { borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2 }]}>
        <View style={[estilos.amostra, { backgroundColor: cor, borderColor: cores.bordaCampo }]} />
        <Texto variante="rotulo" cor={cores.texto} style={estilos.nome}>{nome}</Texto>
        <Texto variante="pequeno">{cor.toUpperCase()}</Texto>
        <Pipette size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
      </Pressable>
      {ancora ? (
        <SeletorDeCorPersonalizada ancora={ancora} area={ancora} cor={cor} previa={previa} aoMudar={() => undefined} aoCancelar={fechar}
          aoAplicar={(hex) => { fechar(); aoMudar(hex); }} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  amostra: { width: 24, height: 24, borderRadius: 12, borderWidth: 1 },
  nome: { flex: 1 },
});

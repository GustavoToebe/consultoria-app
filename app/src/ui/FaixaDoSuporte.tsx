import { LifeBuoy } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { textoDaFaixaDoSuporte } from '../dominio/sessaoDeSuporte';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from './Botao';
import { Texto } from './Texto';

/**
 * Faixa de toda tela do treinador enquanto a sessão de suporte da Central durar: quem é o operador, que cada ação fica na auditoria, e o
 * "Sair do suporte" (encerra no servidor e volta para a entrada). Fora do suporte não desenha nada. Âmbar = situação que pede
 * cuidado (guia de cor 4.3); o texto diz o que é, o ícone não fala sozinho.
 */
export function FaixaDoSuporte() {
  const { suporte, sair } = useSessao();
  const { cores } = useTema();
  const [saindo, setSaindo] = useState(false);
  if (!suporte) return null;
  return (
    <View accessibilityRole="summary" style={[estilos.faixa, { backgroundColor: cores.superficie3, borderBottomColor: cores.atencao }]}>
      <LifeBuoy size={18} color={cores.atencao} strokeWidth={2.25} aria-hidden />
      <View style={estilos.textos}>
        <Texto variante="subtitulo">{textoDaFaixaDoSuporte(suporte.operadorNome)}</Texto>
        <Texto variante="pequeno">Cada ação fica na auditoria da consultoria com o seu nome.</Texto>
      </View>
      <Botao rotulo="Sair do suporte" tipo="secundario" tamanho="pequeno" carregando={saindo}
        aoTocar={() => { setSaindo(true); void sair().finally(() => setSaindo(false)); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  faixa: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5),
    paddingHorizontal: espaco(2), paddingVertical: espaco(1), borderBottomWidth: 1,
  },
  textos: { flex: 1, minWidth: 180 },
});

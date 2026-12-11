import { ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AVISO_CURTO_DA_LEITURA_POR_IMAGEM, AVISO_DA_LEITURA_POR_IMAGEM } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/**
 * Aviso de privacidade da leitura por imagem (4.2) antes do envio (10/12): uma linha com o ícone e o essencial (o que vai
 * inteiro ao provedor e o "não envie fotos de corpo") e "Saiba mais", que abre o texto inteiro de sempre logo embaixo.
 * Antes ocupava a largura toda como alerta, o tempo todo. Depois do envio o mesmo texto fica no ⓘ ao lado de "Adicionar
 * arquivos" (`DicaDeTexto`).
 */
export function AvisoDePrivacidade() {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  return (
    <View style={estilos.aviso}>
      <View style={estilos.linha}>
        <ShieldAlert size={16} color={cores.atencao} aria-hidden />
        <Texto variante="pequeno" cor={cores.texto} style={estilos.encolher}>{AVISO_CURTO_DA_LEITURA_POR_IMAGEM}</Texto>
        <Botao rotulo={aberto ? 'Ver menos' : 'Saiba mais'} rotuloAcessivel={aberto ? 'Ver menos do aviso de privacidade' : 'Saiba mais sobre o aviso de privacidade'}
          tipo="fantasma" tamanho="pequeno" aoTocar={() => setAberto(!aberto)} />
      </View>
      {aberto ? <Texto variante="pequeno" style={estilos.inteiro}>{AVISO_DA_LEITURA_POR_IMAGEM}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { alignItems: 'center', gap: espaco(0.5), maxWidth: '100%' },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', columnGap: espaco(1) },
  encolher: { flexShrink: 1, textAlign: 'center' },
  inteiro: { maxWidth: LARGURA_TEXTO_CORRIDO, textAlign: 'center' },
});

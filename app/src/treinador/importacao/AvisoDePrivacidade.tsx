import { ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AVISO_CURTO_DA_LEITURA_POR_IMAGEM, AVISO_CURTO_DO_TEXTO_COLADO, AVISO_DA_LEITURA_POR_IMAGEM, AVISO_DO_TEXTO_COLADO } from '../../dominio/importacaoAssistida';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/**
 * Aviso de privacidade da leitura por imagem (4.2) antes do envio (10/12): uma linha com o ícone e o essencial (o que vai
 * inteiro ao provedor e o "não envie fotos de corpo") e "Saiba mais", que abre o texto inteiro de sempre logo embaixo.
 * Antes ocupava a largura toda como alerta, o tempo todo. Depois do envio o mesmo texto fica no ⓘ ao lado de "Adicionar
 * arquivos" (`DicaDeTexto`). `naLista` (22/12, "Trazer pronto"): alinhado aos itens da `ListaComIcones` acima dele, com o
 * "Saiba mais" na mesma linha.
 */
export function AvisoDePrivacidade({ naLista = false, doTexto = false }: { naLista?: boolean; doTexto?: boolean }) {
  const curto = doTexto ? AVISO_CURTO_DO_TEXTO_COLADO : AVISO_CURTO_DA_LEITURA_POR_IMAGEM;
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  return (
    <View style={naLista ? estilos.avisoNaLista : estilos.aviso}>
      <View style={naLista ? estilos.linhaNaLista : estilos.linha}>
        {naLista ? (
          <View style={estilos.itemNaLista}>
            <View><ShieldAlert size={18} color={cores.atencao} aria-hidden /></View>
            <Texto variante="pequeno" style={estilos.flexivel}>{curto}</Texto>
          </View>
        ) : (
          <>
            <ShieldAlert size={16} color={cores.atencao} aria-hidden />
            <Texto variante="pequeno" cor={cores.texto} style={estilos.encolher}>{curto}</Texto>
          </>
        )}
        <Botao rotulo={aberto ? 'Ver menos' : 'Saiba mais'} rotuloAcessivel={aberto ? 'Ver menos do aviso de privacidade' : 'Saiba mais sobre o aviso de privacidade'}
          tipo="fantasma" tamanho="pequeno" aoTocar={() => setAberto(!aberto)} />
      </View>
      {aberto ? <Texto variante="pequeno" style={naLista ? estilos.inteiroNaLista : estilos.inteiro}>{doTexto ? AVISO_DO_TEXTO_COLADO : AVISO_DA_LEITURA_POR_IMAGEM}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { alignItems: 'center', gap: espaco(0.5), maxWidth: '100%' },
  linha: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', columnGap: espaco(1) },
  encolher: { flexShrink: 1, textAlign: 'center' },
  // Os recuos da `ListaComIcones`: ícone de 18 e vão de 12.
  avisoNaLista: { gap: espaco(0.5) },
  linhaNaLista: { flexDirection: 'row', alignItems: 'center', columnGap: espaco(1) },
  itemNaLista: { flexDirection: 'row', alignItems: 'flex-start', columnGap: espaco(1.5), flexShrink: 1 },
  flexivel: { flexShrink: 1 },
  inteiroNaLista: { marginLeft: 18 + espaco(1.5), maxWidth: LARGURA_TEXTO_CORRIDO },
  inteiro: { maxWidth: LARGURA_TEXTO_CORRIDO, textAlign: 'center' },
});

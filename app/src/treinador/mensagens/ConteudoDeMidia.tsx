import { Smartphone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { MensagemDaConversa } from '../../api/tipos';
import { nomeDoTipo } from '../../dominio/mensagens';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** O balão do que não é texto. Encaixe do T-003 (mídia): por ora diz o que é e onde ver. */
export function ConteudoDeMidia({ mensagem: m }: { mensagem: MensagemDaConversa }) {
  const { cores } = useTema();
  return (
    <>
      <View style={estilos.tipo}>
        <Smartphone size={18} color={cores.textoSuave} aria-hidden />
        <View style={estilos.textos}>
          <Texto style={estilos.nome}>{nomeDoTipo(m.tipo)}</Texto>
          <Texto variante="pequeno">Veja no celular</Texto>
        </View>
      </View>
      {m.texto ? <Texto selectable>{m.texto}</Texto> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  tipo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textos: { flexShrink: 1 },
  nome: { fontFamily: fontes.medio },
});

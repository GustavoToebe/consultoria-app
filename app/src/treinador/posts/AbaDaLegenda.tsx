import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { LIMITES_DO_POST } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';

/** A legenda para colar na rede social: não sai na imagem. */
export function AbaDaLegenda({ legenda, linhas = 10, aoMudar }: { legenda: string; linhas?: number; aoMudar: (legenda: string) => void }) {
  const { avisar } = useAviso();
  const copiar = () => {
    Clipboard.setStringAsync(legenda.trim()).then(
      (ok) => (ok === false ? avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo') : avisar('Legenda copiada.', 'sucesso')),
      () => avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo'),
    );
  };
  return (
    <View style={estilos.bloco}>
      <Campo rotulo="Legenda" valor={legenda} aoMudar={aoMudar} linhas={linhas} maxLength={LIMITES_DO_POST.legenda}
        ajuda={`${legenda.length} de ${LIMITES_DO_POST.legenda}. Copie e cole na rede social ao publicar.`} />
      <Botao rotulo="Copiar legenda" Icone={Copy} tipo="secundario" aoTocar={copiar} desabilitado={!legenda.trim()} motivo="Escreva a legenda primeiro." />
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1.5) } });

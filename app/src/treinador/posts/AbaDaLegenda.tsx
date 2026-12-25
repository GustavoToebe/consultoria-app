import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { hashtagsDe, hashtagsDemais, hashtagsEscritas, legendaParaColar, LIMITES_DO_POST } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';

/** A legenda e as hashtags para colar na rede social: não saem na imagem. */
export function AbaDaLegenda({ legenda, hashtags, linhas = 10, aoMudar, aoMudarHashtags }: {
  legenda: string; hashtags: readonly string[]; linhas?: number; aoMudar: (legenda: string) => void; aoMudarHashtags: (hashtags: string[]) => void;
}) {
  const { avisar } = useAviso();
  // O que está sendo digitado (o espaço, o "#" sozinho) vale enquanto dá as hashtags do post; se elas mudarem por fora, valem elas.
  const [digitado, setDigitado] = useState('');
  const escritas = hashtagsEscritas(hashtags);
  const noCampo = hashtagsEscritas(hashtagsDe(digitado)) === escritas ? digitado : escritas;
  const paraColar = legendaParaColar(legenda, hashtags);
  const copiar = () => {
    Clipboard.setStringAsync(paraColar).then(
      (ok) => (ok === false ? avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo') : avisar('Legenda copiada.', 'sucesso')),
      () => avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo'),
    );
  };
  return (
    <View style={estilos.bloco}>
      <Campo rotulo="Legenda" valor={legenda} aoMudar={aoMudar} linhas={linhas} maxLength={LIMITES_DO_POST.legenda}
        ajuda={`${legenda.length} de ${LIMITES_DO_POST.legenda}. Copie e cole na rede social ao publicar.`} />
      <Campo rotulo="Hashtags" valor={noCampo} aoMudar={(texto) => { setDigitado(texto); aoMudarHashtags(hashtagsDe(texto)); }} autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false}
        erro={hashtagsDemais(hashtags) ? `Deixe até ${LIMITES_DO_POST.hashtags} hashtags. Agora são ${hashtags.length}.` : null}
        ajuda={hashtags.length ? `Vão embaixo da legenda: ${escritas}` : `Até ${LIMITES_DO_POST.hashtags}, separadas por espaço. Vão embaixo da legenda.`} />
      <Botao rotulo="Copiar legenda" Icone={Copy} tipo="secundario" aoTocar={copiar} desabilitado={!paraColar} motivo="Escreva a legenda primeiro." />
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1.5) } });

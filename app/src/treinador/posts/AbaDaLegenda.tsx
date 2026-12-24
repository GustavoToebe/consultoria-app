import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import type { Ref } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import type { DadosDoPost } from '../../api/posts';
import { LIMITES_DO_POST } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';

/** A legenda para colar na rede social e o que organiza o rascunho (não sai na imagem). */
export function AbaDaLegenda({ rascunho, erroNoNome, nomeRef, aoMudar }: {
  rascunho: DadosDoPost; erroNoNome: string | null; nomeRef: Ref<TextInput>; aoMudar: (mudanca: Partial<DadosDoPost>) => void;
}) {
  const { avisar } = useAviso();
  const legenda = rascunho.legenda ?? '';
  const copiar = () => {
    Clipboard.setStringAsync(legenda.trim()).then(
      (ok) => (ok === false ? avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo') : avisar('Legenda copiada.', 'sucesso')),
      () => avisar('Não foi possível copiar. Selecione o texto e copie.', 'perigo'),
    );
  };
  return (
    <View style={estilos.bloco}>
      <View style={estilos.legenda}>
        <Campo rotulo="Legenda" valor={legenda} aoMudar={(v) => aoMudar({ legenda: v })} linhas={7} maxLength={LIMITES_DO_POST.legenda}
          ajuda={`${legenda.length} de ${LIMITES_DO_POST.legenda}. Copie e cole na rede social ao publicar.`} />
        <Botao rotulo="Copiar legenda" Icone={Copy} tipo="secundario" aoTocar={copiar} desabilitado={!legenda.trim()} motivo="Escreva a legenda primeiro." />
      </View>
      <Campo ref={nomeRef} rotulo="Nome do post" valor={rascunho.titulo} aoMudar={(titulo) => aoMudar({ titulo })} erro={erroNoNome} maxLength={LIMITES_DO_POST.titulo} ajuda="Só para você achar na lista. Não sai na imagem." />
      <Campo rotulo="Objetivo (opcional)" valor={rascunho.objetivo ?? ''} aoMudar={(objetivo) => aoMudar({ objetivo })} maxLength={LIMITES_DO_POST.curto} placeholder="Ex.: divulgar vagas" />
      <Campo rotulo="Público (opcional)" valor={rascunho.publico ?? ''} aoMudar={(publico) => aoMudar({ publico })} maxLength={LIMITES_DO_POST.curto} placeholder="Ex.: quem ainda não é aluno" />
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(2.5) }, legenda: { gap: espaco(1.5) } });

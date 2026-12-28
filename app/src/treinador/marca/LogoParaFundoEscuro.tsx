import { Image } from 'expo-image';
import { ImagePlus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import { MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { ESCURO, espaco, RAIO } from '../../tema/tokens';
import { AreaDeEnvio, ErrosDoEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { LOGO_MAXIMO, useEnvioDaLogo } from './useEnvioDaLogo';

/** A segunda logo, opcional, dos posts e da imagem de antes e depois: entra no lugar da principal quando o fundo é escuro. */
export function LogoParaFundoEscuro({ url, aoMudar }: {
  url: string | null;
  aoMudar: (url: string | null) => void;
}) {
  const { avisar } = useAviso();
  const [confirmar, setConfirmar] = useState(false);
  const envio = useEnvioDaLogo({
    escura: true,
    aoEnviar: (marca) => { aoMudar(marca.logoEscuraUrl ?? null); avisar('Logo para fundo escuro enviada.', 'sucesso'); },
    aoRemover: () => { aoMudar(null); avisar('Logo para fundo escuro removida. Voltam a usar a principal os posts e o antes e depois.', 'sucesso'); },
  });
  return (
    <SecaoRecolhivel titulo="Logo para fundo escuro" resumo={url ? 'Enviada. Usada em fundo escuro.' : 'Opcional. Usada em fundo escuro.'}>
      <View style={estilos.corpo}>
        <Texto variante="suave">Envie uma versão clara se a sua logo some no escuro. Ela sai nos posts e no antes e depois com fundo escuro; no app continua a principal.</Texto>
        {url ? (
          <>
            <View accessibilityRole="image" accessibilityLabel="Logo para fundo escuro" style={[estilos.quadro, { backgroundColor: ESCURO.fundo, borderColor: ESCURO.borda }]}>
              <Image source={{ uri: urlDaApi(url) }} style={estilos.logo} contentFit="contain" />
            </View>
            <View style={estilos.botoes}>
              <Botao rotulo="Trocar" rotuloAcessivel="Trocar logo para fundo escuro" tipo="secundario" Icone={ImagePlus} carregando={envio.enviando} desabilitado={envio.foraDoTeste}
                motivo={envio.foraDoTeste ? MENSAGEM_FORA_DO_TESTE : undefined} aoTocar={() => void envio.escolher()} />
              <Botao rotulo="Remover" rotuloAcessivel="Remover logo para fundo escuro" tipo="perigo" Icone={Trash2} aoTocar={() => setConfirmar(true)} />
            </View>
            <ErrosDoEnvio erros={envio.erros} />
          </>
        ) : (
          <AreaDeEnvio testID="area-da-logo-escura" Icone={ImagePlus} oQue="a logo para fundo escuro" botao="Enviar logo para fundo escuro" formatos="PNG ou JPEG" limite={`até ${LOGO_MAXIMO / 1024} KB`}
            aoEscolher={() => void envio.escolher()} aoSoltar={([solto]) => envio.soltar(solto)} carregando={envio.enviando} desabilitada={envio.foraDoTeste} motivo={MENSAGEM_FORA_DO_TESTE} erros={envio.erros} />
        )}
      </View>
      <PainelConfirmacao visivel={confirmar} titulo="Remover a logo para fundo escuro?" mensagem="Os posts e o antes e depois com fundo escuro voltam a usar a logo principal." rotuloConfirmar="Remover logo" perigo
        aoConfirmar={() => { setConfirmar(false); envio.remover(); }} aoCancelar={() => setConfirmar(false)} />
    </SecaoRecolhivel>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  quadro: { alignItems: 'center', justifyContent: 'center', padding: espaco(2), borderWidth: 1, borderRadius: RAIO },
  logo: { width: 160, height: 64 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});

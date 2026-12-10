import { Download, Share } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { instalarPwa, useEstadoPwa } from './estadoPwa';

/**
 * Cartão de instalação do PWA em Aparência e preferências.
 * Renderiza `null` no app nativo, quando já está instalado ou quando o navegador não oferece instalação.
 */
export function CartaoInstalarPwa() {
  const { instalado, podeInstalar, iosSafari, instalando } = useEstadoPwa();
  const [guiaIosAberto, setGuiaIosAberto] = useState(false);

  if (instalado || (!podeInstalar && !iosSafari)) {
    return null;
  }

  return (
    <>
      <View testID="cartao-instalar-pwa">
        <Cartao titulo="Aplicativo neste aparelho">
          {podeInstalar ? (
            <View style={estilos.corpo}>
              <Texto variante="suave">
                Instale o Overtraining para abrir pelo ícone na tela inicial ou na área de trabalho, em janela própria, como um aplicativo.
              </Texto>
              <Botao
                tipo="secundario"
                rotulo="Instalar aplicativo"
                Icone={Download}
                carregando={instalando}
                aoTocar={() => {
                  void instalarPwa();
                }}
              />
            </View>
          ) : (
            <View style={estilos.corpo}>
              <Texto variante="suave">
                Adicione o Overtraining à tela inicial do seu aparelho para abrir pelo ícone, em janela própria, como um aplicativo.
              </Texto>
              <Botao
                tipo="secundario"
                rotulo="Como instalar no iPhone/iPad"
                Icone={Share}
                aoTocar={() => setGuiaIosAberto(true)}
              />
            </View>
          )}
        </Cartao>
      </View>

      {iosSafari ? (
        <Folha
          visivel={guiaIosAberto}
          titulo="Como instalar no iPhone/iPad"
          aoFechar={() => setGuiaIosAberto(false)}
          rodape={<Botao rotulo="Entendi" aoTocar={() => setGuiaIosAberto(false)} />}
        >
          <View style={estilos.passos}>
            <Texto>1. Toque em Compartilhar no Safari.</Texto>
            <Texto>2. Escolha &quot;Adicionar à Tela de Início&quot;.</Texto>
          </View>
        </Folha>
      ) : null}
    </>
  );
}

/** Botão compacto opcional para telas de entrada; só aparece quando a instalação em 1 clique está disponível. */
export function BotaoInstalarPwaEntrada() {
  const { instalado, podeInstalar, instalando } = useEstadoPwa();

  if (instalado || !podeInstalar) {
    return null;
  }

  return (
    <Botao
      tipo="secundario"
      tamanho="pequeno"
      rotulo="Instalar aplicativo"
      Icone={Download}
      carregando={instalando}
      aoTocar={() => {
        void instalarPwa();
      }}
    />
  );
}

const estilos = StyleSheet.create({
  corpo: {
    gap: espaco(1.5),
  },
  passos: {
    gap: espaco(1.5),
  },
});

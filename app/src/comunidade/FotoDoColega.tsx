import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { baixarFotoDoColega } from '../api/comunidade';
import type { EstiloDoElo, Rank } from '../api/gamificacaoTipos';
import type { MolduraDoPerfil } from '../dominio/perfilDaComunidade';
import { criarFotosEmMemoria } from '../dominio/fotosEmMemoria';
import { FotoDePerfil, IniciaisDePerfil } from '../ui/FotoDePerfil';
import { MolduraDaFoto, MolduraDoRank } from './MolduraDaFoto';

/**
 * A linha da lista, a folha do perfil e o visualizador mostram a mesma foto: um pedido só dentro de 1 minuto (só memória).
 * Exportada para o visualizador abrir a foto sem gastar outro pedido do limite da Comunidade.
 */
export const fotoDoColega = criarFotosEmMemoria(baixarFotoDoColega, 60_000);

/**
 * Foto de um colega na moldura dele (perfil) ou na padrão (lista); com `rank`, na da temporada anterior. Só busca com `temFoto` (a API disse que há e que pode
 * mostrar); 404, 429 ou falha viram as iniciais sem erro na tela (`ui/FotoDePerfil`). A imagem vem pela API com o token, nunca
 * por link do bucket, e não fica no aparelho (em memória só por 1 minuto, para a lista e a folha não pedirem duas vezes).
 * Com `aoAbrir`, a foto vira o botão "Ver foto de {nome}" só depois de carregar (as iniciais não abrem nada); o botão é uma
 * camada por cima, para a foto não ser montada de novo quando ele aparece.
 */
export function FotoDoColega({ autorId, nome, temFoto, tamanho, cor, moldura, rank, estiloDoElo, aoAbrir }: {
  autorId: string; nome: string; temFoto: boolean; tamanho: number; cor: string; moldura: MolduraDoPerfil; rank?: Rank; estiloDoElo?: EstiloDoElo; aoAbrir?: () => void;
}) {
  const [carregou, setCarregou] = useState(false);
  const foto = temFoto
    ? <FotoDePerfil chave={`colega:${autorId}`} carregar={() => fotoDoColega(autorId)} nome={nome} tamanho={tamanho} aoSaber={aoAbrir ? setCarregou : undefined} />
    : <IniciaisDePerfil nome={nome} tamanho={tamanho} />;
  return (
    <View>
      {rank ? <MolduraDoRank rank={rank} estilo={estiloDoElo} tamanho={tamanho}>{foto}</MolduraDoRank> : <MolduraDaFoto moldura={moldura} cor={cor} tamanho={tamanho}>{foto}</MolduraDaFoto>}
      {aoAbrir && temFoto && carregou ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver foto de ${nome}`} onPress={aoAbrir} style={estilos.botao} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Círculo do tamanho da moldura inteira (sempre maior que 44): o anel de foco segue a forma da foto.
  botao: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 999 },
});

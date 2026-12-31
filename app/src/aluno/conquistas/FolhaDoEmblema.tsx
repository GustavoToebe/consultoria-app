import { router } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Emblema as EmblemaDaApi } from '../../api/gamificacaoTipos';
import { diaDaConquista, podeCompartilhar } from '../../dominio/conquistasDoCartao';
import { dataParaTela } from '../../dominio/formatos';
import { NOME_DA_RARIDADE, textoDoXp } from '../../dominio/gamificacao';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Emblema } from '../../ui/Emblema';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

/** Um emblema ganho, aberto na galeria: o desenho, quando veio e "Compartilhar". Os do Diário são privados e não têm o botão. */
export function FolhaDoEmblema({ emblema, aoFechar }: { emblema: EmblemaDaApi | null; aoFechar: () => void }) {
  // A folha sai com animação: o conteúdo fica até ela terminar.
  const [ultimo, setUltimo] = useState(emblema);
  if (emblema && emblema !== ultimo) setUltimo(emblema);
  const e = emblema ?? ultimo;
  if (!e) return null;
  const compartilhar = () => {
    aoFechar();
    router.push({ pathname: '/aluno/conquistas/imagem', params: { emblema: e.tipo } });
  };
  return (
    <Folha visivel={!!emblema} titulo={e.titulo} aoFechar={aoFechar}
      rodape={podeCompartilhar(e) ? <Botao rotulo="Compartilhar" Icone={Share2} aoTocar={compartilhar} /> : undefined}>
      <View style={estilos.corpo}>
        <Emblema face={e} tamanho={120} />
        <View style={estilos.textos}>
          <Texto style={estilos.centro}>{e.descricao}</Texto>
          <Texto variante="suave" style={estilos.centro}>{[NOME_DA_RARIDADE[e.raridade], e.xp > 0 ? textoDoXp(e.xp) : null].filter(Boolean).join(' · ')}</Texto>
          <Texto variante="suave" numerico style={estilos.centro}>{`Conquistado em ${dataParaTela(diaDaConquista(e)!)}`}</Texto>
          {podeCompartilhar(e) ? null : <Texto variante="suave" style={estilos.centro}>Emblemas do diário são só seus: não vão para a imagem.</Texto>}
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { alignItems: 'center', gap: espaco(2), paddingVertical: espaco(1) },
  textos: { alignItems: 'center', gap: espaco(0.5) },
  centro: { textAlign: 'center' },
});

import { Info, RefreshCw, Send, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dataParaTela } from '../../dominio/formatos';
import { useAluno } from '../../offline/AlunoProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { SeloSincronizacao } from '../SeloSincronizacao';
import { LinhaDaConta } from './SecaoDaConta';

const SOBRE: readonly ItemComIcone[] = [
  { icone: Send, texto: 'Tudo o que você registra vai para o seu treinador.' },
  { icone: WifiOff, texto: 'Sem internet, os registros ficam no aparelho e vão depois.' },
];

/**
 * Sincronização na seção App (04/12): uma linha com o selo do estado à direita ("Sincronizado"); a explicação fica no ⓘ
 * ("saiba mais"), que abre uma folha como a ajuda da carga de trabalho (um balão seria cortado pelo cartão e pela coluna de
 * baixo, que vêm depois no DOM). Só com algo para enviar ou com falha aparecem a mensagem do envio, as falhas e "Sincronizar agora"
 * (secundário; o primário "Tentar de novo" só com falha), e o selo, mais longo ("Sem conexão — 1 salvo no aparelho"), desce
 * para baixo do título, antes deles (à direita ele quebraria para depois dos botões no celular). A lógica é a do
 * `AlunoProvider`, sem mudança.
 */
export function LinhaDaSincronizacao() {
  const { pendentes, falhas, falhasDeMobilidade, falhasDeConclusao, falhasDeAgua, falhasDeAparelhos, falhasDeCardio, envio, mensagemEnvio, sincronizarAgora, tentarDeNovo } = useAluno();
  const totalDeFalhas = falhas.length + falhasDeMobilidade.length + falhasDeConclusao.length + falhasDeAgua.length + falhasDeAparelhos.length + falhasDeCardio.length;
  const algoParaEnviar = pendentes > 0 || totalDeFalhas > 0 || envio === 'erro';
  const [sobre, setSobre] = useState(false);
  return (
    <LinhaDaConta titulo="Sincronização" Icone={RefreshCw} aoLadoDoTitulo={<IconeBotao Icone={Info} rotulo="Sobre a sincronização" compacto aoTocar={() => setSobre(true)} />}
      direita={algoParaEnviar ? undefined : <SeloSincronizacao />}>
      {algoParaEnviar ? (
        <>
          <View style={estilos.selo}><SeloSincronizacao /></View>
          {mensagemEnvio ? <Texto variante="suave">{mensagemEnvio}</Texto> : null}
          {falhas.map((f) => <Texto key={f.id} variante="suave">{dataParaTela(f.data)}: {f.motivo}</Texto>)}
          {falhasDeMobilidade.map((f) => <Texto key={f.id} variante="suave">Mobilidade, {dataParaTela(f.data)}: {f.motivo}</Texto>)}
          {falhasDeAgua.map((f) => <Texto key={f.id} variante="suave">Água, {dataParaTela(f.data)}: {f.motivo}</Texto>)}
          {falhasDeConclusao.map((f) => <Texto key={f.id} variante="suave">Conclusão do treino, {dataParaTela(f.data)}: {f.motivo}</Texto>)}
          {falhasDeAparelhos.map((f) => <Texto key={f.id} variante="suave">Aparelho {f.apelido}: {f.motivo}</Texto>)}
          {falhasDeCardio.map((f) => <Texto key={f.id} variante="suave">Cardio, {dataParaTela(f.data)}: {f.motivo}</Texto>)}
          <LinhaDeAcoes>
            <Botao rotulo="Sincronizar agora" tipo="secundario" carregando={envio === 'enviando'} aoTocar={() => void sincronizarAgora()} />
            {totalDeFalhas ? <Botao rotulo="Tentar de novo" aoTocar={() => void tentarDeNovo()} /> : null}
          </LinhaDeAcoes>
        </>
      ) : null}
      <Folha visivel={sobre} titulo="Sincronização" aoFechar={() => setSobre(false)}>
        <ListaComIcones itens={SOBRE} />
      </Folha>
    </LinhaDaConta>
  );
}

const estilos = StyleSheet.create({
  // O selo na largura dele (a coluna dos textos esticaria o fundo).
  selo: { flexDirection: 'row', marginVertical: espaco(0.5) },
});

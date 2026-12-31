import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  baixarMinhaFotoDeAvaliacao, enviarFotoDaMinhaColeta, enviarMinhaColeta, excluirFotoDaMinhaColeta, minhaColetaDeAvaliacao,
} from '../../api/rotas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { doMesmoDono } from '../../api/dono';
import { anexarFoto } from '../atualizacao/fotos/enviarFotoDoAparelho';
import { FormularioDaColeta } from './FormularioDaColeta';

/** A mesma chave no Início (pendências) e no Histórico: um pedido à API só. */
export const CHAVE_DA_COLETA = 'coleta-de-avaliacao';

/**
 * A avaliação que o treinador pediu, no cartão da avaliação do aluno: preencher agora, ou o aviso de que está em revisão.
 * Sem pedido aberto (ou sem internet), nada aparece.
 */
export function ColetaDoAluno() {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { dados: coleta, recarregar } = useCarregar(CHAVE_DA_COLETA, minhaColetaDeAvaliacao);
  const [aberta, setAberta] = useState(false);
  if (!coleta) return null;
  const pedida = coleta.situacao === 'PEDIDA';
  return (
    <View style={[estilos.pedido, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.textos}>
        <Texto variante="subtitulo" nivel={3}>{pedida ? 'Nova avaliação pedida' : 'Avaliação enviada'}</Texto>
        <Texto variante="suave">
          {pedida ? 'Seu treinador pediu medidas novas. Preencha quando puder.' : 'Aguardando a revisão do seu treinador.'}
        </Texto>
      </View>
      {pedida ? <Botao rotulo="Preencher avaliação" aoTocar={() => setAberta(true)} /> : null}
      {aberta && pedida ? (
        <Folha visivel largura={LARGURA_FOLHA_LARGA} titulo="Nova avaliação" aoFechar={() => { setAberta(false); recarregar(); }}>
          <FormularioDaColeta
            coleta={coleta}
            carregarFoto={baixarMinhaFotoDeAvaliacao}
            subirFoto={async (vista, foto) => {
              const meu = doMesmoDono();
              const dados = new FormData();
              await anexarFoto(dados, foto);
              return (await meu(() => enviarFotoDaMinhaColeta(coleta.id, vista, dados))).id;
            }}
            removerFoto={(fotoId) => excluirFotoDaMinhaColeta(coleta.id, fotoId)}
            enviar={(envio) => enviarMinhaColeta(coleta.id, envio)}
            aoEnviado={() => {
              setAberta(false);
              avisar('Avaliação enviada para o treinador.', 'sucesso');
              recarregar();
            }}
          />
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pedido: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), padding: espaco(2), borderWidth: 1, borderRadius: RAIO },
  textos: { flexGrow: 1, flexBasis: 220, minWidth: 0, gap: espaco(0.25) },
});

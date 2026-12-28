import { StyleSheet, View } from 'react-native';

import { consumoDaEscrita } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { textoDoConsumo } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { errosPorCampo, textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Mostra quanto custa antes de pedir outro texto para uma página só. */
export function PainelRefazer({ visivel, numero, pedindo, erro, aoConfirmar, aoCancelar }: {
  visivel: boolean; numero: number; pedindo: boolean; erro: unknown; aoConfirmar: () => void; aoCancelar: () => void;
}) {
  const consumo = useCarregar(visivel ? 'refazer' : null, () => consumoDaEscrita(1));
  const saldo = consumo.dados;
  const semCredito = !!saldo && saldo.disponivel < saldo.minimo;
  const falha = erro ?? consumo.erro;
  // O servidor aponta o campo da página ("Tire nome de aluno..."): aqui não há campo, então vai a frase dele.
  const porCampo = [...new Set(Object.values(errosPorCampo(falha)))].join(' ');
  return (
    <PainelConfirmacao visivel={visivel} titulo={`Refazer a página ${numero}?`} rotuloConfirmar="Refazer página" carregando={pedindo}
      desabilitado={!saldo || !!consumo.erro || semCredito} motivo={semCredito ? 'Faltam créditos para este pedido.' : undefined}
      mensagem={`O ${NOME_DO_AGENTE} escreve outro texto para esta página, no mesmo tipo. A aparência e as outras páginas ficam.`} aoConfirmar={aoConfirmar} aoCancelar={aoCancelar}>
      <View style={estilos.corpo}>
        <Texto>{saldo ? `${textoDoConsumo(saldo)}. A consultoria tem ${saldo.disponivel}.` : consumo.erro ? '' : 'Conferindo os créditos.'}</Texto>
        {falha ? <Alerta tom="perigo" texto={porCampo || textoDoErro(falha)} /> : null}
      </View>
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(1.5) } });

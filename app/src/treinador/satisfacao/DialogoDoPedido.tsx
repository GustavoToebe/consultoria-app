import { codigoApi } from '@plataforma/web';
import { CalendarClock, Smartphone, UserRound } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { CHAVE_DA_PREVIA_DO_PEDIDO, previaDoPedido } from '../../api/satisfacao';
import { linhasDaPreviaDoPedido, motivoDeEnviarOPedido, POR_ONDE_VAI_O_CONVITE } from '../../dominio/satisfacao';
import { espaco } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const POR_ONDE = comIcones(POR_ONDE_VAI_O_CONVITE, [Smartphone, CalendarClock, UserRound]);

/**
 * O diálogo do "Pedir avaliação" (pedido do Gustavo, 14/12): antes de enviar, os números reais de
 * `GET /satisfacao/pedir/previa` (quem recebe, quem fica de fora por convite recente e por não ter o app) e, em lista, por
 * onde vai, a validade e o que o treinador vê. Conta de novo a cada abertura (`abertura` entra na chave). Ninguém para
 * receber, carregando ou com erro: "Enviar" fica desabilitado com o motivo. 409 `SATISFACAO_DESLIGADA` avisa a tela.
 */
export function DialogoDoPedido({ visivel, abertura, enviando, aoEnviar, aoCancelar, aoDesligada }: {
  visivel: boolean;
  abertura: number;
  enviando: boolean;
  aoEnviar: () => void;
  aoCancelar: () => void;
  aoDesligada: () => void;
}) {
  const previa = useCarregar(visivel ? `${CHAVE_DA_PREVIA_DO_PEDIDO}:${abertura}` : null, () => previaDoPedido());
  const dados = previa.dadosDeOutraChave ? undefined : previa.dados;
  const erro = previa.dadosDeOutraChave ? null : previa.erro;
  const desligada = !!erro && codigoApi(erro) === 'SATISFACAO_DESLIGADA';
  const motivo = dados ? motivoDeEnviarOPedido(dados) : erro ? 'Não foi possível contar quem recebe.' : 'Contando quem recebe…';
  const [quemRecebe, ...deFora] = dados ? linhasDaPreviaDoPedido(dados) : [];

  return (
    <PainelConfirmacao visivel={visivel} titulo="Pedir avaliação aos alunos?" mensagem="Confira quantos alunos recebem antes de enviar."
      rotuloConfirmar="Enviar" rotuloCancelar="Cancelar"
      carregando={enviando} desabilitado={!!motivo} motivo={motivo ?? undefined} aoConfirmar={aoEnviar} aoCancelar={aoCancelar}>
      <View style={estilos.corpo}>
        {/* Região viva estável em volta dos três estados: o leitor anuncia a troca de "contando" para os números ou o erro. */}
        <View accessibilityLiveRegion="polite" aria-live="polite">
          {dados ? (
            <View style={estilos.numeros} testID="previa-do-pedido">
              <Texto variante="subtitulo" numerico>{quemRecebe}</Texto>
              {deFora.map((linha) => <Texto key={linha} variante="suave" numerico>{linha}</Texto>)}
            </View>
          ) : erro ? (
            <MensagemErro texto={desligada ? 'A pesquisa foi desligada. Ligue-a de novo para pedir.' : `Não foi possível contar quem recebe. ${textoDoErro(erro)}`}
              erro={erro} tentarDeNovo={desligada ? undefined : previa.recarregar}
              acao={desligada ? { rotulo: 'Ver a pesquisa', aoTocar: aoDesligada } : undefined} />
          ) : <Esqueleto texto="Contando quem recebe" cartoes={1} />}
        </View>
        <ListaComIcones itens={POR_ONDE} />
      </View>
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2.5) },
  numeros: { gap: espaco(0.5) },
});

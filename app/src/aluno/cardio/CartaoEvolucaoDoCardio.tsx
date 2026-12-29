import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { useAluno } from '../../offline/AlunoProvider';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { EvolucaoDoCardio } from './EvolucaoDoCardio';
import { useHistoricoDoCardio } from './useHistoricoDoCardio';

const VAZIO = 'Os totais, os recordes e os gráficos aparecem depois do primeiro cardio registrado com tempo.';

/**
 * "Evolução do cardio" do Histórico e do "Ver evolução" da casa do cardio (na folha, sem o título, que já é o dela). Sem
 * internet, ou enquanto a busca falha, mostra o que há aqui e diz que é parcial.
 */
export function CartaoEvolucaoDoCardio({ naFolha = false }: { naFolha?: boolean }) {
  const { cardios, online } = useAluno();
  const hoje = hojeEmBrasilia();
  const { completo, erro, recarregar } = useHistoricoDoCardio();
  const semInternet = !completo && (!online || (erro instanceof ErroApi && erro.semConexao));
  const comErro = !completo && !!erro && !semInternet;
  const registros = completo ?? cardios;
  const moldura = (corpo: ReactNode) => (naFolha ? <View style={estilos.naFolha}>{corpo}</View> : <Cartao titulo="Evolução do cardio">{corpo}</Cartao>);
  if (!completo && !semInternet && !comErro) return moldura(<Esqueleto cartoes={1} />);
  // Vazio na faixa do título, sem corpo.
  if (completo && !registros.length) return naFolha ? <Vazio texto={VAZIO} /> : <Cartao titulo="Evolução do cardio" descricao={VAZIO}>{null}</Cartao>;
  return moldura(<>
    {semInternet ? (
      <Texto variante="suave">
        {registros.length ? 'Sem internet: os totais e os recordes contam só os cardios que estão neste aparelho.' : 'Sem internet: a evolução aparece quando a conexão voltar.'}
      </Texto>
    ) : null}
    {comErro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
    {comErro && registros.length ? <Texto variante="suave">Enquanto isso, os totais e os recordes contam só os cardios recentes.</Texto> : null}
    <EvolucaoDoCardio registros={registros} hoje={hoje} papel="ALUNO" />
  </>);
}

const estilos = StyleSheet.create({ naFolha: { gap: espaco(1.5) } });

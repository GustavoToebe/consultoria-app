import { ErroApi } from '../../api/cliente';
import { cardiosDoAluno } from '../../api/rotas';
import { DESDE_SEMPRE } from '../../dominio/evolucaoDoCardio';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { useAluno } from '../../offline/AlunoProvider';
import { cardiosLidosDoServidor, fundirCardios } from '../../offline/cardiosDoServidor';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { EvolucaoDoCardio } from './EvolucaoDoCardio';

const VAZIO = 'Os totais, os recordes e os gráficos aparecem depois do primeiro cardio registrado com tempo.';

/**
 * "Evolução do cardio" do Histórico: todos os cardios do servidor com os do aparelho por cima (o removido no aparelho sai). Sem
 * internet, ou enquanto a busca falha, mostra o que há aqui e diz que é parcial.
 */
export function CartaoEvolucaoDoCardio() {
  const { cardios, cardiosNoAparelho, online } = useAluno();
  const hoje = hojeEmBrasilia();
  const { dados, erro, recarregar } = useCarregar(online ? `cardio-evolucao:${hoje}` : null, () => cardiosDoAluno(DESDE_SEMPRE, hoje));
  const semInternet = !dados && (!online || (erro instanceof ErroApi && erro.semConexao));
  const comErro = !dados && !!erro && !semInternet;
  const registros = dados ? fundirCardios(cardiosNoAparelho, cardiosLidosDoServidor(dados)).filter((c) => !c.removido) : cardios;
  if (!dados && !semInternet && !comErro) return <Cartao titulo="Evolução do cardio"><Esqueleto cartoes={1} /></Cartao>;
  // Vazio na faixa do título, sem corpo.
  if (dados && !registros.length) return <Cartao titulo="Evolução do cardio" descricao={VAZIO}>{null}</Cartao>;
  return (
    <Cartao titulo="Evolução do cardio">
      {semInternet ? (
        <Texto variante="suave">
          {registros.length ? 'Sem internet: os totais e os recordes contam só os cardios que estão neste aparelho.' : 'Sem internet: a evolução aparece quando a conexão voltar.'}
        </Texto>
      ) : null}
      {comErro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {comErro && registros.length ? <Texto variante="suave">Enquanto isso, os totais e os recordes contam só os cardios recentes.</Texto> : null}
      <EvolucaoDoCardio registros={registros} hoje={hoje} papel="ALUNO" />
    </Cartao>
  );
}

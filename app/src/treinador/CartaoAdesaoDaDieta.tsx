import { StyleSheet } from 'react-native';

import { marcacoesDaDietaParaTreinador } from '../api/rotas';
import { somarDias } from '../dominio/formatos';
import { adesaoDaDieta, diaDaMarcacao } from '../dominio/marcacaoDaDieta';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';
import { useCarregarDaFicha } from './cacheDaFicha';

/** Os 7 dias da janela, terminando hoje (Brasília). */
const DIAS_DA_ADESAO = 7;

/**
 * Adesão da dieta na ficha (18/12, por refeição): as refeições que o aluno marcou como feitas nos últimos 7 dias, ao lado da
 * Água. Só mostra, sem tom de cobrança e sem kcal: "18 de 21 refeições na semana" e "Marcou em 3 de 7 dias" (as planejadas
 * contam só nos dias com marcação). Marcação desligada é "Não usa marcação" e ligada sem nenhum dia é "Sem marcações nesta
 * semana" (nunca zero: dia sem registro não é zero). Regra em `dominio/marcacaoDaDieta.adesaoDaDieta`. Quem renderiza já
 * checou `REGISTRO_LER`, `ALUNO_SENSIVEL_LER` (dado de dieta) e `DIETA_LER`.
 */
export function consultaDaAdesao(alunoId: string) {
  const hoje = diaDaMarcacao();
  return {
    chave: `marcacoes:${alunoId}:${hoje}`,
    buscar: () => marcacoesDaDietaParaTreinador(alunoId, somarDias(hoje, -(DIAS_DA_ADESAO - 1)), hoje),
  };
}

export function CartaoAdesaoDaDieta({ alunoId, esticar = true }: {
  alunoId: string;
  /** Cresce até a base de quem o contém (o fim de uma pilha da ficha); `false` no meio de uma pilha. */
  esticar?: boolean;
}) {
  const consulta = consultaDaAdesao(alunoId);
  const { dados, erro, recarregar } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  const adesao = dados ? adesaoDaDieta(dados.ativa, dados.dias) : null;
  return (
    <Cartao titulo="Adesão da dieta" descricao="As refeições que o aluno marcou como feitas nos últimos 7 dias." style={esticar ? estilos.esticar : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {adesao && !adesao.usa ? (
        <>
          <Texto>Não usa marcação</Texto>
          <Texto variante="suave">O aluno desligou “Marcar refeições feitas” no app.</Texto>
        </>
      ) : null}
      {adesao?.usa && adesao.semDados ? <Texto>Sem marcações nesta semana</Texto> : null}
      {adesao?.usa && !adesao.semDados ? (
        <>
          <Texto variante="destaque" numerico>{`${adesao.feitas} de ${adesao.planejadas} ${adesao.planejadas === 1 ? 'refeição' : 'refeições'} na semana`}</Texto>
          <Texto numerico>{`Marcou em ${adesao.diasComMarcacao} de ${DIAS_DA_ADESAO} dias`}</Texto>
        </>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
});

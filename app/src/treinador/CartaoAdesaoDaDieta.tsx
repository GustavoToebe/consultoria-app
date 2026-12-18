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
 * Adesão da dieta na ficha (18/12): o que o aluno marcou dos alimentos da dieta nos últimos 7 dias, ao lado da Água. Só
 * mostra, sem tom de cobrança e sem kcal: "82% dos alimentos marcados", "Marcou em 3 de 7 dias" e as refeições que mais
 * ficaram em parte. Marcação desligada é "Não usa marcação" e ligada sem nenhum dia é "Sem marcações nesta semana" (nunca
 * 0%: dia sem registro não é zero). Regra em `dominio/marcacaoDaDieta.adesaoDaDieta`. Quem renderiza já checou
 * `REGISTRO_LER`, `ALUNO_SENSIVEL_LER` (dado de dieta) e `DIETA_LER`.
 */
export function consultaDaAdesao(alunoId: string) {
  const hoje = diaDaMarcacao();
  return {
    chave: `marcacoes:${alunoId}:${hoje}`,
    buscar: () => marcacoesDaDietaParaTreinador(alunoId, somarDias(hoje, -(DIAS_DA_ADESAO - 1)), hoje),
  };
}

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function CartaoAdesaoDaDieta({ alunoId, esticar = true }: {
  alunoId: string;
  /** Cresce até a base de quem o contém (o fim de uma pilha da ficha); `false` no meio de uma pilha. */
  esticar?: boolean;
}) {
  const consulta = consultaDaAdesao(alunoId);
  const { dados, erro, recarregar } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  const adesao = dados ? adesaoDaDieta(dados.ativa, dados.dias) : null;
  return (
    <Cartao titulo="Adesão da dieta" descricao="O que o aluno marcou dos alimentos da dieta nos últimos 7 dias." style={esticar ? estilos.esticar : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {adesao && !adesao.usa ? (
        <>
          <Texto>Não usa marcação</Texto>
          <Texto variante="suave">O aluno desligou “Marcar alimentos da dieta” no app.</Texto>
        </>
      ) : null}
      {adesao?.usa && adesao.semDados ? <Texto>Sem marcações nesta semana</Texto> : null}
      {adesao?.usa && !adesao.semDados ? (
        <>
          <Texto variante="destaque">{`${adesao.percentual}% dos alimentos marcados`}</Texto>
          <Texto numerico>{`Marcou em ${adesao.diasComMarcacao} de ${DIAS_DA_ADESAO} dias`}</Texto>
          {adesao.emParte.length > 0 ? (
            <Texto variante="suave" numerico>
              {`Refeições que mais ficaram em parte: ${adesao.emParte.map((r) => `${r.nome} (${dias(r.dias)})`).join(' · ')}`}
            </Texto>
          ) : null}
        </>
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
});

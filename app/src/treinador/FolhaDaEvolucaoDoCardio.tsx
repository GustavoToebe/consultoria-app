import { cardiosParaTreinador } from '../api/rotas';
import { EvolucaoDoCardio } from '../aluno/cardio/EvolucaoDoCardio';
import { DESDE_SEMPRE } from '../dominio/evolucaoDoCardio';
import { LARGURA_EDITOR } from '../tema/tokens';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { useCarregar } from '../ui/useCarregar';

/** "Ver evolução" do cartão Cardio da ficha: o histórico inteiro do aluno, na mesma peça do Histórico dele. Busca só ao abrir. */
export function FolhaDaEvolucaoDoCardio({ alunoId, hoje, visivel, aoFechar }: { alunoId: string; hoje: string; visivel: boolean; aoFechar: () => void }) {
  return (
    <Folha visivel={visivel} titulo="Evolução do cardio" aoFechar={aoFechar} largura={LARGURA_EDITOR} telaCheiaNoCelular>
      {visivel ? <Corpo alunoId={alunoId} hoje={hoje} /> : null}
    </Folha>
  );
}

function Corpo({ alunoId, hoje }: { alunoId: string; hoje: string }) {
  const { dados, erro, recarregar } = useCarregar(`cardio-evolucao:${alunoId}:${hoje}`, () => cardiosParaTreinador(alunoId, DESDE_SEMPRE, hoje));
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />;
  if (!dados) return <Esqueleto cartoes={2} />;
  if (!dados.length) return <Vazio texto="O aluno ainda não registrou cardio com tempo." />;
  return <EvolucaoDoCardio registros={dados} hoje={hoje} papel="TREINADOR" />;
}

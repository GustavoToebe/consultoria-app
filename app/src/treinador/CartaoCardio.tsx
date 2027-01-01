import { Gauge, HeartPulse } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { cardiosParaTreinador } from '../api/rotas';
import type { CardioDoTreinador } from '../api/tipos';
import { textoPedidoXFeito } from '../dominio/evolucaoDoCardio';
import { gruposDoCardio, linhaDoCardio } from '../dominio/fichaDoAluno';
import { somarDias } from '../dominio/formatos';
import { FEITO_NO_PLANO_ANTERIOR } from '../dominio/planoConcluido';
import { SEM_PERMISSAO_PARA_O_TEXTO } from '../dominio/treinoConcluidoNaFicha';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { LinhaDaLista, ListaDeLinhas } from '../ui/LinhaDaLista';
import { Texto } from '../ui/Texto';
import { useCarregarDaFicha } from './cacheDaFicha';
import { FolhaDaEvolucaoDoCardio } from './FolhaDaEvolucaoDoCardio';

/** Dias para trás na lista (hoje incluído), como os Treinos concluídos. */
const DIAS = 14;
/** Linhas de cada grupo antes do "Ver todos (N)". */
const LINHAS = 5;

/** A chave e a busca do cartão (as mesmas do pré-carregamento da ficha). */
export function consultaDoCardio(alunoId: string, hoje: string) {
  return { hoje, chave: `cardio:${alunoId}:${hoje}`, buscar: () => cardiosParaTreinador(alunoId, somarDias(hoje, -(DIAS - 1)), hoje) };
}

/**
 * O cardio que o aluno registrou nos últimos 14 dias (`docs/planos/cardio-registro-e-imagem.md`), separado em "Do plano" e
 * "Por conta própria", com o pedido e o feito nos do plano. "Ver evolução" abre o histórico inteiro. Só leitura. O cardio só com ✓, sem tempo, não está aqui: segue nos registros do treino. Sem
 * `ALUNO_SENSIVEL_LER` o esforço vem nulo e o cartão diz por quê. Quem renderiza confere `REGISTRO_LER`.
 */
export function CartaoCardio({ alunoId, esticar }: { alunoId: string; esticar?: boolean }) {
  const { hoje, chave, buscar } = consultaDoCardio(alunoId, useHojeEmBrasilia());
  const { dados, erro, recarregar } = useCarregarDaFicha(chave, buscar);
  const [evolucao, setEvolucao] = useState(false);
  const vazio = dados?.length === 0;
  return (
    <Cartao titulo="Cardio" descricao={vazio ? undefined : `Últimos ${DIAS} dias.`} style={esticar ? estilos.esticar : undefined} preencher={esticar}
      acoes={dados ? <Botao tipo="secundario" tamanho="pequeno" rotulo="Ver evolução" rotuloAcessivel="Ver evolução do cardio" aoTocar={() => setEvolucao(true)} /> : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {dados?.length ? (
        <View style={estilos.grupos}>
          {gruposDoCardio(dados).map((g) => <GrupoDoCardio key={g.titulo} titulo={g.titulo} cardios={g.cardios} hoje={hoje} />)}
        </View>
      ) : null}
      {dados?.some((c) => c.restrito) ? <Texto variante="pequeno">{`Esforço: ${SEM_PERMISSAO_PARA_O_TEXTO.toLowerCase()}.`}</Texto> : null}
      {vazio ? (
        <View style={esticar ? estilos.noMeio : undefined}><Vazio Icone={HeartPulse} texto={`Nenhum cardio com tempo registrado nos últimos ${DIAS} dias.`} /></View>
      ) : null}
      <FolhaDaEvolucaoDoCardio alunoId={alunoId} hoje={hoje} visivel={evolucao} aoFechar={() => setEvolucao(false)} />
    </Cartao>
  );
}

function GrupoDoCardio({ titulo, cardios, hoje }: { titulo: string; cardios: readonly CardioDoTreinador[]; hoje: string }) {
  const [todos, setTodos] = useState(false);
  const verTodos = todos ? 'Mostrar menos' : `Ver todos (${cardios.length})`;
  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo" nivel={3}>{titulo}</Texto>
      <ListaDeLinhas>
        {(todos ? cardios : cardios.slice(0, LINHAS)).map((c) => {
          const { titulo: nome, metadados, esforco } = linhaDoCardio(c, hoje);
          const selos = [
            ...(esforco ? [{ texto: esforco, tipo: 'neutro' as const, Icone: Gauge, pilula: true }] : []),
            ...(c.planoAnterior ? [{ texto: FEITO_NO_PLANO_ANTERIOR, tipo: 'neutro' as const, pilula: true }] : []),
          ];
          return <LinhaDaLista key={c.id} titulo={nome} metadados={metadados} descricao={textoPedidoXFeito(c.pedido, c) ?? undefined} selos={selos.length ? selos : undefined} />;
        })}
      </ListaDeLinhas>
      {cardios.length > LINHAS ? (
        <View style={estilos.verTodos}><Botao tipo="fantasma" rotulo={verTodos} rotuloAcessivel={`${verTodos}: ${titulo}`} aoTocar={() => setTodos(!todos)} /></View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  verTodos: { alignItems: 'flex-start' },
  // Esticado, o corpo ocupa a sobra e o vazio fica no meio dela (como os Treinos concluídos).
  noMeio: { flexGrow: 1, justifyContent: 'center' },
});

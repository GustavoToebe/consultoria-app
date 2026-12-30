import { StyleSheet, View } from 'react-native';

import { useHojeIso } from '../aluno/useDiaDeHoje';
import { execucoesDoAluno, listarPastas, listarPlanos, mobilidadeFeitaDoAluno, pastaVigenteDoAluno, versaoPlano } from '../api/rotas';
import type { ConteudoTreino, PastaResumo } from '../api/tipos';
import { frequenciaDe, planejarFrequencia, resumoDaFrequencia, treinosPrevistosNaSemana, type Frequencia } from '../dominio/frequencia';
import { diasComAlgoFeito } from '../dominio/mobilidadeFeita';
import { FEITO_NO_PLANO_ANTERIOR } from '../dominio/planoConcluido';
import { useSessao } from '../sessao/SessaoProvider';
import { Cartao } from '../ui/Cartao';
import { CartaoDeIndicador } from '../ui/CartaoDeIndicador';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { GradeDeIndicadores } from '../ui/GradeDeIndicadores';
import { useDestaques } from '../ui/NumeroDeDestaque';
import { Texto } from '../ui/Texto';
import { normalizarTreino } from '../dominio/editorTreino';
import { daSemana } from '../dominio/semanasDoTreino';
import { useCarregarDaFicha } from './cacheDaFicha';

export interface AcompanhamentoDoAluno {
  alunoId: string;
  /** Pasta vigente (a do treino ativo, senão a da dieta ativa); nula = nenhuma. */
  pasta: PastaResumo | null;
  /** Todas as pastas do aluno (o resumo só sugere renovar quando a do próximo ciclo ainda não existe). */
  pastas: PastaResumo[];
  /** Nula sem `REGISTRO_LER` (a rota de execuções exige). */
  frequencia: Frequencia | null;
}

/** Chave e busca do acompanhamento (o cartão e o pré-carregamento da ficha usam as mesmas). */
export function consultaDoAcompanhamento(alunoId: string, hoje: string, lerRegistros: boolean, geracao = 0) {
  return {
    chave: `acompanhamento:${alunoId}:${hoje}:${lerRegistros}:${geracao}`,
    buscar: async (): Promise<AcompanhamentoDoAluno> => {
      const [{ pasta }, pastas] = await Promise.all([pastaVigenteDoAluno(alunoId), listarPastas(alunoId)]);
      if (!lerRegistros) return { alunoId, pasta, pastas, frequencia: null };
      const plano = planejarFrequencia(hoje, pasta);
      const dias = await execucoesDoAluno(alunoId, plano.consulta.de, plano.consulta.ate);
      return { alunoId, pasta, pastas, frequencia: frequenciaDe(dias, plano) };
    },
  };
}

/**
 * A mobilidade feita na semana e na passada (nula sem plano de mobilidade publicado na pasta vigente, a não ser que o aluno
 * tenha marcado no plano anterior nesses dias).
 */
export function consultaDaMobilidadeFeita(alunoId: string, pastaId: string, hoje: string) {
  return {
    chave: `mobilidade-feita:${alunoId}:${pastaId}:${hoje}`,
    buscar: async () => {
      const planos = await listarPlanos('mobilidade', alunoId);
      if (!planos.length) return null;
      const { semana, semanaPassada } = planejarFrequencia(hoje, null);
      const marcas = await mobilidadeFeitaDoAluno(alunoId, semanaPassada.de, hoje);
      const doPlanoAnterior = diasComAlgoFeito(marcas.filter((m) => m.planoAnterior), semanaPassada.de, hoje);
      if (!doPlanoAnterior && !planos.some((p) => p.pastaId === pastaId && p.ativo && p.versaoPublicada > 0)) return null;
      return { naSemana: diasComAlgoFeito(marcas, semana.de, semana.ate), semanaPassada: diasComAlgoFeito(marcas, semanaPassada.de, semanaPassada.ate), doPlanoAnterior };
    },
  };
}

/** Os treinos previstos por semana do treino ativo da pasta vigente (nulo sem ele). */
export function consultaDosTreinosPrevistos(alunoId: string, pastaId: string) {
  return {
    chave: `treinos-previstos:${alunoId}:${pastaId}`,
    buscar: async () => {
      const ativo = (await listarPlanos('treino', alunoId)).find((p) => p.pastaId === pastaId && p.ativo && p.versaoPublicada > 0);
      if (!ativo) return null;
      const versao = await versaoPlano<ConteudoTreino>('treino', ativo.id, ativo.versaoPublicada);
      // Treino por semanas: o previsto é o da Semana 1 (shortcut: semanas com frequências diferentes mostram a da 1; usar a sugerida pela data se pedirem).
      return treinosPrevistosNaSemana(daSemana(normalizarTreino(versao.conteudo), 0).sessoes);
    },
  };
}

/**
 * Uma busca só para o resumo do topo da ficha e o cartão Frequência e mobilidade: a pasta vigente e, com `REGISTRO_LER`, os
 * treinos da semana, da semana passada e da pasta (e o último registro da semana e da pasta), mais a lista de pastas. `geracao` muda quando a ficha altera as pastas.
 */
export function useAcompanhamentoDoAluno(alunoId: string, geracao = 0) {
  const hoje = useHojeIso();
  const { pode } = useSessao();
  const lerRegistros = pode('REGISTRO_LER');
  const c = consultaDoAcompanhamento(alunoId, hoje, lerRegistros, geracao);
  const carga = useCarregarDaFicha(c.chave, c.buscar);
  // A busca anterior continua na tela até a nova chegar: só vale a do aluno em tela.
  return { ...carga, dados: carga.dados?.alunoId === alunoId ? carga.dados : undefined };
}

/**
 * Frequência e mobilidade na ficha (24/11): dois indicadores neutros lado a lado, "Treinos esta semana" (com a bolinha
 * azul do treino, 25/11; treinos com
 * registro; "1 de 4 treinos" quando o plano de treino da pasta vigente diz quantos por semana) e "Mobilidade esta semana"
 * (dias com algum item marcado), cada um com "Semana passada: N" embaixo. O formato vem de `resumoDaFrequencia`; a pasta
 * fica na pílula do cartão e, sem pasta vigente, a nota uma linha abaixo dos indicadores. Quem renderiza já checou
 * `REGISTRO_LER`; `comMobilidade` (`mostraMobilidade`: também `TREINO_LER`) liga o indicador e a busca da mobilidade; o
 * previsto pede `TREINO_LER` e, se falhar, o valor fica só a contagem.
 */
export function CartaoFrequencia({ alunoId, acompanhamento, comMobilidade, esticar = true }: {
  alunoId: string; acompanhamento: ReturnType<typeof useAcompanhamentoDoAluno>; comMobilidade: boolean;
  /** Cresce até a base de quem o contém (a linha das contagens, ou o fim de uma pilha da ficha); `false` no meio de uma pilha. */
  esticar?: boolean;
}) {
  const hoje = useHojeIso();
  const { pode } = useSessao();
  const destaques = useDestaques();
  const { dados, erro, recarregar } = acompanhamento;
  const f = dados?.frequencia ?? null;
  const vigente = dados?.pasta ?? null;
  // Sem permissão, sem o resumo da ficha (o erro dele já aparece aqui) ou sem pasta vigente, nada a buscar.
  const cMob = vigente ? consultaDaMobilidadeFeita(alunoId, vigente.id, hoje) : null;
  const mob = useCarregarDaFicha(comMobilidade && cMob && !erro ? cMob.chave : null, () => cMob!.buscar());
  const cPrev = vigente ? consultaDosTreinosPrevistos(alunoId, vigente.id) : null;
  const prev = useCarregarDaFicha(pode('TREINO_LER') && cPrev && !erro ? cPrev.chave : null, () => cPrev!.buscar());
  const esperando = (c: { dados?: unknown; erro?: unknown }, ligado: boolean) => ligado && !!vigente && c.dados === undefined && !c.erro;
  // Espera as três buscas para os números não trocarem na frente da pessoa; com o resumo da ficha em erro, só a mensagem dele.
  const resumo = f && !erro && !esperando(mob, comMobilidade) && !esperando(prev, pode('TREINO_LER'))
    ? resumoDaFrequencia(f, vigente, comMobilidade && !mob.erro && mob.dados !== undefined ? mob.dados : 'oculta', prev.dados ?? null)
    : null;
  return (
    <Cartao titulo="Frequência e mobilidade" descricao="Treinos com registro e dias de mobilidade do aluno. Só contagem."
      periodo={resumo?.comPasta ? resumo.pasta : undefined} style={esticar ? estilos.esticar : undefined} preencher={esticar}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!resumo && !erro ? <Esqueleto cartoes={1} /> : null}
      {resumo ? (
        // Esticado ao lado da Água (mesma altura), os indicadores ficam no meio da sobra, sem vão só embaixo (15/12).
        <View style={esticar ? estilos.noMeio : undefined}>
          <GradeDeIndicadores minimo={MINIMO_DO_INDICADOR}>
            {resumo.indicadores.map((i) => (
              <CartaoDeIndicador key={i.rotulo} rotulo={i.rotulo} valor={i.valor} estado={i.estado} detalhe={i.detalhe} motivo={i.motivo}
                corDoMarcador={i.marcador ? destaques[i.marcador].cor : null} tamanho="medio" lugar="cartao" nivelDoRotulo={3} textual />
            ))}
          </GradeDeIndicadores>
        </View>
      ) : null}
      {resumo && !resumo.comPasta ? <Texto variante="suave">{resumo.pasta}</Texto> : null}
      {resumo && comMobilidade && mob.dados?.doPlanoAnterior ? (
        <Texto variante="pequeno" numerico>{`${FEITO_NO_PLANO_ANTERIOR}: ${mob.dados.doPlanoAnterior} ${mob.dados.doPlanoAnterior === 1 ? 'dia' : 'dias'} de mobilidade.`}</Texto>
      ) : null}
      {mob.erro && !erro ? <MensagemErro texto={textoDoErro(mob.erro)} erro={mob.erro} tentarDeNovo={mob.recarregar} /> : null}
    </Cartao>
  );
}

/** Célula mínima dos dois indicadores: cabem lado a lado no cartão de ~470 px de 1280 (ao lado da Água) e empilham no celular. */
const MINIMO_DO_INDICADOR = 180;

const estilos = StyleSheet.create({
  // Na linha das contagens os dois cartões têm a mesma altura (a ficha estica a linha).
  esticar: { flexGrow: 1 },
  noMeio: { flexGrow: 1, justifyContent: 'center' },
});

import { Dumbbell, HeartPulse, Plus } from 'lucide-react-native';
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AlertaDeCuidado, useAvisoDeCuidado } from '../../ui/AlertaDeCuidado';
import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { agrupar } from '../../dominio/agrupamento';
import { blocoContinuo, resumoDaLista } from '../../dominio/cardio';
import { LARGURA_DA_LISTA_DO_TREINO } from '../../dominio/colunasDoEditor';
import { linhaDoExercicio } from '../../dominio/inspetorDoTreino';
import { blocoSemDescanso, TEXTO_FALTA_DESCANSO } from '../../dominio/pontosParaRevisar';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ItemDaListaDoEditor } from '../plano/ItemDaListaDoEditor';
import { BotaoQuadrado, PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { TituloComContagens } from '../plano/SeloContagem';
import { FixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { NumerosDoTrilho, TrilhoDoPainel, type ItemDoTrilho } from '../plano/TrilhoDoPainel';
import { acoesDeAdicionar, AdicionarProximoExercicio, type AcoesDeAdicionar } from './CartaoSessao';
import { ContextoDosBlocosNovos } from './blocosNovos';
import { estadoDoExercicio, type EstadoDoExercicio } from './estadoDoExercicio';

/**
 * Coluna da esquerda (lista) em duas ou três colunas: 30% da linha, entre `LARGURA_MINIMA_DA_LISTA` e 300 px
 * (`LARGURA_DA_LISTA_DO_TREINO`, SERIE-ABERTA 0.5); o inspetor fica com o resto. Vale a medida da linha, não a janela:
 * num notebook de 1280 px a lista encolhe e o inspetor mantém Séries, Repetições e Descanso lado a lado (N23, 08/11).
 */
const LARGURA_MINIMA_DA_LISTA = espaco(30);
/** O anel de foco do `global.css` (2 px a 2 px do controle): a coluna rola por dentro e cortaria o que passa da borda. */
const FOLGA_DO_FOCO = 4;

/** Chaves dos painéis recolhíveis da coluna (preferência `paineisRecolhidos`, por aparelho). */
export const PAINEL_DA_LISTA = 'editor:lista-de-exercicios';
export const PAINEL_DO_ADICIONAR = 'editor:adicionar-exercicio';

interface Props {
  /** Os itens (`ItemDaListaDeExercicios`), com os grupos de exercícios (`GrupoNaLista`: linha do grupo e os membros embaixo). */
  children: ReactNode;
  /** Só a leitura fica sem. */
  adicionar?: AcoesDeAdicionar;
  /** Quantos exercícios a sessão tem: o título "Exercícios" com o selo do número. Sem ele, a lista fica sem título. */
  total?: number;
  /**
   * A lista e o "Adicionar próximo exercício" recolhem (10/12, plano do aluno em duas colunas): a lista vira um trilho com
   * os números (`numeros`) e o "+"; o bloco vira a linha "+ Adicionar". Lembrado no aparelho. Sem ele, como sempre.
   */
  recolhivel?: boolean;
  /** Os números do trilho da lista recolhida: um por exercício, na ordem da sessão. */
  numeros?: readonly ItemDoTrilho[];
  /** Visualização (o editor em leitura, 14/12): sem o bloco "Adicionar próximo exercício" nem o "+" do trilho. */
  leitura?: boolean;
  /** Fora da `TelaDoEditor` ("Prescrição no envio", 29/12): rola com a página, sem grudar nem rolar por dentro. */
  noFluxo?: boolean;
}

/**
 * Coluna da esquerda do editor de treino (mestre): o título "Exercícios" com o selo do total, um item por exercício da sessão
 * e o bloco tracejado "Adicionar próximo exercício" (com o "Criar grupo"). Com `recolhivel`, a lista e o bloco recolhem. O exercício escolhido abre no inspetor, à direita. A
 * sessão vazia nem chega aqui (convite "Monte esta sessão", 10/11).
 * Na web a coluna gruda abaixo da barra ao rolar, com a altura do conteúdo, e rola por dentro se passar da janela (09/12,
 * sem faixa vazia: antes ela acabava centenas de px antes do inspetor, que é mais alto; agora acompanha o exercício aberto).
 */
export function ListaDeExercicios({ children, adicionar, total, recolhivel = false, numeros = [], leitura = false, noFluxo = false }: Props) {
  const lista = usePainelRecolhivel(PAINEL_DA_LISTA, recolhivel);
  const bloco = usePainelRecolhivel(PAINEL_DO_ADICIONAR, recolhivel);
  const [menu, setMenu] = useState(false);
  const abrirMenu = () => setMenu(true);
  const titulo = total != null
    ? <TituloComContagens titulo="Exercícios" nivel={3} variante="rotulo" contagens={[{ texto: String(total), Icone: Dumbbell, cor: 'CIANO' }]} />
    : null;
  const estilo = lista.recolhido ? estilos.colunaRecolhida : estilos.coluna;
  const conteudo = (
    <>
      <PainelRecolhivel painel={lista} nome="lista de exercícios" lado="esquerda" cabecalho={titulo}
        trilho={(expandir) => (
          <TrilhoDoPainel rotulo="Lista de exercícios recolhida">
            {expandir}
            {leitura ? null : <BotaoQuadrado Icone={Plus} rotulo="Adicionar à sessão" aoTocar={abrirMenu} />}
            <NumerosDoTrilho itens={numeros} />
          </TrilhoDoPainel>
        )}>
        <View style={estilos.itens} role="group" accessibilityLabel="Exercícios da sessão">{children}</View>
        {leitura || !adicionar ? null : <PainelRecolhivel painel={bloco} nome="opções de adicionar" lado="vertical"
          trilho={(expandir) => (
            <View style={estilos.linhaAdicionar}>
              <Botao rotulo="Adicionar" tipo="secundario" Icone={Plus} aoTocar={abrirMenu} style={estilos.adicionar} />
              {expandir}
            </View>
          )}>
          {(recolher) => <AdicionarProximoExercicio {...adicionar} acao={recolher} />}
        </PainelRecolhivel>}
      </PainelRecolhivel>
      {menu && adicionar ? <FolhaDeAcoes titulo="Adicionar à sessão" acoes={acoesDeAdicionar(adicionar)} aoFechar={() => setMenu(false)} /> : null}
    </>
  );
  return noFluxo
    ? <View style={estilo} testID="lista-de-exercicios">{conteudo}</View>
    : <FixoAbaixoDaBarra rola style={estilo} testID="lista-de-exercicios">{conteudo}</FixoAbaixoDaBarra>;
}

interface PropsDoItem {
  exercicio: ExercicioPlano;
  posicao: number;
  total: number;
  config: Configuracao | null;
  /** É o que está no inspetor. */
  escolhido: boolean;
  /** Erro da validação do servidor ou da local casado com este exercício (borda vermelha, como no cartão). */
  comProblema: boolean;
  aoEscolher: () => void;
  /** Alça de arrastar (`ui/ArrasteDaLista`). */
  alca?: ReactNode;
  /**
   * Cada série guarda o próprio descanso (falso no membro de grupo com descanso só do grupo: superset, circuito). É o
   * mesmo `descansoPorSerie` do cartão. Sem ele, só o exercício solto entra na pendência "Falta o descanso".
   */
  descansoPorSerie?: boolean;
  /** Visualização (14/12): sem o selo de pendência nem a borda de erro (quem lê não corrige aqui). */
  semPendencias?: boolean;
}

/** "Falta o descanso" (SERIE-ABERTA 0.6): a mesma regra de `pontosDaSessao` (cardio e descanso só do grupo ficam fora). */
function faltaODescanso(e: ExercicioPlano, descansoPorSerie: boolean): boolean {
  return descansoPorSerie && e.modalidade !== 'CARDIO' && agrupar(e.series).some(blocoSemDescanso);
}

/**
 * Selo do item: só pendência ganha selo ("Pronto" em todo item virava ruído, 10/11). Problema, carga ou aviso da
 * validação vêm antes; sem nenhum deles, a série sem descanso vira "Falta o descanso" em âmbar (não trava publicar).
 */
export function seloDoItem(estado: EstadoDoExercicio, semDescanso: boolean): EstadoDoExercicio | { tipo: 'atencao'; texto: string } | undefined {
  if (estado.tipo !== 'sucesso') return estado;
  return semDescanso ? { tipo: 'atencao', texto: TEXTO_FALTA_DESCANSO } : undefined;
}

/** Item da lista: o `ItemDaListaDoEditor` com o selo de pendência e a linha das séries (`linhaDoExercicio`). */
export function ItemDaListaDeExercicios({ exercicio: e, posicao, total, config, escolhido, comProblema, aoEscolher, alca, descansoPorSerie, semPendencias = false }: PropsDoItem) {
  const { novos } = useContext(ContextoDosBlocosNovos);
  const estado = useMemo(() => estadoDoExercicio(e, config, novos), [e, config, novos]);
  const selo = semPendencias ? undefined : seloDoItem(estado, faltaODescanso(e, descansoPorSerie ?? !e.grupoUid));
  // Cardio: o resumo dos blocos ("SIT · 6 × 30 s · ~25 min", "2 blocos · ~30 min"), o mesmo do cabeçalho do inspetor.
  const linha = useMemo(() => (e.modalidade === 'CARDIO' && e.series.length
    ? `Cardio · ${resumoDaLista(e.series.map((s) => s.cardio ?? blocoContinuo()))}`
    : linhaDoExercicio(e, config)), [e, config]);
  const nome = e.nome || 'sem nome';
  const cuidado = useAvisoDeCuidado(e.exercicioId);
  return (
    <ItemDaListaDoEditor numero={posicao + 1} titulo={nome} selo={selo} linha={linha.replace(/(\d) (s|min)(?![a-zà-ú])/g, '$1\u00a0$2')} escolhido={escolhido}
      Icone={e.modalidade === 'CARDIO' ? HeartPulse : undefined}
      aviso={<AlertaDeCuidado exercicioId={e.exercicioId} />}
      comProblema={!semPendencias && (comProblema || estado.tipo === 'perigo')} aoEscolher={aoEscolher} alca={alca} leitura={semPendencias}
      rotulo={`Exercício ${posicao + 1} de ${total}: ${nome}${selo ? `, ${selo.texto}` : ''}. ${linha}${cuidado ? `. ${cuidado.texto}` : ''}`} />
  );
}

const estilos = StyleSheet.create({
  // A folga de 4 px (com a margem negativa, a coluna fica no mesmo lugar) deixa o anel de foco inteiro dentro da rolagem.
  coluna: {
    flexBasis: '30%', minWidth: LARGURA_MINIMA_DA_LISTA + 2 * FOLGA_DO_FOCO, maxWidth: LARGURA_DA_LISTA_DO_TREINO + 2 * FOLGA_DO_FOCO, flexShrink: 0, alignSelf: 'flex-start',
    gap: espaco(1.5), padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO,
  },
  // Recolhida: só o trilho (44 px de alvo e a folga do foco); o inspetor fica com o resto.
  colunaRecolhida: { flexShrink: 0, alignSelf: 'flex-start', padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO },
  itens: { gap: espaco(1) },
  linhaAdicionar: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  adicionar: { flex: 1, justifyContent: 'flex-start' },
});

import { Medal, type LucideIcon } from 'lucide-react-native';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Sessao } from '../../api/tipos';
import { contagem } from '../../dominio/contagens';
import { dataComDia } from '../../dominio/datasDaDivisao';
import { tituloDosEquipamentos } from '../../dominio/equipamentosDoDia';
import { dataParaTela } from '../../dominio/formatos';
import { textoDaContagem } from '../../dominio/recordesPessoais';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoDeAcao, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Cartao } from '../../ui/Cartao';
import { useDestaques } from '../../ui/NumeroDeDestaque';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { ConcluirTreino } from '../ConcluirTreino';
import { DatasDaDivisao } from '../DatasDaDivisao';
import { fraseDaDataDoTreino } from './arranjoDoTreino';

/**
 * Peças da tela do dia de treino (`app/aluno/sessao/[uid]`), só por props: a mesma peça na tela do aluno e no "Ver como o
 * aluno" do treinador (lote 5A, 14/12), que não tem o `AlunoProvider` (lá, o `ConcluirTreino` se desabilita sozinho).
 */

/** Nota do fim da lista do dia (e, com a frase do rascunho, do exercício): onde a série marcada fica. */
export const NOTA_DO_SALVAMENTO = 'Cada série marcada fica salva no aparelho na hora e é enviada quando houver internet.';
export const NOTA_DO_SALVAMENTO_NO_EXERCICIO = `${NOTA_DO_SALVAMENTO} O que você digita também fica guardado no aparelho.`;

/**
 * Cartão do dia: a data, a barra com "x de y séries · a de b exercícios", os recordes, a ação principal ("Começar/Continuar"
 * ou "Ver resumo", dentro do cartão desde 15/12) e, embaixo, o "Concluir treino" como secundário (fantasma enquanto nenhuma
 * série foi feita). `largo` (web, coluna de apoio): as duas frases da data numa só e a nota do salvamento aqui dentro.
 */
export function CartaoDoDia({ data, hoje, feitas, total, exerciciosFeitos, exercicios, acao, recordesNoDia, largo, conclusao, verResumo }: {
  data: string;
  hoje: string;
  feitas: number;
  total: number;
  /** Exercícios com todas as séries marcadas, e quantos o dia tem. */
  exerciciosFeitos: number;
  exercicios: number;
  /** O principal da tela do dia (e o "Treinar de novo"), entre a barra e o "Concluir treino". */
  acao?: ReactNode;
  recordesNoDia: number;
  largo: boolean;
  conclusao: Omit<ComponentProps<typeof ConcluirTreino>, 'tipo'>;
  verResumo: boolean;
}) {
  const { cores, marcaPeca } = useTema();
  const { violeta } = useDestaques();
  const { retornoHabilitado } = useSessao();
  const frase = fraseDaDataDoTreino(data, hoje, retornoHabilitado);
  return (
    <Cartao>
      <View style={estilos.linhaResumo}>
        {data === hoje
          ? <Selo texto={`Hoje · ${dataParaTela(data)}`} tipo="neutro" />
          // Âmbar discreto: o aluno não pode achar que o registro é de hoje.
          : <Selo texto={`Registrando em ${dataComDia(data)}`} tipo="atencao" />}
      </View>
      <View style={estilos.progresso}>
        <Texto variante="suave" numerico>
          {feitas} de {contagem(total, 'série', 'séries')} · {exerciciosFeitos} de {contagem(exercicios, 'exercício', 'exercícios')}
        </Texto>
        <BarraProgresso feitas={feitas} total={total} cor={marcaPeca} trilho={cores.superficie3} />
      </View>
      {recordesNoDia ? (
        <View style={estilos.recordes}>
          <Medal size={18} color={violeta.cor} aria-hidden />
          <Texto numerico cor={violeta.cor}>{textoDaContagem(recordesNoDia)} neste treino</Texto>
        </View>
      ) : null}
      {/* Web: as duas frases da data numa só (`fraseDaDataDoTreino`) e a nota do salvamento aqui dentro. */}
      {largo
        ? frase ? <Texto variante="suave">{frase}</Texto> : null
        : data !== hoje ? <Texto variante="suave">Você está registrando o treino de {dataParaTela(data)}.</Texto> : null}
      {acao}
      <ConcluirTreino {...conclusao} tipo={feitas > 0 ? 'secundario' : 'fantasma'} avisarDataFutura={!largo} comFilaDeMidia semVerResumo={verResumo} />
      {largo ? <Texto variante="suave">{NOTA_DO_SALVAMENTO}</Texto> : null}
    </Cartao>
  );
}

/**
 * O principal da tela do dia ("Começar treino", "Continuar: …", "Ver resumo"): mais alto que o `Botao` e com o mesmo par
 * do `acaoCheia` (a cor de ação da pessoa, 22/12).
 */
export function BotaoDoTreinoDoDia({ rotulo, rotuloAcessivel, Icone, aoTocar }: { rotulo: string; rotuloAcessivel?: string; Icone: LucideIcon; aoTocar: () => void }) {
  const { cores } = useTema();
  const principal = coresDoBotaoDeAcao(cores);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? rotulo}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.cta, { backgroundColor: pressed ? principal.fundoAoPassar : principal.fundo }]}>
      <Icone size={18} color={principal.texto} />
      {/* Nome do exercício longo: uma linha com reticências (o nome inteiro vai no `accessibilityLabel`). */}
      <Texto numberOfLines={1} style={[estilos.ctaTexto, { color: principal.texto }]}>{rotulo}</Texto>
    </Pressable>
  );
}

/** Os equipamentos que o dia pede (só exercícios da biblioteca com equipamento; sem nenhum, nada). */
export function EquipamentosDoDia({ equipamentos, data, hoje }: { equipamentos: string[]; data: string; hoje: string }) {
  return equipamentos.length ? (
    <Cartao titulo={tituloDosEquipamentos(data, hoje)}>
      <Texto numerico>{equipamentos.join(' · ')}</Texto>
    </Cartao>
  ) : null;
}

/** "Outras datas": registrar ou retomar a divisão em outro dia; sempre na tela da divisão (com ou sem dia fixo). */
export function OutrasDatas(props: ComponentProps<typeof DatasDaDivisao>) {
  return (
    // Rótulo de seção leve, sem a faixa do título do cartão: é apoio, não compete com o começar (limpeza de 04/12).
    <Cartao>
      <View style={estilos.rotuloDasDatas}>
        <Texto variante="secao" nivel={2}>Outras datas</Texto>
        <Texto variante="suave">Registrar em outro dia</Texto>
      </View>
      <DatasDaDivisao {...props} />
    </Cartao>
  );
}

/** Cardio e observação da divisão, quando o treinador escreveu. */
export function CardioEObservacao({ sessao }: { sessao: Pick<Sessao, 'cardio' | 'observacao'> }) {
  return sessao.cardio || sessao.observacao ? (
    <Cartao>
      {sessao.cardio ? <Texto>Cardio: {sessao.cardio}</Texto> : null}
      {sessao.observacao ? <Texto variante="suave">{sessao.observacao}</Texto> : null}
    </Cartao>
  ) : null;
}

const estilos = StyleSheet.create({
  recordes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  rotuloDasDatas: { gap: 2 },
  linhaResumo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
  cta: {
    minHeight: ALVO_TOQUE + 4,
    borderRadius: RAIO_CONTROLE,
    paddingHorizontal: espaco(2),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco(1),
  },
  ctaTexto: { flexShrink: 1, fontFamily: fontes.negrito, fontSize: 16, lineHeight: 22 },
  progresso: { gap: espaco(0.75) },
});

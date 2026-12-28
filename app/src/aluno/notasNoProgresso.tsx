import { StyleSheet, View } from 'react-native';

import { notasDeExercicioDoAluno } from '../api/rotas';
import { hojeEmBrasilia } from '../dominio/financeiro';
import { dataCurta, somarDias } from '../dominio/formatos';
import { notasPorData } from '../dominio/notaDoExercicio';
import { textoCurto } from '../dominio/treinoConcluidoMarcadoresDeNota';
import { kgParaTela, type UnidadeDeCarga } from '../dominio/unidadeDeCarga';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { GraficoLinha } from '../ui/GraficoLinha';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

type NotasPorData = ReturnType<typeof notasPorData>;

/** A API aceita até 366 dias por consulta. */
// shortcut: registro com mais de um ano fica sem a marca de nota, buscar por janelas se alguém sentir falta.
const DIAS_DAS_NOTAS = 364;

/**
 * As notas do aluno no Progresso e no Histórico do exercício (D5): as do servidor com as do aparelho por cima. São apoio:
 * sem internet ou com erro, o gráfico e a tabela seguem com as do aparelho. Dado do aluno: só na tela, nunca em log.
 */
export function useNotasDoProgresso(): (exercicioId: string) => NotasPorData {
  const { retornoHabilitado } = useSessao();
  const { notasNoAparelho, online } = useAluno();
  const hoje = hojeEmBrasilia();
  const de = somarDias(hoje, -DIAS_DAS_NOTAS);
  const { dados } = useCarregar(retornoHabilitado && online ? `notas-do-progresso:${de}:${hoje}` : null, () => notasDeExercicioDoAluno(de, hoje));
  return (exercicioId) => notasPorData(exercicioId, dados?.notas ?? [], notasNoAparelho);
}

/** A maior carga por data, com a marca nos dias em que o aluno escreveu nota: o começo dela no balão, inteira na tabela. */
export function GraficoDoProgresso({ nome, pontos, unidade, notas }: {
  nome: string;
  pontos: readonly { data: string; carga: number }[];
  unidade: UnidadeDeCarga;
  notas: NotasPorData;
}) {
  const linhas = (p: { rotulo: string; valor: number; data?: string }, inteira: boolean) => {
    const nota = p.data ? notas.get(p.data) : undefined;
    const valor = `${p.rotulo} · ${String(Math.round(p.valor * 10) / 10).replace('.', ',')} ${unidade}`;
    return nota ? [valor, `Nota: ${inteira ? nota : textoCurto(nota)}`] : [valor];
  };
  return (
    <GraficoLinha
      pontos={pontos.map((p) => ({ rotulo: dataCurta(p.data), valor: kgParaTela(p.carga, unidade) ?? p.carga, data: p.data, comNota: notas.has(p.data) }))}
      unidade={unidade}
      descricao={`Maior carga de trabalho de ${nome} por data`}
      semUltimo
      {...(notas.size ? { textoDaDica: (p) => linhas(p, false), faladoDaDica: (p) => linhas(p, true).join('. ') } : null)}
    />
  );
}

/** A nota inteira, embaixo da linha da data na tabela. */
export function NotaDaData({ texto }: { texto: string | undefined }) {
  return texto ? <View style={estilos.nota}><Texto variante="pequeno">{`Nota: ${texto}`}</Texto></View> : null;
}

const estilos = StyleSheet.create({
  nota: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
});

import { CircleHelp, TriangleAlert } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AlertasDoTreino } from '../api/tipos';
import { NIVEIS } from '../dominio/cuidados';
import { avisoDoExercicio, avisoDoMovimento, type AvisoDoExercicio, origemDoCuidado } from '../dominio/minhaSaude';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Alerta } from './Estados';
import { Texto } from './Texto';

/**
 * Avisos de cuidado no treino do aluno (editor do plano dele): a tela põe os dados no contexto e cada exercício mostra o seu,
 * com ícone e texto. Sem dados (modelo, revisão, sem cuidado) nada aparece. `falhou`: não deu para conferir, e a tela diz.
 */
const Contexto = createContext<{ dados: AlertasDoTreino | null; falhou: boolean }>({ dados: null, falhou: false });

export function ProvedorDeCuidados({ dados, falhou = false, children }: { dados: AlertasDoTreino | null; falhou?: boolean; children: ReactNode }) {
  return <Contexto.Provider value={{ dados, falhou }}>{children}</Contexto.Provider>;
}

export const useAvisoDeCuidado = (exercicioId: string | null | undefined) => avisoDoExercicio(useContext(Contexto).dados, exercicioId);

/** Na escolha de exercício: só o que pede conferência, sem o "Regiões não informadas" em cada linha. */
export function useAlertasDaEscolha() {
  const { dados } = useContext(Contexto);
  return (exercicioId: string) => (dados?.semRegioes.includes(exercicioId) ? null : avisoDoExercicio(dados, exercicioId));
}

/** Na lista de itens da mobilidade: o aviso de cada movimento pelo nome. */
export function useAvisoDeMovimento() {
  const { dados } = useContext(Contexto);
  return (nome: string) => avisoDoMovimento(dados, nome);
}

/** `nome`: dito antes do texto quando o aviso não está na linha do próprio item (as alternativas). */
export function AlertaDeCuidado({ exercicioId, nome }: { exercicioId: string | null | undefined; nome?: string }) {
  const aviso = useAvisoDeCuidado(exercicioId);
  return aviso ? <Aviso aviso={aviso} nome={nome} /> : null;
}

export function AlertaDeMovimento({ nome }: { nome: string }) {
  const aviso = useAvisoDeMovimento()(nome);
  return aviso ? <Aviso aviso={aviso} /> : null;
}

function Aviso({ aviso, nome }: { aviso: AvisoDoExercicio; nome?: string }) {
  const { cores } = useTema();
  const cor = aviso.forte ? cores.perigo : aviso.discreto ? cores.textoSuave : cores.atencao;
  const Icone = aviso.discreto ? CircleHelp : TriangleAlert;
  return (
    <View style={estilos.linha} testID="alerta-de-cuidado">
      <Icone size={14} color={cor} strokeWidth={2.25} style={estilos.icone} aria-hidden />
      <Texto variante="pequeno" cor={cor} style={estilos.texto}>{nome ? `${nome}: ${aviso.texto}` : aviso.texto}</Texto>
    </View>
  );
}

/** No alto do treino: o que foi informado, por quem, e o que não gera aviso. */
export function CuidadosNoAlto() {
  const { dados, falhou } = useContext(Contexto);
  if (falhou) return <Alerta tom="atencao" texto="Não foi possível conferir os cuidados deste aluno." />;
  if (!dados) return null;
  if (dados.restrito) return dados.exercicios.length || dados.movimentos?.length ? <Alerta tom="atencao" texto="Há restrições para este aluno. Fale com o responsável." /> : null;
  if (!dados.cuidados.length && !dados.semAlerta.length) return null;
  return (
    <View style={estilos.alto} testID="cuidados-do-aluno">
      <Texto variante="secao">Cuidados deste aluno</Texto>
      {dados.cuidados.map((c) => (
        <View key={c.id}>
          <Texto>{[c.titulo, NIVEIS.find((n) => n.valor === c.nivel)?.rotulo].filter(Boolean).join(' · ')}</Texto>
          {c.orientacao ? <Texto variante="pequeno">Orientação para este aluno: {c.orientacao}</Texto> : null}
          {c.orientacaoDaConsultoria ? <Texto variante="pequeno">Orientação da consultoria: {c.orientacaoDaConsultoria}</Texto> : null}
          {c.preferidos?.length ? <Texto variante="pequeno">Preferir: {c.preferidos.map((p) => p.nome).join(', ')}</Texto> : null}
          <Texto variante="suave">{origemDoCuidado(c)}</Texto>
        </View>
      ))}
      {dados.semAlerta.length ? <Texto variante="pequeno">Sem aviso automático no treino: {dados.semAlerta.join(', ')}.</Texto> : null}
      {dados.cuidados.length ? <Texto variante="suave">Regiões de exercícios e movimentos: classificação técnica.</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  icone: { marginTop: 2 },
  texto: { flex: 1, minWidth: 0 },
  alto: { gap: espaco(1) },
});

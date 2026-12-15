import { StyleSheet, View } from 'react-native';

import { aguaDoAlunoParaTreinador, listarPlanos, versaoPlano } from '../api/rotas';
import type { ConteudoDieta } from '../api/tipos';
import { DIAS_DA_AGUA, resumoDaAgua, ultimosDiasDeAgua } from '../dominio/aguaDoDia';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { somarDias } from '../dominio/formatos';
import { barrasDaAgua } from '../dominio/graficoDaAgua';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';
import { GraficoDaAgua } from './GraficoDaAgua';
import { useCarregarDaFicha } from './cacheDaFicha';

/**
 * Água na ficha (docs/planos/agua-do-aluno.md; 24/11): a linha "● Registrou 5 de 7 dias · média 1,5 L por dia · meta 3,0 L"
 * (a bolinha em azul-água, `identificacao.AGUA`, só para ver) e o gráfico dos últimos 7 dias (`GraficoDaAgua`, do mais
 * antigo a "Hoje"), com a "Água por dia" da dieta publicada em uso como linha da meta. Dia sem registro é coluna vazia,
 * nunca zero; nenhum registro na semana fica só na frase (sete colunas vazias não dizem nada, guia de 11/11, pág. 33). O
 * dia que chegou à meta leva o ✓ (27/11, pedido do Gustavo); o resto só mostra, sem frase de "não cumpriu". Quem renderiza
 * já checou `REGISTRO_LER` e `ALUNO_SENSIVEL_LER` (dado de dieta); a meta só vem com `DIETA_LER` (`comDieta`).
 */
/** A chave e a busca do cartão (as mesmas do pré-carregamento da ficha, `preCarregarDaFicha`). */
export function consultaDaAgua(alunoId: string, comDieta: boolean) {
  const hoje = hojeDoCiclo();
  return {
    hoje,
    chave: `agua:${alunoId}:${hoje}:${comDieta}`,
    buscar: async () => {
      const [registros, meta] = await Promise.all([
        aguaDoAlunoParaTreinador(alunoId, somarDias(hoje, -(DIAS_DA_AGUA - 1)), hoje),
        comDieta ? metaDaDietaEmUso(alunoId) : Promise.resolve(undefined),
      ]);
      return { dias: ultimosDiasDeAgua(registros, hoje), meta };
    },
  };
}

export function CartaoAgua({ alunoId, comDieta, esticar = true }: {
  alunoId: string; comDieta: boolean;
  /** Cresce até a base de quem o contém (a linha das contagens, ou o fim de uma pilha da ficha); `false` no meio de uma pilha. */
  esticar?: boolean;
}) {
  const { identificacao } = useTema();
  const consulta = consultaDaAgua(alunoId, comDieta);
  const hoje = consulta.hoje;
  const { dados, erro, recarregar } = useCarregarDaFicha(consulta.chave, consulta.buscar);
  const meta = dados ? (typeof dados.meta === 'number' ? dados.meta : null) : null;
  const semRegistro = !!dados && dados.dias.every((d) => d.aguaMl === null);
  // Só diz o que a dieta tem; nunca "não cumpriu" (sem marcação não é meta perdida).
  const notaDaMeta = !dados ? null
    : dados.meta === 'sem-dieta' ? 'Sem dieta publicada em uso: o aluno só vê a marcação com a “Água por dia” da dieta.'
      : dados.meta === null ? 'A dieta em uso não tem “Água por dia”: o aluno só vê a marcação com a meta.' : null;
  const grafico = dados && !semRegistro ? barrasDaAgua(dados.dias, hoje, meta) : null;
  return (
    <Cartao titulo="Água" descricao="O que o aluno marcou nos últimos 7 dias, em copos de 250 ml." style={esticar ? estilos.esticar : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados === undefined && !erro ? <Esqueleto cartoes={1} /> : null}
      {dados ? (
        <>
          <View style={estilos.resumo}>
            {semRegistro ? null : <View aria-hidden style={[estilos.bolinha, { backgroundColor: identificacao.AGUA.cor }]} />}
            <Texto style={estilos.frase}>{resumoDaAgua(dados.dias, meta)}</Texto>
          </View>
          {notaDaMeta ? <Texto variante="suave">{notaDaMeta}</Texto> : null}
          {grafico ? <GraficoDaAgua grafico={grafico} /> : null}
        </>
      ) : null}
    </Cartao>
  );
}

/**
 * "Água por dia" da dieta publicada em uso (a ativa): o número, `null` quando a dieta não tem a água e `'sem-dieta'`
 * quando não há dieta publicada em uso (a tela explica cada caso de um jeito).
 */
async function metaDaDietaEmUso(alunoId: string): Promise<number | null | 'sem-dieta'> {
  const planos = await listarPlanos('dieta', alunoId);
  const ativa = planos.find((p) => p.ativo && p.versaoPublicada > 0);
  if (!ativa) return 'sem-dieta';
  const versao = await versaoPlano<ConteudoDieta>('dieta', ativa.id, ativa.versaoPublicada);
  return versao.conteudo.aguaLitros ?? null;
}

const estilos = StyleSheet.create({
  // Na linha das contagens os dois cartões têm a mesma altura (a ficha estica a linha).
  esticar: { flexGrow: 1 },
  // Bolinha na altura da primeira linha (corpo 15/21), para a frase que quebra em 390 px.
  resumo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  bolinha: { width: 10, height: 10, borderRadius: 5, marginTop: 5.5 },
  frase: { flexShrink: 1 },
});

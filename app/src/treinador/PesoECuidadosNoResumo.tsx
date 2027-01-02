import { ChevronRight, Info } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { listarCuidados, pesosDoAluno } from '../api/rotas';
import { avisoDeCuidados, ultimoPeso } from '../dominio/fichaDoAluno';
import { dataParaTela, numeroParaTela } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';
import { useCarregarDaFicha } from './cacheDaFicha';

/**
 * Última medição no Resumo (só monta com `ALUNO_SENSIVEL_LER`; guia de 11/11, pág. 31): o último peso com a data em que
 * foi registrado, nunca "peso atual", e o caminho para a Evolução. Sem gráfico: o gráfico mora na aba Evolução.
 */
export function UltimaMedicao({ alunoId, aoVerEvolucao }: { alunoId: string; aoVerEvolucao: (() => void) | null }) {
  const pesos = useCarregarDaFicha(`peso:${alunoId}`, () => pesosDoAluno(alunoId));
  const ultimo = pesos.dados ? ultimoPeso(pesos.dados) : null;
  return (
    // `preencher`: esticado ao lado da Atividade recente (três colunas), o peso fica no topo e o "Ver evolução" no pé (15/12).
    <Cartao titulo="Última medição" style={estilos.bloco} preencher>
      {pesos.erro && !pesos.dados ? <MensagemErro texto={textoDoErro(pesos.erro)} erro={pesos.erro} tentarDeNovo={pesos.recarregar} /> : null}
      {!pesos.dados && !pesos.erro ? <Esqueleto cartoes={1} texto="Carregando o peso" /> : null}
      {pesos.dados && !ultimo ? <Texto variante="suave">Nenhum peso registrado.</Texto> : null}
      {ultimo ? (
        <View style={estilos.valor} accessible accessibilityLabel={`Último peso: ${numeroParaTela(ultimo.pesoKg)} kg, registrado em ${dataParaTela(ultimo.data)}`}>
          <Texto variante="bloco" numerico>{numeroParaTela(ultimo.pesoKg)} kg</Texto>
          <Texto variante="suave" numerico>Registrado em {dataParaTela(ultimo.data)}</Texto>
        </View>
      ) : null}
      {pesos.dados && aoVerEvolucao ? (
        <View style={estilos.atalho}>
          <Botao rotulo="Ver evolução" tipo="fantasma" Icone={ChevronRight} aoTocar={aoVerEvolucao} />
        </View>
      ) : null}
    </Cartao>
  );
}

/**
 * Aviso discreto dos cuidados de saúde no Resumo (só com `ALUNO_SENSIVEL_LER`): só a contagem (`avisoDeCuidados`), com o atalho para a
 * aba Ficha do aluno. Erro na busca não derruba nada: o aviso some (o cartão dos Cuidados de saúde, na aba Ficha, mostra o erro).
 */
export function AvisoDeCuidadosNoResumo({ alunoId, aoVerCuidados }: { alunoId: string; aoVerCuidados: () => void }) {
  const { cores } = useTema();
  const cuidados = useCarregarDaFicha(`cuidados:${alunoId}`, () => listarCuidados(alunoId));
  const aviso = cuidados.dados ? avisoDeCuidados(cuidados.dados, true) : null;
  if (!aviso) return null;
  return (
    // Informativo, em neutro: não é status de ação nem erro (decisão 4 do plano); nenhum detalhe do cuidado aparece aqui.
    <View style={[estilos.aviso, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <Info size={18} color={cores.textoSuave} strokeWidth={2} />
      <Texto style={estilos.textoDoAviso}>{aviso}</Texto>
      <Botao rotulo="Ver na ficha" rotuloAcessivel={`${aviso}: ver na ficha do aluno`} tipo="fantasma" Icone={ChevronRight} aoTocar={aoVerCuidados} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  valor: { gap: 2 },
  atalho: { flexDirection: 'row', marginTop: 'auto' },
  aviso: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1), alignSelf: 'flex-start', maxWidth: '100%',
    borderWidth: 1, borderRadius: RAIO, paddingLeft: espaco(1.5), paddingRight: espaco(0.5),
  },
  textoDoAviso: { flexShrink: 1 },
});

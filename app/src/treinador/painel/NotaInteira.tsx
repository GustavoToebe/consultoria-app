import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { notasDeExercicioDoAlunoParaTreinador } from '../../api/rotas';
import { NOTA_INTEIRA_NAO_ENCONTRADA, NOTA_INTEIRA_SEM_PERMISSAO, notaDoAviso, type LinhaDaNota } from '../../dominio/avisosDeNota';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/**
 * A nota inteira de um aviso, buscada só quando se pede (a lista de avisos traz só o trecho, D7): lê a nota do dia na ficha do
 * aluno (`GET /alunos/{id}/notas-de-exercicio`, que exige `ALUNO_SENSIVEL_LER` para o texto). `texto` é a nota inteira quando já chegou;
 * `rodape` é o botão "Ver nota inteira" ou o carregando, o erro com "Tentar de novo" e a razão curta de não haver texto.
 * Dado do aluno: nunca em log.
 */
export function useNotaInteira(nota: LinhaDaNota) {
  const [pedida, setPedida] = useState(false);
  const lida = useCarregar(pedida ? `nota-inteira:${nota.chave}` : null, () => notasDeExercicioDoAlunoParaTreinador(nota.alunoId, nota.data, nota.data));
  const achada = lida.dados ? notaDoAviso(lida.dados.notas, nota) : null;
  // 403 da ficha = sem permissão para o dado sensível: não é falha, fica o trecho com a razão curta (sem "Tentar de novo").
  const recusada = (lida.erro as { status?: number } | undefined)?.status === 403;
  const pronta = pedida && !lida.carregando && !lida.erro && !!lida.dados;
  return {
    texto: pronta ? achada?.texto?.trim() || null : null,
    rodape: !nota.cortada ? null : (
      <RodapeDaNotaInteira pedida={pedida} carregando={pedida && lida.carregando} erro={recusada ? undefined : lida.erro}
        razao={recusada || (pronta && !achada?.texto) ? (!recusada && !achada ? NOTA_INTEIRA_NAO_ENCONTRADA : NOTA_INTEIRA_SEM_PERMISSAO) : null}
        aoPedir={() => setPedida(true)} tentarDeNovo={lida.recarregar} />
    ),
  };
}

function RodapeDaNotaInteira({ pedida, carregando, erro, razao, aoPedir, tentarDeNovo }: {
  pedida: boolean; carregando: boolean; erro: unknown; razao: string | null; aoPedir: () => void; tentarDeNovo: () => void;
}) {
  const { cores } = useTema();
  if (!pedida) return <Botao tipo="fantasma" tamanho="pequeno" rotulo="Ver nota inteira" aoTocar={aoPedir} style={estilos.botao} />;
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={tentarDeNovo} />;
  if (carregando) {
    return (
      <View style={estilos.carregando} accessibilityLabel="Buscando a nota inteira" accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={cores.textoSuave} />
        <Texto variante="pequeno">Buscando a nota inteira…</Texto>
      </View>
    );
  }
  return razao ? <Texto variante="pequeno" style={estilos.razao}>{razao}</Texto> : null;
}

/** Põe o ícone ou o rótulo do `Botao` pequeno (recuo de 10 e borda de 1) na mesma linha vertical do texto da nota (recuo de 4). */
export const RECUO_DO_BOTAO = espaco(0.5) - espaco(1.25) - 1;

const estilos = StyleSheet.create({
  botao: { alignSelf: 'flex-start', marginLeft: RECUO_DO_BOTAO },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(0.5), minHeight: 32 },
  razao: { paddingHorizontal: espaco(0.5) },
});

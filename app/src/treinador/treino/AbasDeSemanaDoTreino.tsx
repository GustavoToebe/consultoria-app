import { Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MAXIMO_DE_SEMANAS, rotuloDaSemana } from '../../dominio/semanasDoTreino';
import { espaco } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { Botao } from '../../ui/Botao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';

interface Props {
  /** Quantas semanas o plano tem (1 = sessões na raiz, sem abas). */
  quantas: number;
  /** A semana aberta (0 = Semana 1). */
  aberta: number;
  /** Semanas com problema da validação (índices). */
  comErro: ReadonlySet<number>;
  aoAbrir: (semana: number) => void;
  /** Sem os dois (a visualização, 14/12): só as abas para trocar de semana, sem adicionar nem remover. */
  aoAdicionar?: () => void;
  aoRemover?: (semana: number) => void;
}

/**
 * Semanas do treino (14/12, D5): com uma semana só aparece "Adicionar semana" (o plano vira a Semana 1 e a Semana 2 nasce
 * copiada dela, com uids novos); com duas ou mais, abas "Semana 1..N" com o "+" à direita e "Remover semana N" abaixo,
 * confirmado num painel (sai só do rascunho e dá para desfazer).
 */
export function AbasDeSemanaDoTreino({ quantas, aberta, comErro, aoAbrir, aoAdicionar, aoRemover }: Props) {
  const [removendo, setRemovendo] = useState(false);
  const noLimite = quantas >= MAXIMO_DE_SEMANAS;
  const adicionar = !aoAdicionar ? null : (
    <Botao rotulo="Adicionar semana" tipo="secundario" Icone={Plus} tamanho="pequeno" aoTocar={aoAdicionar}
      desabilitado={noLimite} motivo={noLimite ? `No máximo ${MAXIMO_DE_SEMANAS} semanas.` : undefined} />
  );
  if (quantas <= 1) return adicionar ? <View style={estilos.sozinho}>{adicionar}</View> : null;
  return (
    <View style={estilos.grupo}>
      <Abas ativa={String(aberta)} aoMudar={(v) => aoAbrir(Number(v))} depois={adicionar ?? undefined}
        abas={Array.from({ length: quantas }, (_, i) => ({
          valor: String(i), rotulo: rotuloDaSemana(i), problema: comErro.has(i) ? ('perigo' as const) : undefined,
        }))} />
      {aoRemover ? <View style={estilos.sozinho}>
        <Botao rotulo={`Remover ${rotuloDaSemana(aberta).toLowerCase()}`} tipo="perigo" Icone={Trash2} tamanho="pequeno"
          aoTocar={() => setRemovendo(true)} />
      </View> : null}
      <PainelConfirmacao visivel={removendo} titulo={`Remover a ${rotuloDaSemana(aberta)}?`}
        mensagem="As sessões desta semana saem do rascunho; o aluno só vê a mudança quando você publicar. Dá para desfazer logo depois."
        rotuloConfirmar="Remover semana" perigo
        aoConfirmar={() => { setRemovendo(false); aoRemover?.(aberta); }} aoCancelar={() => setRemovendo(false)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  sozinho: { flexDirection: 'row' },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { informarCuidado, meusCuidados } from '../../api/rotas';
import type { TipoDeMomento } from '../../dominio/cicloMenstrual';
import { novoUid } from '../../dominio/uid';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Os momentos do ciclo que também podem ser um cuidado de saúde, com o que vai escrito nele. */
export const CUIDADO_DO_MOMENTO: Partial<Record<TipoDeMomento, string>> = { GESTANTE: 'Gestante', POS_PARTO: 'Pós-parto' };

/**
 * Do ciclo para os cuidados (`docs/planos/cuidados-de-saude.md`, E6): só com o "Informar" dela, dizendo antes o que vai e quem
 * vê. A data do momento não vai, e o cuidado não muda com o ciclo. Quem já tem o mesmo cuidado aberto não recebe a pergunta.
 */
export function OferecerCuidado({ oQue, aoFechar }: { oQue: string; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const { dados } = useCarregar('ciclo-cuidado', () => meusCuidados());
  const [pedidoId] = useState(novoUid);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);

  const jaTem = dados?.some((c) => c.tipo === 'GESTACAO_E_POS_PARTO' && c.oQue === oQue && (c.situacao === 'INFORMADO' || c.situacao === 'CONFIRMADO'));
  if (!dados || jaTem) return null;

  const informar = () => {
    setEnviando(true);
    setFalha(null);
    informarCuidado({ tipo: 'GESTACAO_E_POS_PARTO', pedidoId, oQue }).then(
      () => { avisar('Informado nos cuidados de saúde.', 'sucesso'); aoFechar(); },
      (e: unknown) => { setEnviando(false); setFalha(e); },
    );
  };

  return (
    <Folha visivel titulo="Cuidados de saúde" aoFechar={aoFechar}
      statusDoRodape={falha ? <MensagemErro texto={textoDoErro(falha)} /> : undefined}
      rodape={(
        <View style={estilos.acoes}>
          <Botao rotulo="Agora não" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Informar" aoTocar={informar} carregando={enviando} />
        </View>
      )}>
      <View testID="oferecer-cuidado" style={estilos.bloco}>
        <Texto variante="subtitulo">Quer informar também nos cuidados de saúde?</Texto>
        <Texto>Será enviado: Gestação e pós-parto, {oQue}.</Texto>
        <Texto>Seu treinador vai ver esse cuidado, mesmo que você não compartilhe o ciclo.</Texto>
        <Texto variante="suave">Mudar o momento ou apagar o ciclo não altera o cuidado. Ele fica em Minha conta, Minha saúde.</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1) },
  acoes: { flexDirection: 'row', justifyContent: 'flex-end', gap: espaco(1) },
});

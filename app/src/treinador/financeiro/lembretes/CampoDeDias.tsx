import { StyleSheet, View } from 'react-native';

import { lerDiasDigitados, opcoesDeDias, textoDaOpcaoDeDias } from '../../../dominio/telaDosLembretes';
import { espaco } from '../../../tema/tokens';
import { MensagemDeErro } from '../../../ui/Campo';
import { EscolhaSuspensa } from '../../../ui/EscolhaSuspensa';

/**
 * "Quando mandar" com o valor "3 dias antes" / "1 dia depois" (11/12): o "digite ou escolha" das Séries e do Descanso (`ui/EscolhaSuspensa` com `digitado`), de 1
 * ao máximo da API (o 0, "não manda", é o interruptor do momento). O 422 do servidor aparece embaixo, no campo.
 */
export function CampoDeDias({ rotulo, titulo, tipo, valor, maximo, aoMudar, desabilitado, motivo, erro, alturaMinima }: {
  rotulo: string;
  tipo: 'ANTES' | 'DEPOIS';
  titulo: string;
  valor: number;
  maximo: number;
  aoMudar: (n: number) => void;
  desabilitado: boolean;
  motivo?: string;
  erro?: string | null;
  /** A altura da caixa do "No dia" ao lado (o valor dela quebra em 2 linhas na coluna estreita): as três do mesmo tamanho. */
  alturaMinima?: number;
}) {
  return (
    <View style={estilos.campo}>
      <EscolhaSuspensa<number> rotulo={rotulo} titulo={titulo} valor={valor} opcoes={opcoesDeDias(maximo, tipo)}
        rotuloDaBusca="Digite ou escolha" textoVazio={`Digite um número de 1 a ${maximo}.`}
        digitado={{ maxLength: 2, opcao: (t) => { const n = lerDiasDigitados(t, maximo); return n === null ? null : { valor: n, rotulo: textoDaOpcaoDeDias(n, tipo) }; } }}
        desabilitado={desabilitado} motivo={motivo} style={alturaMinima ? { minHeight: alturaMinima } : undefined}
        aoMudar={(n) => { if (n !== valor) aoMudar(n); }} />
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Na coluna do momento: não cresce (a sobra da coluna fica com a prévia) e não estica além de 280.
  campo: { gap: espaco(0.5), maxWidth: 280 },
});

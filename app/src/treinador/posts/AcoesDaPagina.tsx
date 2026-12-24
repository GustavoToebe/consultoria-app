import { ArrowLeft, ArrowRight, Copy, Trash2, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { PAGINAS_MAXIMAS } from '../../dominio/post';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { IconeBotao } from '../../ui/IconeBotao';

/** O que se faz com a página aberta, embaixo da prévia: mudar de lugar, duplicar e apagar (com Desfazer no aviso). */
export function AcoesDaPagina({ atual, total, travada, aoMover, aoDuplicar, aoApagar }: {
  atual: number;
  total: number;
  /** Por que a ordem não muda agora (a imagem ainda está subindo); `null` libera. */
  travada: string | null;
  aoMover: (sentido: -1 | 1) => void;
  aoDuplicar: () => void;
  aoApagar: () => void;
}) {
  return (
    <View style={estilos.linha}>
      <IconeBotao Icone={ArrowLeft} rotulo="Mover página para antes" dica="Mover página para antes" aoTocar={() => aoMover(-1)} desabilitado={travada !== null || atual === 0} motivo={travada ?? 'Já é a primeira página.'} />
      <IconeBotao Icone={ArrowRight} rotulo="Mover página para depois" dica="Mover página para depois" aoTocar={() => aoMover(1)} desabilitado={travada !== null || atual === total - 1} motivo={travada ?? 'Já é a última página.'} />
      <Acao rotulo="Duplicar" Icone={Copy} motivo={travada ?? (total >= PAGINAS_MAXIMAS ? `O post tem até ${PAGINAS_MAXIMAS} páginas.` : null)} aoTocar={aoDuplicar} />
      <Acao rotulo="Apagar" Icone={Trash2} motivo={travada ?? (total === 1 ? 'O post precisa de uma página.' : null)} aoTocar={aoApagar} />
    </View>
  );
}

/** No PC o motivo é uma dica; no celular vai no nome lido, porque uma linha embaixo do botão desalinharia a fila. */
function Acao({ rotulo, Icone, motivo, aoTocar }: { rotulo: string; Icone: LucideIcon; motivo: string | null; aoTocar: () => void }) {
  const nome = `${rotulo} página`;
  return (
    <DicaDoBotao rotulo={nome} motivo={motivo ?? undefined}>
      {(noBotao) => <Botao rotulo={rotulo} rotuloAcessivel={noBotao ? `${nome}. ${noBotao}` : nome} Icone={Icone} tipo="fantasma" tamanho="pequeno" desabilitado={motivo !== null} aoTocar={aoTocar} />}
    </DicaDoBotao>
  );
}

const estilos = StyleSheet.create({ linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) } });

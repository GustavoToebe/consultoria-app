import { RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { MidiaPendente } from '../../dominio/midiaDoTreino';
import { estadoDaFilaDeMidia } from '../../dominio/salvarTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';

interface Props {
  /** A mídia deste treino na fila do aparelho (`useAluno().midias` da conclusão). */
  midias: readonly MidiaPendente[];
  aoTentarDeNovo: (id: string) => void;
  aoRemover: (id: string) => void;
}

/**
 * Fotos e vídeo do treino que ainda estão no aparelho: uma linha curta com o que espera envio e, para o que não enviou,
 * o motivo com "Tentar de novo" (quando repetir pode resolver) e "Remover" (com confirmação, porque o arquivo sai do
 * aparelho). Some quando tudo foi enviado.
 */
export function FilaDeMidiaDoTreino({ midias, aoTentarDeNovo, aoRemover }: Props) {
  const { cores } = useTema();
  const [removendo, setRemovendo] = useState<{ id: string; nome: string } | null>(null);
  const estado = estadoDaFilaDeMidia(midias);
  if (!estado.pendentes && !estado.falhas.length) return null;
  return (
    <View style={estilos.bloco}>
      {estado.pendentes ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{estado.pendentes}</Texto> : null}
      {estado.tituloDasFalhas ? (
        <Alerta tom="atencao" titulo={estado.tituloDasFalhas}>
          <View style={estilos.falhas}>
            {estado.falhas.map((f) => (
              <View key={f.id} style={estilos.falha}>
                <Texto cor={cores.texto}>{`${f.nome} · Não enviou`}</Texto>
                <Texto variante="pequeno">{f.motivo}</Texto>
                <LinhaDeAcoes>
                  {f.podeTentar ? (
                    <Botao rotulo="Tentar de novo" rotuloAcessivel={`Tentar de novo: ${f.nome.toLowerCase()}`} tipo="secundario" Icone={RotateCcw}
                      aoTocar={() => aoTentarDeNovo(f.id)} />
                  ) : null}
                  <Botao rotulo="Remover" rotuloAcessivel={`Remover ${f.nome.toLowerCase()}`} tipo="secundario" Icone={Trash2}
                    aoTocar={() => setRemovendo({ id: f.id, nome: f.nome })} />
                </LinhaDeAcoes>
              </View>
            ))}
          </View>
        </Alerta>
      ) : null}
      <PainelConfirmacao visivel={removendo !== null} titulo={`Remover ${removendo?.nome.toLowerCase() ?? 'mídia'}?`}
        mensagem="O arquivo sai deste aparelho e não vai para o seu treinador." rotuloConfirmar="Remover" perigo
        aoCancelar={() => setRemovendo(null)}
        aoConfirmar={() => {
          const alvo = removendo;
          setRemovendo(null);
          if (alvo) aoRemover(alvo.id);
        }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1), flexBasis: '100%' },
  falhas: { gap: espaco(1.5), marginTop: espaco(0.5) },
  falha: { gap: espaco(0.5) },
});

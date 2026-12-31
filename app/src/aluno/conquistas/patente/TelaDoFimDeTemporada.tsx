import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { EstiloDoElo, FimDeTemporada } from '../../../api/gamificacaoTipos';
import { degrauAnterior, textosDoFimDeTemporada } from '../../../dominio/comemoracaoDaPatente';
import { Botao } from '../../../ui/Botao';
import { Texto } from '../../../ui/Texto';
import { NumerosDaTemporada } from '../NumerosDaTemporada';
import { CenaDaPatente, TelaCheia } from './CenaDaPatente';

/** Onde toda temporada começa. */
const COMECO = { codigo: 'FERRO', nome: 'Ferro', divisao: 3 } as const;

/**
 * O fim da temporada em tela cheia, em dois passos: o rank final com a cena da subida de patente e os números, e depois a
 * temporada nova, parada (a comemoração é uma só).
 */
export default function TelaDoFimDeTemporada({ fim, aoMostrar, aoFechar }: { fim: FimDeTemporada & { estilo?: EstiloDoElo }; aoMostrar?: () => void; aoFechar: () => void }) {
  const [naNova, setNaNova] = useState(false);
  const { encerrada, nova } = textosDoFimDeTemporada(fim);
  const { rank } = fim.encerrada;
  return (
    <TelaCheia testID="fim-de-temporada" falado={(naNova ? nova : encerrada).falado} aoFechar={aoFechar}>
      {naNova ? (
        <CenaDaPatente key="nova" quieta estilo={fim.estilo} de={COMECO} para={COMECO} textos={{ antes: nova.antes, nome: nova.nome, falta: nova.fim }}
          acoes={<Botao rotulo="Começar" cheio aoTocar={aoFechar} style={estilos.pilula} />}>
          <Texto style={estilos.texto}>{nova.recomeco}</Texto>
          <Texto variante="suave" style={estilos.texto}>{nova.moldura}</Texto>
        </CenaDaPatente>
      ) : (
        <CenaDaPatente key="encerrada" estilo={fim.estilo} de={degrauAnterior(rank)} para={rank} textos={encerrada} aoMostrar={aoMostrar}
          acoes={<Botao rotulo="Continuar" cheio aoTocar={() => setNaNova(true)} style={estilos.pilula} />}>
          <NumerosDaTemporada temporada={fim.encerrada} />
        </CenaDaPatente>
      )}
    </TelaCheia>
  );
}

const estilos = StyleSheet.create({
  pilula: { borderRadius: 24, minHeight: 48 },
  texto: { textAlign: 'center', maxWidth: 440 },
});

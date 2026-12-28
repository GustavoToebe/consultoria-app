import type { Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import {
  MAXIMO_TITULO,
  sugestoesDeTitulo,
  tituloForaDoIntervalo,
  type IntervaloDasFotos,
} from '../../dominio/comparacaoDeFotos';
import { dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

/** Aba "Texto" da folha "Criar imagem": o título (com os prontos do intervalo real) e as etiquetas "Antes" e "Depois". */
export function AbaDoTexto({ comMoldura, titulo, erro, intervalo, etiquetas, campoRef, aoMudarTitulo, aoSairDoTitulo, aoMudarEtiquetas }: {
  /** O título só existe com moldura. */
  comMoldura: boolean;
  titulo: string;
  erro: string | null;
  intervalo: IntervaloDasFotos | null;
  /** `null` = não se aplica (mais de duas fotos ou a mesma data): o interruptor não aparece. */
  etiquetas: boolean | null;
  campoRef: Ref<TextInput>;
  aoMudarTitulo: (titulo: string) => void;
  aoSairDoTitulo: () => void;
  aoMudarEtiquetas: (ligadas: boolean) => void;
}) {
  const prontos = sugestoesDeTitulo(intervalo);
  const aviso = tituloForaDoIntervalo(titulo, intervalo);
  return (
    <View style={estilos.aba}>
      {comMoldura ? (
        <View style={estilos.titulo}>
          <Campo ref={campoRef} rotulo="Título (opcional)" valor={titulo} aoMudar={aoMudarTitulo} onBlur={aoSairDoTitulo} erro={erro} maxLength={MAXIMO_TITULO}
            ajuda={intervalo ? `As fotos vão de ${dataParaTela(intervalo.de)} a ${dataParaTela(intervalo.ate)}: ${intervalo.dias} ${intervalo.dias === 1 ? 'dia' : 'dias'}.` : 'As fotos são da mesma data.'} />
          {aviso && !erro ? <Texto variante="pequeno" role="status">{aviso} Confira o título.</Texto> : null}
          {prontos.length ? <Escolha descricao="Títulos prontos" chips compacta opcoes={prontos.map((p) => ({ valor: p, rotulo: p }))} valor={titulo} aoMudar={aoMudarTitulo} /> : null}
        </View>
      ) : <Texto variante="suave">Sem moldura, a imagem não leva título. Para ter um, escolha Marca, Escura ou Clara em Modelo.</Texto>}
      {etiquetas !== null ? <Interruptor rotulo="“Antes” e “Depois” nas fotos" valor={etiquetas} ajuda="Pela data de cada foto, mesmo com a ordem invertida." aoMudar={aoMudarEtiquetas} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  titulo: { gap: espaco(1) },
});

import type { Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import {
  MAXIMO_TITULO,
  sugestoesDeTitulo,
  tituloForaDoIntervalo,
  type IntervaloDasFotos,
  type MolduraDaImagem,
} from '../../dominio/comparacaoDeFotos';
import { dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

const MOLDURAS: { valor: MolduraDaImagem | null; rotulo: string }[] = [
  { valor: 'MARCA', rotulo: 'Marca' }, { valor: 'ESCURA', rotulo: 'Escura' }, { valor: 'CLARA', rotulo: 'Clara' }, { valor: null, rotulo: 'Nenhuma' },
];

/** Aba "Título e marca": a moldura, o título (com os prontos do intervalo real), as etiquetas e a logo ou o nome da consultoria. */
export function AbaDoTitulo({ moldura, titulo, erro, intervalo, etiquetas, comMarca, temLogo, campoRef, aoMudarMoldura, aoMudarTitulo, aoSairDoTitulo, aoMudarEtiquetas, aoMudarMarca }: {
  moldura: MolduraDaImagem | null;
  titulo: string;
  erro: string | null;
  intervalo: IntervaloDasFotos | null;
  /** `null` = não se aplica (mais de duas fotos ou a mesma data): o interruptor não aparece. */
  etiquetas: boolean | null;
  comMarca: boolean;
  temLogo: boolean;
  campoRef: Ref<TextInput>;
  aoMudarMoldura: (moldura: MolduraDaImagem | null) => void;
  aoMudarTitulo: (titulo: string) => void;
  aoSairDoTitulo: () => void;
  aoMudarEtiquetas: (ligadas: boolean) => void;
  aoMudarMarca: (ligada: boolean) => void;
}) {
  const prontos = sugestoesDeTitulo(intervalo);
  const aviso = tituloForaDoIntervalo(titulo, intervalo);
  // Sem logo e sem moldura não há onde pôr a marca: o interruptor fica desligado, com o porquê.
  const podeMarca = temLogo || moldura !== null;
  return (
    <View style={estilos.aba}>
      <Escolha rotulo="Moldura" distribuida="larguraToda" segmentosIguais opcoes={MOLDURAS} valor={moldura} aoMudar={aoMudarMoldura} />
      {moldura ? (
        <View style={estilos.titulo}>
          <Campo ref={campoRef} rotulo="Título (opcional)" valor={titulo} aoMudar={aoMudarTitulo} onBlur={aoSairDoTitulo} erro={erro} maxLength={MAXIMO_TITULO}
            ajuda={intervalo ? `As fotos vão de ${dataParaTela(intervalo.de)} a ${dataParaTela(intervalo.ate)}: ${intervalo.dias} ${intervalo.dias === 1 ? 'dia' : 'dias'}.` : 'As fotos são da mesma data.'} />
          {aviso && !erro ? <Texto variante="pequeno" role="status">{aviso} Confira o título.</Texto> : null}
          {prontos.length ? <Escolha descricao="Títulos prontos" chips compacta opcoes={prontos.map((p) => ({ valor: p, rotulo: p }))} valor={titulo} aoMudar={aoMudarTitulo} /> : null}
        </View>
      ) : null}
      {etiquetas !== null ? <Interruptor rotulo="“Antes” e “Depois” nas fotos" valor={etiquetas} ajuda="Pela data de cada foto, mesmo com a ordem invertida." aoMudar={aoMudarEtiquetas} /> : null}
      <Interruptor rotulo={temLogo || !podeMarca ? 'Com a logo da consultoria' : 'Com o nome da consultoria'} valor={comMarca && podeMarca}
        aoMudar={(v) => { if (podeMarca) aoMudarMarca(v); }} ajuda={podeMarca ? undefined : 'A consultoria não tem logo. Com moldura, o nome dela aparece embaixo.'} />
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  titulo: { gap: espaco(1) },
});

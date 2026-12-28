import { ArrowLeftRight, Plus, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { FotoDaLinha } from '../../api/tipos';
import { fotosDaData, MAXIMO_DATAS, type PosicaoDasFotos } from '../../dominio/comparacaoDeFotos';
import { fotoParaAdicionar, poseServe, trocarFoto, type EscolhaDaImagem, type RascunhoDaImagem } from '../../dominio/criarImagem';
import { dataParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { IconeBotao } from '../../ui/IconeBotao';

/** A data; com mais de uma foto no dia, também qual delas. */
function rotuloDaFoto(pose: PosicaoDasFotos, foto: FotoDaLinha): string {
  const doDia = fotosDaData(pose.fotos, foto.data);
  const data = dataParaTela(foto.data);
  return doDia.length > 1 ? `${data}, foto ${doDia.indexOf(foto) + 1}` : data;
}

/** Aba "Fotos" da folha "Criar imagem": a pose, a data de cada lado, inverter, mais fotos e uma imagem por pose. */
export function AbaDasFotos({ poses, escolha, porPose, aoMudar }: {
  poses: readonly PosicaoDasFotos[];
  escolha: EscolhaDaImagem;
  porPose: boolean;
  aoMudar: (mudanca: Partial<RascunhoDaImagem>) => void;
}) {
  const { pose, fotos } = escolha;
  const ids = fotos.map((f) => f.fotoId);
  const opcoes = pose.fotos.map((f) => ({ valor: f.fotoId, rotulo: rotuloDaFoto(pose, f) }));
  const mais = porPose ? null : fotoParaAdicionar(pose, fotos);
  const nomeDoLugar = (i: number) => (fotos.length === 2 ? (i === 0 ? 'Foto da esquerda' : 'Foto da direita') : `Foto ${i + 1}`);
  return (
    <View style={estilos.aba}>
      {poses.length > 1 ? (
        <Escolha rotulo="Pose" chips valor={pose.chave} aoMudar={(chave) => aoMudar({ pose: chave, fotoIds: [] })}
          opcoes={poses.map((p) => ({
            valor: p.chave, rotulo: p.rotulo, desabilitada: !poseServe(p), motivo: poseServe(p) ? undefined : `${p.rotulo}: só tem fotos de uma data.`,
          }))} />
      ) : null}
      <View style={estilos.lugares}>
        {fotos.map((foto, i) => (
          <View key={i} style={estilos.lugar}>
            <EscolhaSuspensa rotulo={nomeDoLugar(i)} valor={foto.fotoId} opcoes={opcoes} semBusca={opcoes.length <= 8} rotuloDaBusca="Buscar data"
              textoVazio="Nenhuma foto nesta data." aoMudar={(id) => aoMudar({ pose: pose.chave, fotoIds: trocarFoto(ids, i, id) })} style={estilos.campo} />
            {fotos.length > 2 ? (
              <IconeBotao Icone={X} rotulo={`Tirar a ${nomeDoLugar(i).toLowerCase()}`} aoTocar={() => aoMudar({ pose: pose.chave, fotoIds: ids.filter((_, j) => j !== i) })} />
            ) : null}
          </View>
        ))}
      </View>
      <View style={estilos.acoes}>
        <Botao rotulo={fotos.length === 2 ? 'Inverter' : 'Inverter a ordem'} tipo="secundario" tamanho="pequeno" Icone={ArrowLeftRight}
          aoTocar={() => aoMudar({ pose: pose.chave, fotoIds: [...ids].reverse() })} />
        {mais ? (
          <Botao rotulo="Adicionar foto" rotuloAcessivel={`Adicionar foto, até ${MAXIMO_DATAS}`} tipo="fantasma" tamanho="pequeno" Icone={Plus}
            aoTocar={() => aoMudar({ pose: pose.chave, fotoIds: [...ids, mais.fotoId], porPose: false })} />
        ) : null}
      </View>
      {escolha.porPose.length > 1 ? (
        <Interruptor rotulo={`Uma imagem para cada pose (${escolha.porPose.length})`} valor={porPose}
          ajuda="Com as mesmas duas datas, para um carrossel." aoMudar={(v) => aoMudar({ porPose: v })} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  lugares: { gap: espaco(1) },
  lugar: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  campo: { flex: 1 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});

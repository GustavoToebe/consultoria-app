import { Image } from 'expo-image';
import { Camera, Eye, FileText, FileUp, ImageIcon, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ArquivoGravado } from '../api/exames';
import { FotoRecusada } from '../aluno/atualizacao/fotos/prepararFoto';
import { tamanhoParaTela } from '../dominio/assistenteDaImportacao';
import { LIMITES_DO_EXAME, nomeDoArquivoGravado } from '../dominio/exames';
import { VisualizadorDeImagens } from '../fotos/VisualizadorDeImagens';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { IconeBotao } from '../ui/IconeBotao';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useSoltarArquivos } from '../ui/useSoltarArquivos';
import { candidatoDoFile, escolherArquivos, escolherFotosDoAparelho, type ArquivoEscolhido, type Candidato } from './escolherArquivoDoExame';
import { verPdf } from './verPdf';

const WEB = Platform.OS === 'web';
const LADO_DA_MINIATURA = 48;
const LIMITES = 'PDF ou foto, até 10 MB';

/** O erro de um arquivo na tela: o texto pronto de quem recusou, ou o da API. */
export const mensagemDoArquivo = (e: unknown): string => (e instanceof FotoRecusada ? e.message : textoDoErro(e));

interface ItemDoLaudo {
  chave: string; nome: string; tipo: ArquivoGravado['tipo']; tamanho: number | null; ler: () => Promise<Blob>;
  /** Escolhido agora: a foto já está na memória e ainda não foi enviada. */
  novo: boolean; previa: string | null; aoRemover?: () => void;
}

/**
 * Os arquivos do laudo: miniatura, nome, tamanho, ver e (na edição) remover. A foto abre no visualizador do app; o PDF, em outra
 * aba (web) ou no compartilhar do sistema (celular). O nome do arquivo guardado é "PDF" ou "Foto 1": o original não é guardado.
 */
export function ArquivosDoLaudo({ gravados, novos = [], baixar, aoRemoverGravado, aoRemoverNovo, desabilitado }: {
  gravados: readonly ArquivoGravado[]; novos?: readonly ArquivoEscolhido[]; baixar: (arquivoId: string) => Promise<Blob>;
  /** Sem os dois, a lista é só leitura. */
  aoRemoverGravado?: (id: string) => void; aoRemoverNovo?: (chave: string) => void; desabilitado?: boolean;
}) {
  const { cores } = useTema();
  const [vendo, setVendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const itens: ItemDoLaudo[] = [
    ...gravados.map((a) => ({
      chave: a.id, nome: nomeDoArquivoGravado(gravados, a.id), tipo: a.tipo, tamanho: a.tamanho, ler: () => baixar(a.id), novo: false, previa: null,
      aoRemover: aoRemoverGravado ? () => aoRemoverGravado(a.id) : undefined,
    })),
    ...novos.map((a) => ({ ...a, novo: true, aoRemover: aoRemoverNovo ? () => aoRemoverNovo(a.chave) : undefined })),
  ];
  if (itens.length === 0) return null;
  const fotos = itens.filter((i) => i.tipo === 'JPEG');
  const ver = (i: ItemDoLaudo) => {
    setErro(null);
    if (i.tipo === 'JPEG') setVendo(i.chave);
    else verPdf(i.ler).catch((e: unknown) => setErro(mensagemDoArquivo(e)));
  };
  return (
    <View style={estilos.pilha}>
      <View role="list" aria-label="Arquivos do laudo" style={estilos.pilha}>
        {itens.map((i) => (
          <View key={i.chave} role="listitem" style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            {i.tipo === 'PDF' ? (
              <View aria-hidden style={[estilos.miniatura, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}><FileText size={22} color={cores.textoSuave} strokeWidth={1.75} /></View>
            ) : i.previa ? (
              <Image source={{ uri: i.previa }} cachePolicy="none" contentFit="cover" alt="" style={[estilos.miniatura, { borderColor: cores.divisor }]} />
            ) : <ImagemProtegida chave={i.chave} carregar={i.ler} descricao={i.nome} tamanho={LADO_DA_MINIATURA} dentroDeBotao />}
            <View style={estilos.textos}>
              <Texto variante="corpo" numberOfLines={1}>{i.nome}</Texto>
              <Texto variante="pequeno" numerico>{[tamanhoParaTela(i.tamanho), i.novo ? 'enviado ao salvar' : null].filter(Boolean).join(' · ')}</Texto>
            </View>
            <IconeBotao Icone={Eye} rotulo={`Ver ${i.nome}`} aoTocar={() => ver(i)} />
            {i.aoRemover ? <IconeBotao Icone={Trash2} rotulo={`Remover ${i.nome}`} aoTocar={i.aoRemover} desabilitado={desabilitado} /> : null}
          </View>
        ))}
      </View>
      {erro ? <MensagemErro texto={erro} /> : null}
      {vendo !== null ? (
        <VisualizadorDeImagens titulo="Fotos do laudo" inicial={Math.max(0, fotos.findIndex((f) => f.chave === vendo))} aoFechar={() => setVendo(null)}
          imagens={fotos.map((f) => ({ chave: f.chave, descricao: f.nome, carregar: f.ler }))} />
      ) : null}
    </View>
  );
}

/**
 * Onde se anexa o laudo. Web: uma área só, que é o botão e, no PC, aceita soltar (no celular o próprio navegador oferece câmera,
 * galeria e arquivos). App do celular: os três botões. Vários arquivos de uma vez, até o limite do exame.
 */
export function AnexarLaudo({ vagas, lendo, desabilitado, aoReceber }: {
  vagas: number; lendo: boolean; desabilitado: boolean; aoReceber: (obter: () => Promise<Candidato[]>) => void;
}) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const area = useRef<View>(null);
  const travada = desabilitado || lendo || vagas === 0;
  const soltando = useSoltarArquivos(area, (arquivos) => aoReceber(async () => arquivos.map(candidatoDoFile)), travada);
  if (vagas === 0) return <Texto variante="pequeno">{`O exame já tem ${LIMITES_DO_EXAME.arquivos} arquivos, o máximo. Remova um para anexar outro.`}</Texto>;
  if (lendo) {
    return (
      <View role="status" aria-live="polite" style={[estilos.area, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie2 }]}>
        <ActivityIndicator size="small" color={cores.textoSuave} />
        <Texto variante="suave">Preparando os arquivos…</Texto>
      </View>
    );
  }
  if (!WEB) {
    return (
      <View style={estilos.pilha}>
        <Texto variante="pequeno">{`Anexar laudo · ${LIMITES}`}</Texto>
        <LinhaDeAcoes>
          <Botao rotulo="Câmera" rotuloAcessivel="Câmera: fotografar o laudo" tipo="secundario" Icone={Camera} desabilitado={travada} aoTocar={() => aoReceber(() => escolherFotosDoAparelho('camera', 1))} />
          <Botao rotulo="Galeria" rotuloAcessivel="Galeria: escolher fotos do laudo" tipo="secundario" Icone={ImageIcon} desabilitado={travada} aoTocar={() => aoReceber(() => escolherFotosDoAparelho('galeria', vagas))} />
          <Botao rotulo="Arquivos" rotuloAcessivel="Arquivos: escolher PDF ou foto do laudo" tipo="secundario" Icone={FileUp} desabilitado={travada} aoTocar={() => aoReceber(escolherArquivos)} />
        </LinhaDeAcoes>
      </View>
    );
  }
  return (
    <Pressable ref={area} collapsable={false} testID="area-do-laudo" accessibilityRole="button" disabled={travada} accessibilityState={{ disabled: travada }}
      onPress={() => aoReceber(escolherArquivos)}
      style={(estado) => [estilos.area, {
        borderColor: soltando ? cores.acao : cores.bordaCampo, backgroundColor: soltando ? cores.acaoSuave : sobre(estado) ? cores.sobre : cores.superficie2,
      }]}>
      <FileUp size={22} color={soltando ? cores.acao : cores.textoSuave} strokeWidth={1.75} aria-hidden />
      <View style={estilos.textosDaArea}>
        <Texto variante="corpo" cor={soltando ? cores.acao : undefined}>{soltando ? 'Solte para anexar' : `Anexar laudo · ${LIMITES}`}</Texto>
        {width >= LARGURA_MENU_LATERAL ? <Texto variante="pequeno">Arraste os arquivos para cá ou clique para escolher.</Texto> : null}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(1) },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  miniatura: { width: LADO_DA_MINIATURA, height: LADO_DA_MINIATURA, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  area: {
    minHeight: ALVO_TOQUE + espaco(3), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1.5),
    paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE,
  },
  textosDaArea: { flexShrink: 1, gap: espaco(0.25) },
});

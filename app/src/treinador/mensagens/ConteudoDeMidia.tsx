import { useVideoPlayer, VideoView } from 'expo-video';
import { Download, FileText, Image as IconeDaFoto, type LucideIcon, Play, Smartphone } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { linkDaMidia } from '../../api/rotas';
import type { MensagemDaConversa, MidiaDaMensagem } from '../../api/tipos';
import { nomeDoTipo } from '../../dominio/mensagens';
import { tamanhoDoArquivo } from '../../dominio/midiaDaConversa';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { VideoDoTreino } from '../treinoConcluido/VideoDoTreino';
import { baixarArquivo } from './baixarArquivo';

/** Cabe no balão em 390 px. */
const LARGURA = 240;

/** O balão do que não é texto. Nada do arquivo é buscado antes do toque; o endereço dele vale 5 minutos. */
export function ConteudoDeMidia({ mensagem: m }: { mensagem: MensagemDaConversa }) {
  const midia = m.midia;
  return (
    <>
      {/* Das conversas antigas, a Meta só manda o arquivo dos últimos 14 dias; do resto nem o tipo vem. */}
      {!midia ? <Cabecalho Icone={Smartphone} titulo={m.importada && m.tipo === 'NAO_SUPORTADA' ? 'Arquivo ou mídia' : nomeDoTipo(m.tipo)}
        detalhe={m.importada ? 'Disponível só no celular' : 'Veja no celular'} />
        : midia.pronta ? <Arquivo mensagem={m} midia={midia} />
          : <Cabecalho Icone={FileText} titulo={nomeDoTipo(m.tipo)}
            detalhe={m.origem !== 'APP' ? 'Chegando' : m.situacao === 'ENVIANDO' ? 'Enviando' : tamanhoDoArquivo(midia.bytes)} />}
      {m.texto ? <Texto selectable>{m.texto}</Texto> : null}
    </>
  );
}

function Cabecalho({ Icone, titulo, detalhe }: { Icone: LucideIcon; titulo: string; detalhe: string }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <Icone size={18} color={cores.textoSuave} aria-hidden />
      <View style={estilos.textos}>
        <Texto style={estilos.nome}>{titulo}</Texto>
        <Texto variante="pequeno">{detalhe}</Texto>
      </View>
    </View>
  );
}

function Arquivo({ mensagem: m, midia }: { mensagem: MensagemDaConversa; midia: MidiaDaMensagem }) {
  const buscar = () => linkDaMidia(midia.conversaId, m.id);
  if (m.tipo === 'IMAGEM' || m.tipo === 'FIGURINHA') {
    return <Foto chave={`conversa-foto:${m.id}`} buscar={buscar} />;
  }
  if (m.tipo === 'VIDEO') {
    return <View style={estilos.largo}><VideoDoTreino midia={{ id: m.id, duracaoSegundos: null }} buscarLink={buscar} /></View>;
  }
  if (m.tipo === 'AUDIO') {
    return <NoToque rotulo="Ouvir áudio" Icone={Play} chave={`audio:${m.id}`} buscar={buscar}>{(url) => <Tocador url={url} />}</NoToque>;
  }
  return <Documento midia={midia} buscar={buscar} />;
}

/** Os bytes vêm do endereço curto para um `blob:`: a CSP não aceita imagem direto do bucket. Tentar de novo pede outro endereço. */
function Foto({ chave, buscar }: { chave: string; buscar: () => Promise<{ url: string }> }) {
  const [ver, setVer] = useState(false);
  if (!ver) return <Botao rotulo="Ver foto" tipo="secundario" tamanho="pequeno" cheio={false} Icone={IconeDaFoto} aoTocar={() => setVer(true)} />;
  const carregar = async () => {
    const r = await fetch((await buscar()).url, { credentials: 'omit', cache: 'no-store' });
    if (!r.ok) throw new Error('A foto não chegou.');
    return r.blob();
  };
  return <ImagemProtegida chave={chave} carregar={carregar} descricao="Foto da conversa" tamanho={LARGURA} ajuste="contain" />;
}

/** O botão e, depois do toque, o conteúdo. Cada tentativa pede um endereço novo (o anterior vence). */
function NoToque({ rotulo, Icone, chave, buscar, children }: {
  rotulo: string; Icone: LucideIcon; chave: string; buscar: () => Promise<{ url: string }>; children: (url: string) => ReactNode;
}) {
  const [vez, setVez] = useState(0);
  if (vez === 0) return <Botao rotulo={rotulo} tipo="secundario" tamanho="pequeno" cheio={false} Icone={Icone} aoTocar={() => setVez(1)} />;
  return <Carregado key={vez} chave={`${chave}:${vez}`} buscar={buscar} aoRepetir={() => setVez((v) => v + 1)}>{children}</Carregado>;
}

function Carregado({ chave, buscar, aoRepetir, children }: {
  chave: string; buscar: () => Promise<{ url: string }>; aoRepetir: () => void; children: (url: string) => ReactNode;
}) {
  const link = useCarregar(chave, buscar);
  if (link.erro) return <MensagemErro texto={textoDoErro(link.erro)} erro={link.erro} tentarDeNovo={aoRepetir} />;
  return link.dados ? children(link.dados.url) : <Texto variante="pequeno" accessibilityRole="progressbar">Carregando…</Texto>;
}

/** shortcut: o áudio usa o player de vídeo (controles do sistema numa faixa baixa); trocar se ficar ruim na conferência. */
function Tocador({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => p.play());
  return <VideoView player={player} style={estilos.audio} nativeControls />;
}

function Documento({ midia, buscar }: { midia: MidiaDaMensagem; buscar: () => Promise<{ url: string }> }) {
  const { avisar } = useAviso();
  const [baixando, setBaixando] = useState(false);
  const nome = midia.nome ?? 'documento';
  const baixar = async () => {
    setBaixando(true);
    try {
      await baixarArquivo((await buscar()).url, nome, midia.tipoMime);
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setBaixando(false);
    }
  };
  return (
    <View style={estilos.coluna}>
      <Cabecalho Icone={FileText} titulo={nome} detalhe={tamanhoDoArquivo(midia.bytes)} />
      <Botao rotulo="Baixar" tipo="secundario" tamanho="pequeno" cheio={false} Icone={Download} carregando={baixando} aoTocar={() => void baixar()} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textos: { flexShrink: 1 },
  nome: { fontFamily: fontes.medio },
  coluna: { alignItems: 'flex-start', gap: espaco(0.75), maxWidth: '100%' },
  largo: { width: LARGURA, maxWidth: '100%' },
  audio: { width: LARGURA, maxWidth: '100%', height: 56 },
});

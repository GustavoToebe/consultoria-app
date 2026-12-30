import { Film, Image, Images, Monitor, Plus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { capaDoMaterial, type EstiloDoPost, type Material, type SituacaoDoVideo, type TipoDeMaterial, type VideoDaMarca } from '../../api/posts';
import { alturaDaCapa, capasPorLinha, VAO_DAS_CAPAS } from '../../dominio/arranjoDosPosts';
import { dataParaTela } from '../../dominio/formatos';
import { filtrosComItem, materiaisDoFiltro, resumoDoMaterial, type FiltroDeMateriais } from '../../dominio/materiais';
import { versaoEmDestaque } from '../../dominio/videosDaMarca';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { useCarregar } from '../../ui/useCarregar';
import { FolhaDaLogo } from './FolhaDaLogo';
import { FolhaDoMaterial } from './FolhaDoMaterial';
import { FolhaDoPapelDeParede } from './FolhaDoPapelDeParede';
import { FolhaDoVideo } from './FolhaDoVideo';
import type { useVideosDaMarca } from './useVideosDaMarca';

/** Cada capa é um download: a grade cresce aos poucos. */
const POR_VEZ = 24;
const ICONE: Record<TipoDeMaterial, LucideIcon> = { VIDEO: Film, ARTE: Image, PAPEL_DE_PAREDE: Monitor, LOGO: Images };
const SELO: Record<SituacaoDoVideo, { texto: string; tipo: TipoSelo } | null> = {
  NOVO: null, PREPARANDO: { texto: 'Preparando', tipo: 'informacao' }, PRONTO: { texto: 'Pronto', tipo: 'sucesso' }, FALHOU: { texto: 'Não deu certo', tipo: 'perigo' },
};

/** Uma capa, um download enquanto a aba está aberta: filtrar e abrir o material não baixam de novo (a API responde sem cache). */
function capasBaixadas() {
  const pedidos = new Map<string, Promise<Blob>>();
  return (id: string) => {
    let pedido = pedidos.get(id);
    if (!pedido) {
      pedido = capaDoMaterial(id);
      pedido.catch(() => pedidos.delete(id));
      pedidos.set(id, pedido);
    }
    return pedido;
  };
}

/**
 * O que sai com a marca (logo, papel de parede e, só quando há base publicada, vídeo e papel animado) e os materiais que a equipe
 * publica na Central, iguais para todas as consultorias. `estilo`: o dos posts. `largura`: a da área, já medida pela tela.
 */
export function AbaMateriais({ lista, videos, estilo, largura }: {
  lista: ReturnType<typeof useCarregar<Material[]>>; videos: ReturnType<typeof useVideosDaMarca>; estilo?: EstiloDoPost; largura: number;
}) {
  const [baixar] = useState(capasBaixadas);
  const [escolhido, setEscolhido] = useState<FiltroDeMateriais>('TUDO');
  const [aVista, setAVista] = useState(POR_VEZ);
  const [aberto, setAberto] = useState<Material | null>(null);
  const [criando, setCriando] = useState<'LOGO' | 'PAPEL_DE_PAREDE' | null>(null);
  const [videoAberto, setVideoAberto] = useState<VideoDaMarca | null>(null);
  // Os vídeos entram acima dos materiais: esperar a primeira leitura deles evita empurrar a grade.
  const materiais = videos.lendo ? undefined : lista.dados;
  const filtros = materiais?.length ? filtrosComItem([...materiais, ...videos.lista], ['PAPEL_DE_PAREDE', 'LOGO']) : [];
  // O filtro pode ficar sem item ao recarregar: volta para Tudo.
  const filtro = filtros.some((f) => f.valor === escolhido) ? escolhido : 'TUDO';
  const noFiltro = materiaisDoFiltro(materiais ?? [], filtro);
  const videosNoFiltro = materiaisDoFiltro(videos.lista, filtro);
  const comLogo = filtro === 'TUDO' || filtro === 'LOGO';
  const comPapel = filtro === 'TUDO' || filtro === 'PAPEL_DE_PAREDE';
  const destaque = (v: VideoDaMarca) => versaoEmDestaque(v, videos.pedidos[v.id] ?? (estilo && estilo !== 'TEXTO' ? estilo : 'MINIMALISTA'));
  const videoAtual = videos.lista.find((v) => v.id === videoAberto?.id);
  const { capa } = capasPorLinha(largura);

  return (
    <>
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={() => { lista.recarregar(); videos.recarregar(); }} /> : null}
      {!materiais && (lista.carregando || videos.lendo) ? <Esqueleto texto="Carregando os materiais" /> : null}
      {largura > 0 && materiais?.length ? (
        <Escolha<FiltroDeMateriais> chips descricao="Filtrar materiais" valor={filtro} opcoes={filtros} aoMudar={(f) => { setEscolhido(f); setAVista(POR_VEZ); }} />
      ) : null}
      {largura > 0 && (comLogo || comPapel || videosNoFiltro.length) ? (
        <View style={estilos.secao}>
          <View style={estilos.topo}>
            <Texto variante="subtitulo" nivel={2}>Com a sua marca</Texto>
            <Texto variante="suave">Saem com o seu nome e a sua cor, sem gastar créditos.</Texto>
          </View>
          <View role="list" aria-label="Com a sua marca" style={estilos.capas}>
            {comLogo ? <CartaoDaMarca rotulo="Criar a minha logo" Icone={Plus} capa={capa} aoTocar={() => setCriando('LOGO')} /> : null}
            {comPapel ? <CartaoDaMarca rotulo="Fazer o papel de parede" Icone={Monitor} capa={capa} aoTocar={() => setCriando('PAPEL_DE_PAREDE')} /> : null}
            {videosNoFiltro.map((v) => (
              <CartaoDoMaterial key={v.id} material={v} resumo={v.tipo === 'VIDEO' ? 'Vídeo' : 'Papel de parede animado'} selo={SELO[destaque(v).situacao]}
                capa={capa} baixar={baixar} aoTocar={() => setVideoAberto(v)} />
            ))}
          </View>
        </View>
      ) : null}
      {materiais?.length === 0 ? (
        <Vazio Icone={Images} titulo="Nenhum material por enquanto" texto="Vídeos, artes, papéis de parede e logos do Overtraining aparecem aqui assim que a equipe publicar." />
      ) : null}
      {largura > 0 && noFiltro.length ? (
        <>
          <View style={estilos.secao}>
            <View style={estilos.topo}>
              <Texto variante="subtitulo" nivel={2}>Do Overtraining</Texto>
              <Texto variante="suave">Para usar no seu PC, no celular ou para divulgar o app.</Texto>
            </View>
            <View role="list" aria-label="Materiais do Overtraining" style={estilos.capas}>
              {noFiltro.slice(0, aVista).map((m) => <CartaoDoMaterial key={m.id} material={m} resumo={resumoDoMaterial(m)} capa={capa} baixar={baixar} aoTocar={() => setAberto(m)} />)}
            </View>
          </View>
          {noFiltro.length > aVista ? <Botao rotulo="Mostrar mais materiais" tipo="secundario" aoTocar={() => setAVista(aVista + POR_VEZ)} /> : null}
        </>
      ) : null}
      {criando === 'LOGO' ? <FolhaDaLogo aoFechar={() => setCriando(null)} /> : null}
      {criando === 'PAPEL_DE_PAREDE' ? <FolhaDoPapelDeParede aoFechar={() => setCriando(null)} /> : null}
      {aberto ? (
        <FolhaDoMaterial material={aberto} aoFechar={() => setAberto(null)} aoSumir={lista.recarregar}
          capa={<CapaDoMaterial material={aberto} largura={LARGURA_NA_FOLHA} baixar={baixar} />} />
      ) : null}
      {videoAberto ? (
        <FolhaDoVideo key={videoAberto.id} video={videoAtual ?? videoAberto} noAr={!!videoAtual} estiloInicial={destaque(videoAberto).modelo} semContato={videos.semContato}
          pedir={videos.pedir} recarregar={videos.recarregar} aoFechar={() => setVideoAberto(null)}
          capa={<CapaDoMaterial material={videoAberto} largura={LARGURA_NA_FOLHA} baixar={baixar} />} />
      ) : null}
    </>
  );
}

const LARGURA_NA_FOLHA = 240;

/** O mesmo cartão tracejado do "Novo post". */
function CartaoDaMarca({ rotulo, Icone, capa, aoTocar }: { rotulo: string; Icone: LucideIcon; capa: number; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={{ width: capa }}>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={rotulo} onPress={aoTocar}
        style={(estado) => [estilos.semCapa, estilos.novaLogo, { width: capa, height: alturaDaCapa(capa), borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie }]}>
        <Icone size={32} color={cores.acao} strokeWidth={2} aria-hidden />
        <Texto variante="bloco" style={estilos.centro}>{rotulo}</Texto>
      </Pressable>
    </View>
  );
}

type ComCapa = Pick<Material, 'id' | 'titulo' | 'tipo' | 'temCapa'>;

function CartaoDoMaterial({ material, resumo, selo, capa, baixar, aoTocar }: {
  material: ComCapa & Pick<Material, 'ate'>; resumo: string; selo?: { texto: string; tipo: TipoSelo } | null; capa: number; baixar: (id: string) => Promise<Blob>; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const ate = material.ate ? `Até ${dataParaTela(material.ate)}` : null;
  return (
    <View role="listitem" style={{ width: capa }}>
      <Pressable accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={[material.titulo, resumo, ate, selo?.texto].filter(Boolean).join('. ')} onPress={aoTocar}>
        {(estado) => (
          <>
            <View aria-hidden importantForAccessibility="no-hide-descendants">
              <CapaDoMaterial material={material} largura={capa} baixar={baixar} />
              {sobre(estado) ? <View style={[StyleSheet.absoluteFill, estilos.realce, { borderColor: cores.bordaCampo }]} /> : null}
            </View>
            <View style={estilos.textos}>
              <Texto variante="bloco" numberOfLines={2}>{material.titulo}</Texto>
              <Texto variante="pequeno">{resumo}</Texto>
              {ate ? <Texto variante="pequeno">{ate}</Texto> : null}
              {selo ? <Selo {...selo} /> : null}
            </View>
          </>
        )}
      </Pressable>
    </View>
  );
}

/** Inteira no lugar de um Feed, como as capas dos posts; sem imagem nenhuma, o ícone do tipo. */
function CapaDoMaterial({ material, largura, baixar }: { material: ComCapa; largura: number; baixar: (id: string) => Promise<Blob> }) {
  const { cores } = useTema();
  const altura = alturaDaCapa(largura);
  if (material.temCapa) {
    return <ImagemProtegida chave={material.id} carregar={() => baixar(material.id)} descricao={`Capa de ${material.titulo}`} tamanho={largura} altura={altura} ajuste="contain" dentroDeBotao />;
  }
  const Icone = ICONE[material.tipo];
  return (
    <View style={[estilos.semCapa, { width: largura, height: altura, backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Icone size={40} color={cores.textoSuave} strokeWidth={1.5} aria-hidden />
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(2) },
  topo: { gap: espaco(0.5) },
  capas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO_DAS_CAPAS, rowGap: espaco(3) },
  realce: { borderWidth: 1, borderRadius: RAIO },
  textos: { paddingTop: espaco(1), gap: espaco(0.25) },
  semCapa: { borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  novaLogo: { borderStyle: 'dashed', gap: espaco(1), padding: espaco(1) },
  centro: { textAlign: 'center' },
});

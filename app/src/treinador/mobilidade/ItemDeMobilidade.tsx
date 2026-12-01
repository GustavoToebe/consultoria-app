import { Image } from 'expo-image';
import { ArrowLeftRight, ChevronDown, ChevronUp, CircleAlert, Ellipsis, ExternalLink, type LucideIcon, PlayCircle, Plus, Trash2, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { idDoYoutube } from '../../dominio/comunidade';
import {
  LARGURA_DA_PREVIA_DO_ITEM, LARGURA_DO_FORMULARIO_DO_ITEM, LARGURA_MAXIMA_DA_PREVIA_DO_ITEM, LARGURA_UTIL_DOS_ITENS, type LugarDaPreviaDoItem, lugarDaPreviaDoItem,
  VAO_DA_PREVIA_DO_ITEM,
} from '../../dominio/colunasDaMobilidade';
import { preferenciaDoClique } from '../../dominio/lugarDaPrevia';
import { escalar } from '../../dominio/preferencias';
import { inteiroComMilhar } from '../../dominio/formatos';
import {
  AVISO_DO_LINK_INVALIDO, estadoDoVideo, type ItemMobilidade, OBSERVACAO_DO_ITEM_MAXIMO, observacaoDoItemValida, type SecaoMobilidade, TEXTO_DO_VIDEO_ADICIONADO,
} from '../../dominio/mobilidade';
import { nomeDoItem, pendenciasDoItem } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { AlcaDeArraste, ItemArrastavel, LARGURA_DA_ALCA, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Divisor } from '../../ui/Divisor';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { acoesDeMover } from '../acoesDeMover';
import { ContadorDeCaracteres } from '../dieta/ContadorDeCaracteres';
import { miniaturaDoYoutube } from '../biblioteca/VideoDoExercicioEditor';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { BotaoDaPreviaDaSerie } from '../treino/BotaoDaPreviaDaSerie';
import { deveEmpilhar, LARGURA_DO_NOME_DA_LINHA, LinhaDoFormulario } from '../treino/LinhaDoFormulario';
import { PreviaDoItem } from './PreviaDaMobilidade';

/** Abaixo desta largura da lista as colunas viram linha corrida (a mesma régua da tabela das séries do treino, 540). */
const LARGURA_DA_TABELA = 540;
const LARGURA_DO_NUMERO = 28;
const LARGURA_DO_VIDEO = 56;
const CHEVRON = 20;
const RAIO_DA_LINHA = 12;
/** Altura de uma linha fechada (nome e prescrição numa linha, com os vãos): a do "Novo item". */
const ALTURA_DA_LINHA = ALVO_TOQUE + 2 * espaco(0.5);
/** Recuo horizontal do corpo do item aberto (o do estilo `corpo`). */
const RECUO_DO_CORPO = espaco(1.5);
const SOBRA_DO_ALVO = (ALVO_TOQUE - 32) / 2;

interface Props {
  secao: SecaoMobilidade;
  /** O item aberto (um por vez na tela); nulo = todos recolhidos. */
  abertoUid: string | null;
  aoAbrir: (uid: string | null) => void;
  /** Item recém-adicionado: o campo Nome dele nasce com o foco. */
  focarUid: string | null;
  aoMudar: (indice: number, parcial: Partial<ItemMobilidade>) => void;
  aoMover: (de: number, para: number) => void;
  aoRemover: (indice: number) => void;
  /** "Novo item" (linha tracejada no fim); `motivo` com a seção cheia. */
  aoNovo: () => void;
  motivoSemNovo?: string;
}

/**
 * Itens da seção no padrão das séries do treino (receita do treino, 30/11): linhas recolhidas com as colunas principais
 * (número, Nome, Prescrição e o ▶ quando há vídeo), o cabeçalho das colunas uma vez (fora do leitor de tela) e, no fim, o
 * "Novo item" tracejado na largura toda. Tocar numa linha abre só ela (sanfona da APG, `aria-expanded`): o formulário em
 * linhas (rótulo à esquerda, campo à direita) e a "Prévia para o aluno" ao lado, embaixo ou minimizada, pela mesma
 * preferência e régua da série (`previaNoEditor`, `dominio/lugarDaPrevia`); no rodapé, "Excluir item" e "Fechar edição".
 * A alça arrasta e o ⋯ move e exclui (a alternativa sem arrastar). Estreita (390), a linha vira texto corrido.
 */
export function ItensDaSecao({ secao, abertoUid, aoAbrir, focarUid, aoMudar, aoMover, aoRemover, aoNovo, motivoSemNovo }: Props) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  const itens = secao.itens;
  const [largura, setLargura] = useState<number | null>(null);
  const empilhado = largura !== null && largura < LARGURA_DA_TABELA;
  const lugar = lugarDaPreviaDoItem(preferencias?.previaNoEditor ?? 'AUTOMATICA', largura);
  const arraste = useArrasteDaLista({ total: itens.length, folga: 3, aoSoltar: aoMover });
  const linhas = useRef<(View | null)[]>([]);
  // "Fechar edição" some com o detalhe e o foco cairia no corpo da página: ele volta à linha (WCAG 2.4.3), como nas séries.
  const aberto = useRef(abertoUid);
  useEffect(() => {
    const antes = aberto.current;
    aberto.current = abertoUid;
    if (Platform.OS !== 'web' || abertoUid !== null || antes === null) return;
    const foco = typeof document === 'undefined' ? null : document.activeElement;
    if (foco && foco !== document.body) return;
    linhas.current[itens.findIndex((i) => i.uid === antes)]?.focus();
  }, [abertoUid, itens]);
  return (
    <View style={estilos.lista} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {!empilhado && itens.length ? <CabecalhoDasColunas comAlca={itens.length > 1} /> : null}
      <View style={estilos.linhas} role="group" aria-label={`Itens de ${secao.titulo.trim() || 'seção'}`}>
        {itens.map((it, ii) => (
          <ItemArrastavel key={it.uid} arraste={arraste} indice={ii}>
            <LinhaDoItem item={it} posicao={ii} total={itens.length} secao={secao} aberto={it.uid === abertoUid} empilhado={empilhado}
              focar={it.uid === focarUid} lugar={lugar} larguraDaLista={largura} refDaLinha={(n) => { linhas.current[ii] = n; }}
              alca={itens.length > 1 ? <AlcaDeArraste arraste={arraste} indice={ii} /> : null}
              aoAlternar={() => aoAbrir(it.uid === abertoUid ? null : it.uid)} aoFechar={() => aoAbrir(null)}
              aoAlternarPrevia={(abrir) => escolherPreferencia({ previaNoEditor: preferenciaDoClique(abrir) })}
              aoMudar={(parcial) => aoMudar(ii, parcial)} aoMover={(d) => aoMover(ii, ii + d)} aoRemover={() => aoRemover(ii)} />
          </ItemArrastavel>
        ))}
        {motivoSemNovo ? (
          <LinhaDeAcoes><Botao rotulo="Novo item" tipo="secundario" Icone={Plus} desabilitado motivo={motivoSemNovo} aoTocar={aoNovo} /></LinhaDeAcoes>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Novo item em ${secao.titulo.trim() || 'seção'}`} onPress={aoNovo} testID="novo-item"
            style={(st) => [estilos.nova, { borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.superficie2 : 'transparent' }]}>
            <Plus size={18} color={cores.textoSuave} strokeWidth={2} />
            <Texto style={[estilos.forte, { color: cores.textoSuave }]}>Novo item</Texto>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** "#", "Nome", "Prescrição" e "Vídeo" em cima das colunas, com os mesmos recuos da linha. */
function CabecalhoDasColunas({ comAlca }: { comAlca: boolean }) {
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.colunas, estilos.cabecalho, comAlca ? estilos.cabecalhoComAlca : null]}>
      <View style={estilos.colunaDoNumero}><Texto variante="rotulo">#</Texto></View>
      <Texto variante="rotulo" style={estilos.colunaDoNome}>Nome</Texto>
      <Texto variante="rotulo" style={estilos.colunaDaPrescricao}>Prescrição</Texto>
      <Texto variante="rotulo" style={estilos.colunaDoVideo}>Vídeo</Texto>
      <View style={estilos.chevron} />
    </View>
  );
}

/**
 * Um item: a linha recolhida (botão que abre e fecha) e, aberto, o formulário e a prévia logo abaixo, no mesmo bloco com a
 * borda de ação (o destaque de edição, como a série aberta). Nome vazio e link inválido são erro (vermelho, travam o
 * salvar; D8 de 19/11); prescrição vazia é pendência (âmbar, o aluno vê "—").
 */
function LinhaDoItem({ item: it, posicao, total, secao, aberto, empilhado, focar, lugar, larguraDaLista, refDaLinha, alca, aoAlternar, aoFechar, aoAlternarPrevia, aoMudar, aoMover, aoRemover }: {
  item: ItemMobilidade;
  posicao: number;
  total: number;
  secao: SecaoMobilidade;
  aberto: boolean;
  empilhado: boolean;
  focar: boolean;
  lugar: LugarDaPreviaDoItem;
  larguraDaLista: number | null;
  refDaLinha: (n: View | null) => void;
  alca: ReactNode;
  aoAlternar: () => void;
  aoFechar: () => void;
  aoAlternarPrevia: (abrir: boolean) => void;
  aoMudar: (parcial: Partial<ItemMobilidade>) => void;
  aoMover: (delta: -1 | 1) => void;
  aoRemover: () => void;
}) {
  const { cores } = useTema();
  const [menu, setMenu] = useState(false);
  const n = posicao + 1;
  const nome = nomeDoItem(it, posicao);
  const pendencias = pendenciasDoItem(it);
  const erro = pendencias.includes('semNome') || pendencias.includes('linkInvalido') || !observacaoDoItemValida(it.observacao);
  const video = estadoDoVideo(it.videoUrl);
  const idDoDetalhe = `item-${it.uid}-detalhe`;
  const acoes = [
    ...acoesDeMover({ nome, posicao, total, aoMover }),
    { rotulo: 'Excluir item', detalhe: `Remover ${nome}. Dá para desfazer logo depois.`, Icone: Trash2, perigo: true, aoTocar: aoRemover },
  ];
  const borda = aberto ? cores.acao : erro ? cores.perigo : 'transparent';
  const Seta = aberto ? ChevronUp : ChevronDown;
  const textoDaPrescricao = it.prescricao.trim()
    ? <Texto numerico cor="suave" numberOfLines={empilhado ? 2 : 1}>{it.prescricao.trim()}</Texto>
    : <Texto variante="pequeno" style={[estilos.semi, { color: cores.atencao }]}>Sem prescrição</Texto>;
  const textoDoNome = <Texto style={[estilos.forte, !it.nome.trim() ? { color: cores.perigo } : null]} numberOfLines={empilhado ? 2 : 1}>{it.nome.trim() || 'Sem nome'}</Texto>;
  const iconeDoVideo = video === 'valido' ? <PlayCircle size={18} color={cores.textoSuave} strokeWidth={2} />
    : video === 'invalido' ? <CircleAlert size={18} color={cores.perigo} strokeWidth={2.25} /> : null;
  const rotulo = [`Item ${n} de ${total}: ${nome}`, it.prescricao.trim() || 'sem prescrição', video === 'valido' ? 'com vídeo' : video === 'invalido' ? 'link de vídeo inválido' : null, it.observacao.trim() ? 'com observação' : null, erro ? 'corrigir' : null]
    .filter(Boolean).join(', ');
  return (
    <View nativeID={`item-${it.uid}`} testID={aberto ? 'item-aberto' : undefined} style={[estilos.bloco, { borderColor: borda, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.linhaComAlca}>
        {alca}
        <Pressable ref={refDaLinha} accessibilityRole="button" accessibilityLabel={rotulo} aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
          {...(Platform.OS === 'web' && aberto ? ({ 'aria-controls': idDoDetalhe } as object) : {})}
          onPress={aoAlternar} style={(st) => [estilos.caixa, { backgroundColor: !aberto && sobre(st) ? cores.sobre : 'transparent' }]}>
          {empilhado ? (
            <View style={estilos.colunas}>
              <View style={estilos.colunaDoNumero}><NumeroInvertido numero={n} invertido={false} /></View>
              <View style={estilos.empilhado}>{textoDoNome}{textoDaPrescricao}</View>
              {iconeDoVideo ? <View aria-hidden>{iconeDoVideo}</View> : null}
              <View style={estilos.chevron} aria-hidden><Seta size={18} color={aberto ? cores.acao : cores.textoSuave} strokeWidth={2} /></View>
            </View>
          ) : (
            <View style={estilos.colunas}>
              <View style={estilos.colunaDoNumero}><NumeroInvertido numero={n} invertido={false} /></View>
              <View style={estilos.colunaDoNome}>{textoDoNome}</View>
              <View style={estilos.colunaDaPrescricao}>{textoDaPrescricao}</View>
              <View style={estilos.colunaDoVideo} aria-hidden>{iconeDoVideo}</View>
              <View style={estilos.chevron} aria-hidden><Seta size={18} color={aberto ? cores.acao : cores.textoSuave} strokeWidth={2} /></View>
            </View>
          )}
        </Pressable>
        <View style={estilos.menu}><IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${nome}`} aoTocar={() => setMenu(true)} /></View>
      </View>
      {aberto ? (
        <View nativeID={idDoDetalhe} role="region" aria-label={`Editando item ${n}: ${nome}`}>
          <Detalhe item={it} numero={n} secao={secao} focar={focar} lugar={lugar} larguraDaLista={larguraDaLista} aoMudar={aoMudar} aoAlternarPrevia={aoAlternarPrevia} aoRemover={aoRemover} aoFechar={aoFechar} />
        </View>
      ) : null}
      {menu ? <FolhaDeAcoes titulo={it.nome.trim() || 'Item sem nome'} aoFechar={() => setMenu(false)} acoes={acoes} /> : null}
    </View>
  );
}

/**
 * O corpo do item aberto: Nome, Prescrição, Vídeo e Observação em linhas (até 760 px), a prévia e o rodapé (o mesmo arranjo da
 * série aberta). A prévia vai ao lado do formulário quando cabe; embaixo, começa na coluna dos campos (não encostada à
 * direita); o "Prévia" da minimizada e o rodapé terminam onde termina o conteúdo, não na ponta da lista.
 */
function Detalhe({ item: it, numero: n, secao, focar, lugar, larguraDaLista, aoMudar, aoAlternarPrevia, aoRemover, aoFechar }: {
  item: ItemMobilidade; numero: number; secao: SecaoMobilidade; focar: boolean; lugar: LugarDaPreviaDoItem; larguraDaLista: number | null;
  aoMudar: (parcial: Partial<ItemMobilidade>) => void; aoAlternarPrevia: (abrir: boolean) => void; aoRemover: () => void; aoFechar: () => void;
}) {
  const { fatorTexto } = useTema();
  const janela = useWindowDimensions().width;
  const idDaPrevia = `previa-do-item-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  // O botão clicado some (a prévia abre ou fecha): o foco vai para o outro assim que ele aparece.
  const [focarEm, setFocarEm] = useState<'minimizar' | 'mostrar' | null>(null);
  const botaoDaPrevia = (aberta: boolean) => (
    <BotaoDaPreviaDaSerie aberta={aberta} controla={idDaPrevia} focar={focarEm === (aberta ? 'minimizar' : 'mostrar')} aoFocar={() => setFocarEm(null)}
      aoTocar={() => { setFocarEm(aberta ? 'mostrar' : 'minimizar'); aoAlternarPrevia(!aberta); }} />
  );
  const lado = lugar === 'lado';
  const minimizada = lugar === 'minimizada';
  // Embaixo, a prévia começa onde começam os campos: depois do rótulo (124 × tamanho do texto) e do vão da linha, ou rente à
  // esquerda quando a linha do formulário empilha (rótulo em cima). A mesma régua da `LinhaDoFormulario`.
  const linhaEmpilha = deveEmpilhar(Math.min(larguraDaLista ?? 0, LARGURA_DO_FORMULARIO_DO_ITEM + 2 * RECUO_DO_CORPO) - 2 * RECUO_DO_CORPO, janela);
  const recuoDosCampos = linhaEmpilha ? 0 : escalar(LARGURA_DO_NOME_DA_LINHA, fatorTexto) + espaco(2);
  const ateOFormulario = lado ? null : estilos.ateOFormulario;
  return (
    <View style={estilos.corpo}>
      {minimizada ? <View style={[estilos.linhaDoMostrar, ateOFormulario]}>{botaoDaPrevia(false)}</View> : null}
      <View style={lado ? estilos.lado : estilos.empilhadoNoCorpo}>
        <View style={lado ? estilos.formulario : estilos.formularioSozinho}>
          <LinhaDoFormulario nome="Nome">
            <View style={estilos.campo}>
              <Campo rotulo="Nome" rotuloOculto rotuloAcessivel={`Nome do item ${n}`} valor={it.nome} maxLength={120} placeholder="Ex.: Gato-vaca"
                autoFocus={focar} erro={it.nome.trim() ? null : 'Informe o nome.'} aoMudar={(nome) => aoMudar({ nome })} />
            </View>
          </LinhaDoFormulario>
          <LinhaDoFormulario nome="Prescrição" dica={it.prescricao.trim() ? undefined : 'Sem prescrição, o aluno vê “—”.'}>
            <View style={estilos.campo}>
              <Campo rotulo="Prescrição" rotuloOculto rotuloAcessivel={`Prescrição do item ${n}`} valor={it.prescricao} maxLength={120}
                placeholder="Ex.: 2 x 20s cada lado" aoMudar={(prescricao) => aoMudar({ prescricao })} />
            </View>
          </LinhaDoFormulario>
          <LinhaDoFormulario nome="Vídeo">
            <View style={estilos.campo}>
              <VideoDoItem uid={it.uid} numero={n} url={it.videoUrl} aoMudar={(videoUrl) => aoMudar({ videoUrl })} />
            </View>
          </LinhaDoFormulario>
          <LinhaDoFormulario nome="Observação" ultima>
            <View style={estilos.campo}>
              <ObservacaoDoItem uid={it.uid} numero={n} valor={it.observacao} aoMudar={(observacao) => aoMudar({ observacao })} />
            </View>
          </LinhaDoFormulario>
        </View>
        {/* A caixa fica montada também minimizada (vazia e oculta): o `aria-controls` dos dois botões sempre acha a prévia. */}
        <View nativeID={idDaPrevia} style={minimizada ? estilos.oculta : lado ? estilos.previaAoLado : [estilos.previaEmbaixo, { marginLeft: recuoDosCampos }]}>
          {minimizada ? null : <PreviaDoItem secao={secao} item={it} acao={<View style={estilos.minimizar}>{botaoDaPrevia(true)}</View>} />}
        </View>
      </View>
      <View style={[estilos.rodape, ateOFormulario]}>
        <Divisor />
        <LinhaDeAcoes alinhar="fim">
          <Botao tipo="perigo" rotulo="Excluir item" rotuloAcessivel={`Excluir item: ${it.nome.trim() || `item ${n}`}`} Icone={Trash2} aoTocar={aoRemover} />
          <Botao tipo="secundario" rotulo="Fechar edição" rotuloAcessivel={`Fechar edição do item ${n}`} Icone={X} aoTocar={aoFechar} />
        </LinhaDeAcoes>
      </View>
    </View>
  );
}

/**
 * Vídeo do item: vazio, o campo com "Cole o link do YouTube"; com link válido e fora do foco, a miniatura do YouTube e a
 * linha compacta ("Vídeo adicionado", Abrir em nova aba e Trocar); link inválido, o campo em erro (borda vermelha,
 * `aria-invalid`) e o selo de perigo embaixo, ligado ao campo (`aria-describedby`). Enquanto o campo tem o foco ele não vira
 * a linha compacta (o link ainda está sendo digitado). A miniatura vem do `i.ytimg.com` (só a imagem, sem player nem cookie
 * nosso), como no editor do exercício da biblioteca.
 */
function VideoDoItem({ uid, numero, url, aoMudar }: { uid: string; numero: number; url: string; aoMudar: (url: string) => void }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const estado = estadoDoVideo(url);
  const [editando, setEditando] = useState(false);
  // "Trocar" monta o campo com o foco; sem isso o foco cairia no fim da página quando a linha compacta some.
  const [focar, setFocar] = useState(false);
  const [semMiniatura, setSemMiniatura] = useState(false);
  const idDoAviso = `aviso-do-video-${uid}`;
  if (estado === 'valido' && !editando) {
    const id = idDoYoutube(url);
    return (
      <View style={estilos.videoValido}>
        {/* A miniatura do YouTube com o ▶ por cima (lê como vídeo, não como um bloco de cor); sem ela (id que o app não lê ou
            imagem que não carregou), a mesma caixa neutra só com o ▶. */}
        <View testID="miniatura-do-video" style={[estilos.miniatura, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
          {id && !semMiniatura ? (
            <Image source={{ uri: miniaturaDoYoutube(id) }} accessibilityLabel={`Miniatura do vídeo do item ${numero}`} contentFit="cover"
              onError={() => setSemMiniatura(true)} style={StyleSheet.absoluteFill} />
          ) : null}
          <View aria-hidden style={[estilos.playDaMiniatura, { backgroundColor: cores.superficie }]}>
            <PlayCircle size={20} color={cores.texto} strokeWidth={2} />
          </View>
        </View>
        <View style={estilos.videoAdicionado}>
          <View style={estilos.rotuloDoVideo}>
            <PlayCircle size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
            <Texto style={estilos.textoDoVideo}>{TEXTO_DO_VIDEO_ADICIONADO}</Texto>
          </View>
          <View style={estilos.botoesDoVideo}>
            <BotaoCompacto texto="Abrir" rotulo={`Abrir vídeo do item ${numero} (nova aba)`} Icone={ExternalLink}
              aoTocar={() => { void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); }); }} />
            <BotaoCompacto texto="Trocar" rotulo={`Trocar vídeo do item ${numero}`} Icone={ArrowLeftRight} aoTocar={() => { setEditando(true); setFocar(true); }} />
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={estilos.video}>
      <Campo rotulo="Vídeo (link do YouTube, opcional)" rotuloOculto rotuloAcessivel={`Vídeo do item ${numero} (link do YouTube, opcional)`}
        valor={url} maxLength={500} placeholder="Cole o link do YouTube" autoCapitalize="none" autoCorrect={false} keyboardType="url"
        autoFocus={focar} erro={estado === 'invalido' ? AVISO_DO_LINK_INVALIDO : null} erroSemTexto
        ajudaForaDoCampo={estado === 'invalido' ? { id: idDoAviso, texto: AVISO_DO_LINK_INVALIDO } : undefined}
        onFocus={() => setEditando(true)} onBlur={() => { setEditando(false); setFocar(false); }} aoMudar={aoMudar} />
      {estado === 'invalido' ? (
        <View nativeID={idDoAviso} style={estilos.aviso}><Selo texto={AVISO_DO_LINK_INVALIDO} tipo="perigo" Icone={CircleAlert} /></View>
      ) : null}
    </View>
  );
}

/**
 * Observação do item (opcional, até 300): campo curto de 2 a 4 linhas que cresce com o texto, com o contador embaixo à
 * direita, que o campo aponta como descrição (o padrão da observação da refeição). O aluno a lê abaixo da prescrição.
 */
function ObservacaoDoItem({ uid, numero, valor, aoMudar }: { uid: string; numero: number; valor: string; aoMudar: (texto: string) => void }) {
  const idDoContador = `contador-da-observacao-${uid}`;
  // Conta como o `maxLength` do campo (o texto cru); a regra da API, depois de aparar, nunca fica acima disso.
  const usados = valor.length;
  return (
    <View style={estilos.observacao}>
      <CampoQueCresce rotulo="Observação (opcional)" rotuloOculto rotuloAcessivel={`Observação do item ${numero} (opcional)`} valor={valor}
        linhas={2} maximoDeLinhas={4} maxLength={OBSERVACAO_DO_ITEM_MAXIMO} placeholder="Ex.: sem dor, respirando fundo"
        ajudaForaDoCampo={{ id: idDoContador, texto: `${inteiroComMilhar(usados)} de ${inteiroComMilhar(OBSERVACAO_DO_ITEM_MAXIMO)} caracteres` }}
        erro={observacaoDoItemValida(valor) ? null : `Passou do limite: use até ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres.`} aoMudar={aoMudar} />
      <ContadorDeCaracteres nativeID={idDoContador} usados={usados} maximo={OBSERVACAO_DO_ITEM_MAXIMO} />
    </View>
  );
}

/**
 * Botão compacto e neutro (contorno, sem cor de ação) da linha do vídeo: não compete com as ações do item. Desenho de 32 px
 * e alvo de 44, como o "Trocar alimento" da dieta (o `Botao` não tem tamanho compacto).
 */
function BotaoCompacto({ texto, rotulo, Icone, aoTocar }: { texto: string; rotulo: string; Icone: LucideIcon; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar} style={estilos.alvoCompacto}>
      {(estado) => (
        <View style={[estilos.desenhoCompacto, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
          <Icone size={14} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilos.textoCompacto, { color: cores.texto }]}>{texto}</Texto>
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // A lista (cabeçalho das colunas, linhas e "Novo item") tem a largura do cartão da seção: a sobra vai para as colunas (01/12).
  lista: { gap: espaco(0.5), width: '100%' },
  // Cada item é um cartão no fundo `superficie2`, a 6 px um do outro (o mesmo vão das séries).
  linhas: { gap: 6 },
  // Borda sempre presente (transparente), para nada pular quando o item abre ou ganha pendência.
  bloco: { borderRadius: RAIO_DA_LINHA, borderWidth: 1.5 },
  linhaComAlca: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(0.25), paddingLeft: espaco(0.5) },
  caixa: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_DA_LINHA },
  menu: { justifyContent: 'center', marginRight: espaco(0.5) },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), width: '100%' },
  // O cabeçalho anda o recuo da caixa (e a alça, quando há) e deixa o lugar do ⋯ à direita.
  cabecalho: { paddingLeft: espaco(0.5) + 1.5 + espaco(1), paddingRight: ALVO_TOQUE + espaco(0.5) + 1.5 + espaco(1), width: 'auto' },
  cabecalhoComAlca: { paddingLeft: espaco(0.5) + 1.5 + LARGURA_DA_ALCA + espaco(0.25) + espaco(1) },
  colunaDoNumero: { width: LARGURA_DO_NUMERO, alignItems: 'center' },
  // Nome | Prescrição | Vídeo em 3 | 3 | 2 do que sobra na linha, sem teto (01/12): antes, Nome e Prescrição paravam em 360 e
  // 420 e a lista em 1184, e a tela larga ficava com um vão vazio à direita. O rótulo "Vídeo" e o ▶ começam na mesma borda.
  colunaDoNome: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 100 },
  colunaDaPrescricao: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 100 },
  colunaDoVideo: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: LARGURA_DO_VIDEO, alignItems: 'flex-start' },
  chevron: { width: CHEVRON, alignItems: 'center' },
  empilhado: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  semi: { fontFamily: fontes.semi },
  nova: {
    width: '100%', minHeight: ALTURA_DA_LINHA, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75),
    borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RAIO_DA_LINHA, paddingHorizontal: espaco(1.5),
  },
  // O item aberto tem a largura da lista, mas o conteúdo (formulário de 760, vão e prévia de até 400, e o rodapé) para na largura
  // útil: o rodapé fica junto da prévia, não na ponta de uma linha de 1600 px.
  corpo: { gap: espaco(2), paddingHorizontal: RECUO_DO_CORPO, paddingTop: espaco(0.5), paddingBottom: espaco(1.5), maxWidth: LARGURA_UTIL_DOS_ITENS + 2 * RECUO_DO_CORPO },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DA_PREVIA_DO_ITEM },
  empilhadoNoCorpo: { gap: espaco(2) },
  // O formulário fica com a sobra até os 760 (peso 1000) e só então a prévia cresce dos 340 aos 400 (peso 1).
  formulario: { flexGrow: 1000, flexShrink: 1, flexBasis: 0, minWidth: 0, maxWidth: LARGURA_DO_FORMULARIO_DO_ITEM },
  formularioSozinho: { width: '100%', maxWidth: LARGURA_DO_FORMULARIO_DO_ITEM },
  ateOFormulario: { width: '100%', maxWidth: LARGURA_DO_FORMULARIO_DO_ITEM },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  previaAoLado: { flexBasis: LARGURA_DA_PREVIA_DO_ITEM, flexGrow: 1, flexShrink: 0, minWidth: LARGURA_DA_PREVIA_DO_ITEM, maxWidth: LARGURA_MAXIMA_DA_PREVIA_DO_ITEM, paddingTop: espaco(1.5) },
  previaEmbaixo: { maxWidth: LARGURA_MAXIMA_DA_PREVIA_DO_ITEM, alignSelf: 'stretch' },
  oculta: { display: 'none' },
  minimizar: { marginRight: -SOBRA_DO_ALVO },
  linhaDoMostrar: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: -espaco(2) },
  rodape: { gap: espaco(1.5) },
  video: { gap: espaco(0.5) },
  observacao: { gap: espaco(0.5) },
  aviso: { flexDirection: 'row' },
  videoValido: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  miniatura: { width: 128, aspectRatio: 16 / 9, borderRadius: RAIO_CONTROLE, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  playDaMiniatura: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  videoAdicionado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), minHeight: ALVO_TOQUE },
  rotuloDoVideo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  textoDoVideo: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  botoesDoVideo: { flexDirection: 'row', gap: espaco(0.5) },
  alvoCompacto: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenhoCompacto: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textoCompacto: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
});

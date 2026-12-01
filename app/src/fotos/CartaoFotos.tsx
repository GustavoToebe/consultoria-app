import { CircleCheck, RotateCcw, RotateCw, Undo2, ZoomIn, ZoomOut } from 'lucide-react-native';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useState } from 'react';

import { ErroApi, urlDaApi } from '../api/cliente';
import {
  baixarFotoDaAnamnese,
  baixarFotoDoAluno,
  baixarFotoDoTreinador,
  fotosDoAluno,
  gerarComparacao,
  linhaDoTempoDeFotos,
} from '../api/rotas';
import type { FotoDaLinha } from '../api/tipos';
import {
  ALTURA_FEED,
  ALTURA_STORIES,
  LARGURA_IMAGEM,
  MAXIMO_DATAS,
  MINIMO_DATAS,
  colunasNaTela,
  comparacaoEmZip,
  datasDaPosicao,
  formatoDaPrevia,
  fotoEmUso,
  fotosDaData,
  nomeDaComparacao,
  paresNaOrdem,
  posicoesDe,
  type ImagemDaComparacao,
  primeiraEUltima,
  proximaFoto,
  rotuloDaData,
  textoDaDiferenca,
  type FormatoComparacao,
  type PedidoDeComparacao,
  layoutDaImagem,
  type FormatoDaImagem,
} from '../dominio/comparacaoDeFotos';
import {
  ajustePadrao,
  ajustesDoPedido,
  ehPadrao,
  girarAjuste,
  limitarAjuste,
  limitesDoZoom,
  textoDoZoom,
  zoomPorPasso,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Geometria,
  type Tamanho,
} from '../dominio/enquadramento';
import { dataParaTela, numeroParaTela, SEM_DADO } from '../dominio/formatos';
import { enviosDasFotos, gradeDasMiniaturas } from '../dominio/gradeDeFotos';
import { periodoDesdeOPrimeiro } from '../dominio/historicoDoAluno';
import { alternarComLimite } from '../dominio/selecaoMultipla';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_MENU_LATERAL, RAIO } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { Interruptor } from '../ui/Campos';
import { Escolha } from '../ui/Escolha';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { useCarregar } from '../ui/useCarregar';
import { baixarComparacao } from './baixarComparacao';
import { PreviaDaImagem } from './PreviaDaImagem';
import type { EstadoDaFoto } from './QuadroAjustavel';
import { VisualizadorDeFotos } from './VisualizadorDeFotos';

const AVISO_AUTORIZACAO = 'O aluno ainda não autorizou o uso das fotos. Ele autoriza em Conta › Uso das suas fotos.';
/** Teto da largura de cada foto na comparação: em tela larga o par fica junto, em vez de espalhado pelo cartão. */
const LARGURA_MAXIMA_DA_FOTO = 280;
const ESPACO_ENTRE_FOTOS = espaco(1);
/** Mesma área para todas as fotos, em retrato (3:4, o formato comum da câmera do celular em pé). */
const PROPORCAO_DA_FOTO = 3 / 4;

/**
 * Fotos do aluno: lista e comparação. Na ficha do treinador também gera a imagem.
 * No Histórico do aluno é o mesmo cartão, sem "Gerar imagem". `style` vai ao `Cartao` (o Corpo do Histórico o estica até a
 * altura do Peso, ao lado).
 */
export function CartaoFotos({ alunoId, autorizadoEm, aoRecarregar, style }: {
  alunoId?: string;
  autorizadoEm?: string | null;
  aoRecarregar?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const doAluno = !alunoId;
  const { dados, erro, carregando, recarregar } = useCarregar(
    doAluno ? 'fotos:aluno' : `fotos:${alunoId}`,
    () => (doAluno ? linhaDoTempoDeFotos() : fotosDoAluno(alunoId)),
  );
  const baixar = (foto: FotoDaLinha) => {
    if (doAluno) return baixarFotoDoAluno(foto.fotoId);
    return foto.origem === 'ANAMNESE'
      ? baixarFotoDaAnamnese(foto.origemId, foto.fotoId)
      : baixarFotoDoTreinador(foto.origemId, foto.fotoId);
  };
  return (
    <Cartao style={style} titulo="Fotos" periodo={dados ? periodoDesdeOPrimeiro(dados.map((f) => f.data)) : undefined} descricao="Fotos enviadas na anamnese e nas atualizações.">
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && dados.length === 0 ? <Texto variante="suave">Nenhuma foto enviada ainda.</Texto> : null}
      {dados && dados.length > 0 ? (
        <Corpo
          fotos={dados}
          baixar={baixar}
          gerar={alunoId ? (pedido) => gerarComparacao(alunoId, pedido) : undefined}
          autorizadoEm={autorizadoEm ?? null}
          aoRecarregar={aoRecarregar}
        />
      ) : null}
    </Cartao>
  );
}

function Corpo({ fotos, baixar, gerar, autorizadoEm, aoRecarregar }: {
  fotos: FotoDaLinha[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar?: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  aoRecarregar?: () => void;
}) {
  const { cores } = useTema();
  const [larguraDaFileira, setLarguraDaFileira] = useState(0);
  const [visao, setVisao] = useState<'lista' | 'comparar'>('lista');
  const [posicaoEscolhida, setPosicaoEscolhida] = useState<string | null>(null);
  const [datasMarcadas, setDatasMarcadas] = useState<Set<string>>(new Set());
  const [posicaoDasDatas, setPosicaoDasDatas] = useState<string | null>(null);
  const [trocas, setTrocas] = useState<Record<string, string>>({});
  const [ampliada, setAmpliada] = useState<FotoDaLinha | null>(null);
  const [folha, setFolha] = useState<'imagem' | 'carrossel' | null>(null);
  // Rascunho do enquadramento por foto: sobrevive a fechar e reabrir a folha e some ao sair da ficha (nada salvo).
  const [ajustes, setAjustes] = useState<Record<string, Enquadramento>>({});
  // Tamanho natural de cada foto (ou erro), do `onLoad` da prévia: guardado aqui para o pedido prender o ajuste certo
  // mesmo se a folha reabrir e "Baixar" vier antes de a foto carregar de novo.
  const [estadosDasFotos, setEstadosDasFotos] = useState<Record<string, EstadoDaFoto>>({});
  const grupos = posicoesDe(fotos);
  const grupo = grupos.find((g) => g.chave === posicaoEscolhida) ?? grupos[0];
  if (grupo && grupo.chave !== posicaoDasDatas) {
    setPosicaoDasDatas(grupo.chave);
    setDatasMarcadas(new Set());
    setTrocas({});
  }
  const datas = grupo ? datasDaPosicao(grupo.fotos) : [];
  const marcadas = datas.filter((d) => datasMarcadas.has(d));
  const escolhidas = marcadas
    .map((data) => (grupo ? fotoEmUso(grupo.fotos, data, trocas[data]) : undefined))
    .filter((f): f is FotoDaLinha => !!f);
  const pontas = escolhidas.length >= MINIMO_DATAS ? textoDaDiferenca(escolhidas[0], escolhidas[escolhidas.length - 1]) : null;
  const colunas = colunasNaTela(escolhidas.length);
  // Largura de cada foto: a fileira dividida pelas fotos, até o teto (em tela larga o par fica junto, não espalhado).
  const foto = larguraDaFileira > 0
    ? Math.min(LARGURA_MAXIMA_DA_FOTO, Math.floor((larguraDaFileira - ESPACO_ENTRE_FOTOS * (colunas - 1)) / colunas))
    : 0;
  const carrossel = grupo && marcadas.length === 2 ? paresNaOrdem(grupo.fotos, marcadas[0], marcadas[1]) : [];
  const imagensDaFolha: ImagemDaComparacao[] = folha === 'carrossel'
    ? carrossel
    : (folha === 'imagem' && escolhidas.length >= MINIMO_DATAS
      ? [{ chave: 'tela', rotulo: grupo?.rotulo ?? 'Comparação', fotos: escolhidas }]
      : []);

  const alternarData = (data: string) => {
    const { marcados } = alternarComLimite(datasMarcadas, data, !datasMarcadas.has(data), MAXIMO_DATAS);
    setDatasMarcadas(marcados);
  };

  return (
    <View style={estilos.corpo}>
      <Abas
        abas={[{ valor: 'lista', rotulo: 'Lista' }, { valor: 'comparar', rotulo: 'Comparar' }]}
        ativa={visao}
        aoMudar={setVisao}
      />
      {visao === 'lista' ? <Lista fotos={fotos} baixar={baixar} aoAbrir={setAmpliada} /> : null}
      {visao === 'comparar' && grupo ? (
        <View style={estilos.corpo}>
          <View style={estilos.chips} accessibilityRole="radiogroup">
            {grupos.map((g) => (
              <Chip key={g.chave} rotulo={g.rotulo} marcado={g.chave === grupo.chave} aoTocar={() => setPosicaoEscolhida(g.chave)} />
            ))}
          </View>
          <View style={estilos.chips}>
            {datas.map((data) => (
              <Chip
                key={data}
                rotulo={rotuloDaData(grupo.fotos, data)}
                marcado={datasMarcadas.has(data)}
                aoTocar={() => alternarData(data)}
              />
            ))}
          </View>
          <Botao
            rotulo="Primeira × última"
            tipo="secundario"
            aoTocar={() => setDatasMarcadas(new Set(primeiraEUltima(datas)))}
          />
          {escolhidas.length >= MINIMO_DATAS ? (
            // O par e o resumo formam um bloco: o resumo fica colado embaixo das fotos, as ações vêm depois.
            <View style={estilos.par}>
              {/* A fileira ocupa a largura do cartão só para ser medida; as fotos têm largura fixa e ficam juntas à esquerda. */}
              <View style={estilos.fileira} role="group" accessibilityLabel="Prévia da comparação" onLayout={(e) => setLarguraDaFileira(e.nativeEvent.layout.width)}>
                {foto > 0 ? escolhidas.map((f) => {
                  const varias = fotosDaData(grupo.fotos, f.data).length > 1;
                  return (
                    <View key={f.fotoId} style={[estilos.celula, { width: foto }]}>
                      {/* Mesma área para todas e a foto inteira (`contain`): nada é cortado de um lado só. */}
                      <ImagemProtegida
                        chave={`comparar:${f.fotoId}`}
                        carregar={() => baixar(f)}
                        descricao={`${f.posicao} ${rotuloDaData(grupo.fotos, f.data)}`}
                        tamanho={foto}
                        altura={Math.round(foto / PROPORCAO_DA_FOTO)}
                        ajuste="contain"
                        aoTocar={varias ? () => setTrocas((atual) => ({ ...atual, [f.data]: proximaFoto(grupo.fotos, f.data, f.fotoId) })) : undefined}
                      />
                      <Texto numerico variante="rotulo" cor={cores.texto}>{rotuloDaData(grupo.fotos, f.data)}</Texto>
                      <Texto numerico>{f.pesoKg == null ? SEM_DADO : `${numeroParaTela(f.pesoKg)} kg`}</Texto>
                    </View>
                  );
                }) : null}
              </View>
              {/* Variação neutra: sem cor nem "melhorou", porque subir ou descer de peso só tem sentido com a meta. */}
              {pontas ? <Texto numerico>{pontas}</Texto> : null}
            </View>
          ) : (
            <Texto variante="suave">Escolha de 2 a 4 datas.</Texto>
          )}
          {gerar ? (
            <LinhaDeAcoes>
              <Botao
                rotulo="Gerar imagem"
                tipo="acao"
                desabilitado={escolhidas.length < MINIMO_DATAS}
                aoTocar={() => setFolha('imagem')}
              />
              {carrossel.length >= 2 ? (
                <Botao rotulo="Gerar carrossel" tipo="acao" aoTocar={() => setFolha('carrossel')} />
              ) : null}
            </LinhaDeAcoes>
          ) : null}
        </View>
      ) : null}
      {ampliada ? <VisualizadorDeFotos fotos={fotos} fotoInicialId={ampliada.fotoId} baixar={baixar} aoFechar={() => setAmpliada(null)} /> : null}
      {gerar && folha ? (
        <FolhaGerar
          titulo={folha === 'carrossel' ? 'Gerar carrossel' : 'Gerar imagem'}
          imagens={imagensDaFolha}
          baixar={baixar}
          gerar={gerar}
          autorizadoEm={autorizadoEm}
          ajustes={ajustes}
          aoMudarAjustes={setAjustes}
          estados={estadosDasFotos}
          aoMudarEstados={setEstadosDasFotos}
          aoFechar={() => setFolha(null)}
          aoRecarregar={aoRecarregar}
        />
      ) : null}
    </View>
  );
}

/**
 * Um grupo por envio, do mais recente ao mais antigo, com "11/11/2026 · Atualização · 90 kg" (`dominio/gradeDeFotos`), e as
 * miniaturas em grade na largura do cartão (perto de 120 px, a linha fecha sem sobra); tocar abre o visualizador.
 */
function Lista({ fotos, baixar, aoAbrir }: {
  fotos: FotoDaLinha[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoAbrir: (foto: FotoDaLinha) => void;
}) {
  const [largura, setLargura] = useState(0);
  const grade = gradeDasMiniaturas(largura, ESPACO_ENTRE_FOTOS);
  return (
    <View style={estilos.corpo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {grade ? enviosDasFotos(fotos).map((envio) => (
        <View key={envio.chave} style={estilos.envio}>
          <Texto numerico>{envio.rotulo}</Texto>
          <View style={estilos.grade}>
            {envio.fotos.map((foto) => (
              // Botão próprio: o `imagebutton` da `ImagemProtegida` não vira papel nenhum na web.
              <Pressable key={foto.fotoId} accessibilityRole="button" accessibilityLabel={`Abrir foto: ${foto.posicao || 'Foto'}, ${dataParaTela(foto.data)}`}
                onPress={() => aoAbrir(foto)} style={estilos.miniatura}>
                <ImagemProtegida chave={`lista:${foto.fotoId}`} carregar={() => baixar(foto)} descricao={foto.posicao}
                  tamanho={grade.tamanho} altura={Math.round(grade.tamanho / PROPORCAO_DA_FOTO)} dentroDeBotao />
              </Pressable>
            ))}
          </View>
        </View>
      )) : null}
    </View>
  );
}

function Chip({ rotulo, marcado, aoTocar }: { rotulo: string; marcado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: marcado }}
      aria-selected={marcado}
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      // Seleção invertida (fundo `texto`, letra `fundo`), como no `Escolha`: reconhecível sem depender só da borda.
      style={[estilos.chip, { borderColor: marcado ? cores.texto : cores.borda, backgroundColor: marcado ? cores.texto : cores.superficie }]}
    >
      <Texto cor={marcado ? cores.fundo : cores.texto}>{rotulo}</Texto>
    </Pressable>
  );
}

/** Largura útil do corpo a partir da qual prévia e configurações ficam lado a lado (no celular, empilhadas). */
const LARGURA_LADO_A_LADO = 640;
/** Coluna das configurações no PC: curta, para o switch ficar perto do rótulo e o formato caber numa linha. */
const LARGURA_CONFIGURACOES = 320;
/** Altura da prévia de uma imagem: o Stories cabe inteiro no corpo da folha sem rolar (cabeçalho, rodapé e rótulo à parte). */
const ALTURA_MINIMA_PREVIA = 240;
const ALTURA_MAXIMA_PREVIA = 560;
const FOLGA_DA_FOLHA = 230;
/** No carrossel, cada prévia é menor para caberem lado a lado. */
const ALTURA_MAXIMA_CARROSSEL = 220;

const AVISO_DE_SAIDA = 'Ao baixar ou compartilhar, a imagem sai do app e quem receber pode guardá-la.';

function FolhaGerar({ titulo, imagens, baixar, gerar, autorizadoEm, ajustes, aoMudarAjustes, estados, aoMudarEstados, aoFechar, aoRecarregar }: {
  titulo: string;
  imagens: ImagemDaComparacao[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  ajustes: Record<string, Enquadramento>;
  aoMudarAjustes: (mudar: (atual: Record<string, Enquadramento>) => Record<string, Enquadramento>) => void;
  estados: Record<string, EstadoDaFoto>;
  aoMudarEstados: (mudar: (atual: Record<string, EstadoDaFoto>) => Record<string, EstadoDaFoto>) => void;
  aoFechar: () => void;
  aoRecarregar?: () => void;
}) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  const { marca } = useSessao();
  const { width, height } = useWindowDimensions();
  // Mesmo corte da `Folha`: caixa centralizada a partir dele, folha de baixo no celular.
  const centralizada = width >= LARGURA_MENU_LATERAL;
  const [larguraUtil, setLarguraUtil] = useState(0);
  const temLogo = !!marca?.logoUrl;
  const [formato, setFormato] = useState<FormatoComparacao>('STORIES');
  const [comLogo, setComLogo] = useState(preferencias.logoNaComparacao && temLogo);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [recusado, setRecusado] = useState(false);
  const autorizado = !recusado && !!autorizadoEm;
  const grupos = imagens.map((imagem) => ({ fotoIds: imagem.fotos.map((foto) => foto.fotoId) }));
  const zip = comparacaoEmZip(formato, grupos.length);
  const visual = formatoDaPrevia(formato);
  const alturaCheia = visual === 'FEED' ? ALTURA_FEED : ALTURA_STORIES;

  const ladoALado = larguraUtil >= LARGURA_LADO_A_LADO;
  const areaDaPrevia = ladoALado ? larguraUtil - espaco(3) - LARGURA_CONFIGURACOES : larguraUtil;
  const varias = imagens.length > 1;
  const alturaLimite = varias
    ? ALTURA_MAXIMA_CARROSSEL
    : Math.max(ALTURA_MINIMA_PREVIA, Math.min(ALTURA_MAXIMA_PREVIA, centralizada ? Math.round(height * 0.9) - FOLGA_DA_FOLHA : Math.round(height * 0.5)));
  // A vaga de cada prévia é calculada pelo formato mais largo (Feed): Stories e Feed têm a mesma altura e a mesma vaga,
  // então trocar o formato não move as configurações nem o rodapé. No carrossel cabem ao menos duas por linha.
  const porLinha = varias ? 2 : 1;
  const vaga = Math.floor((areaDaPrevia - espaco(2) * (porLinha - 1)) / porLinha) - 2;
  const alturaPrevia = Math.max(1, Math.min(alturaLimite, Math.floor((vaga * ALTURA_FEED) / LARGURA_IMAGEM)));
  const larguraDaVaga = Math.round((alturaPrevia * LARGURA_IMAGEM) / ALTURA_FEED) + 2;
  const larguraPrevia = Math.max(1, Math.round((alturaPrevia * LARGURA_IMAGEM) / alturaCheia));
  const logoUrl = comLogo && temLogo && marca?.logoUrl ? urlDaApi(marca.logoUrl) : null;

  // Enquadramento: a foto escolhida em "Ajustar a foto de", o tamanho natural de cada uma (vem do `onLoad` da prévia) e o
  // quadro em que ela sai em cada formato pedido ("Os dois": o ajuste tem de valer no Stories e no Feed).
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const formatosPedidos: FormatoDaImagem[] = formato === 'AMBOS' ? ['STORIES', 'FEED'] : [formato];
  const outrosFormatos = formatosPedidos.filter((f) => f !== visual);
  const tamanhos: Record<string, Tamanho> = {};
  for (const [id, estado] of Object.entries(estados)) if (estado !== 'erro') tamanhos[id] = estado;
  const opcoesDeFoto: { valor: string; rotulo: string }[] = [];
  for (const imagem of imagens) {
    for (const foto of imagem.fotos) {
      if (opcoesDeFoto.some((o) => o.valor === foto.fotoId)) continue;
      const data = rotuloDaData(imagem.fotos, foto.data);
      opcoesDeFoto.push({ valor: foto.fotoId, rotulo: varias ? `${imagem.rotulo} · ${data}` : data });
    }
  }
  const fotoId = opcoesDeFoto.find((o) => o.valor === escolhida)?.valor ?? opcoesDeFoto[0]?.valor ?? null;
  const imagemDaFoto = imagens.find((imagem) => imagem.fotos.some((f) => f.fotoId === fotoId));
  const quadroNo = (f: FormatoDaImagem, n: number): Tamanho => layoutDaImagem(f, n, false).fotos[0];
  const estadoDaFoto = fotoId ? estados[fotoId] : undefined;
  const geometria: Geometria | null = imagemDaFoto && estadoDaFoto && estadoDaFoto !== 'erro'
    ? { foto: estadoDaFoto, quadro: quadroNo(visual, imagemDaFoto.fotos.length), outrosQuadros: outrosFormatos.map((f) => quadroNo(f, imagemDaFoto.fotos.length)) }
    : null;
  const efetivo = geometria && fotoId ? limitarAjuste(ajustes[fotoId] ?? ajustePadrao(), geometria) : ajustePadrao();
  const zoomMinimo = geometria
    ? Math.max(...[geometria.quadro, ...(geometria.outrosQuadros ?? [])].map((q) =>
      limitesDoZoom(geometria.foto.largura, geometria.foto.altura, efetivo.rotacao, q.largura, q.altura).minimo))
    : 1;
  const motivoDaFoto = estadoDaFoto === 'erro' ? 'A foto não carregou.' : !geometria ? 'A foto ainda está carregando.' : undefined;

  const ajustar = (id: string, novo: Enquadramento, texto?: string) => {
    aoMudarAjustes((atual) => {
      const resto = { ...atual };
      delete resto[id];
      return ehPadrao(novo) ? resto : { ...resto, [id]: novo };
    });
    setEscolhida(id);
    if (texto) {
      // O mesmo texto duas vezes seguidas ("Foto girada") não seria lido de novo: alterna um espaço no fim.
      setAnuncio((a) => (a === texto ? `${texto}\u00A0` : texto));
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
    }
  };
  const pelosBotoes = (mudar: (e: Enquadramento, g: Geometria) => Enquadramento, texto: (e: Enquadramento) => string) => {
    if (!geometria || !fotoId) return;
    const novo = mudar(efetivo, geometria);
    ajustar(fotoId, novo, texto(novo));
  };
  const dicaDoGesto = Platform.OS === 'web' && centralizada
    ? 'Arraste para enquadrar; a roda do mouse aproxima.'
    : 'Arraste para os lados para enquadrar; faça pinça ou use Aproximar.';

  const mudarLogo = (ligada: boolean) => {
    if (!temLogo) return;
    setComLogo(ligada);
    escolherPreferencia({ logoNaComparacao: ligada });
  };

  const baixarImagem = () => {
    setBaixando(true);
    setErro(null);
    const doPedido = ajustesDoPedido(
      ajustes,
      imagens.flatMap((imagem) => imagem.fotos.map((foto) => ({ fotoId: foto.fotoId, quadros: formatosPedidos.map((f) => quadroNo(f, imagem.fotos.length)) }))),
      tamanhos,
    );
    const pedido: PedidoDeComparacao = { formato, comLogo: comLogo && temLogo, imagens: grupos, ...(doPedido.length ? { ajustes: doPedido } : {}) };
    gerar(pedido).then(
      async (blob) => {
        await baixarComparacao(blob, nomeDaComparacao(formato, grupos.length));
        setBaixando(false);
        aoFechar();
      },
      (e: unknown) => {
        setBaixando(false);
        if (e instanceof ErroApi && e.codigo === 'USO_DE_IMAGEM_NAO_AUTORIZADO') {
          setRecusado(true);
          aoRecarregar?.();
          return;
        }
        setErro(e);
      },
    );
  };

  const verbo = Platform.OS === 'web' ? 'Baixar' : 'Compartilhar';
  const rotuloBaixar = zip ? `${verbo} imagens (.zip)` : `${verbo} imagem`;
  const explicacaoDosDois = varias
    ? `Sai um .zip com ${imagens.length} imagens em cada pasta, Stories e Feed. A prévia mostra o Stories.`
    : 'Sai um .zip com duas imagens: o Stories na pasta Stories e o Feed retrato na pasta Feed. A prévia mostra o Stories.';

  // A autorização aparece uma vez só: autorizado, como status ao lado da ação; sem autorização, como o motivo do botão.
  const acao = (
    <Botao
      rotulo={rotuloBaixar}
      desabilitado={!autorizado || grupos.length === 0}
      motivo={autorizado ? undefined : AVISO_AUTORIZACAO}
      carregando={baixando}
      aoTocar={baixarImagem}
    />
  );
  const status = autorizado ? (
    <View style={estilos.status}>
      <CircleCheck size={16} color={cores.sucesso} strokeWidth={2.5} />
      <Texto variante="suave" style={estilos.textoDoStatus}>Aluno autorizou em {dataParaTela(autorizadoEm)}</Texto>
    </View>
  ) : null;
  // O erro do "Baixar" fica no rodapé, junto da ação: no celular o corpo empilhado o esconderia abaixo da prévia.
  // O rodapé da `Folha` prende a ação embaixo, então o erro cresce para cima e o botão não sai do lugar.
  const statusDoRodape = erro || status ? <>{erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}{status}</> : undefined;

  return (
    <Folha visivel titulo={titulo} aoFechar={aoFechar} largura={LARGURA_EDITOR} rodape={acao} statusDoRodape={statusDoRodape}>
      <View style={[estilos.gerar, ladoALado && estilos.gerarLadoALado]} onLayout={(e) => setLarguraUtil(Math.floor(e.nativeEvent.layout.width))}>
        <View style={[estilos.previas, ladoALado && estilos.previasLadoALado]}>
          {larguraUtil > 0 ? imagens.map((imagem) => (
            <View key={imagem.chave} style={[estilos.vaga, { width: larguraDaVaga }]}>
              <Texto variante="rotulo" style={estilos.rotuloDaVaga}>{imagem.rotulo}</Texto>
              <PreviaDaImagem
                chave={imagem.chave}
                rotulo={imagem.rotulo}
                fotos={imagem.fotos}
                formato={visual}
                largura={larguraPrevia}
                altura={alturaPrevia}
                logoUrl={logoUrl}
                baixar={baixar}
                enquadrar={{
                  ajustes,
                  outrosFormatos,
                  escolhida: fotoId,
                  aoAjustar: ajustar,
                  aoCarregar: (id, estado) => aoMudarEstados((atual) => ({ ...atual, [id]: estado })),
                  aoEscolher: setEscolhida,
                }}
              />
            </View>
          )) : null}
        </View>
        <View style={[estilos.configuracoes, ladoALado && { width: LARGURA_CONFIGURACOES }]}>
          <View style={estilos.grupo}>
            <Escolha
              rotulo="Formato"
              valor={formato}
              aoMudar={setFormato}
              distribuida
              opcoes={[
                { valor: 'STORIES', rotulo: 'Stories' },
                { valor: 'FEED', rotulo: 'Feed retrato' },
                { valor: 'AMBOS', rotulo: 'Os dois' },
              ]}
            />
            {/* Lado a lado, a coluna das configurações pode ser mais alta que a prévia e dita a altura da folha: o espaço da
                explicação fica reservado (invisível) para trocar o formato não mexer no rodapé. */}
            {formato === 'AMBOS' ? <Texto variante="pequeno">{explicacaoDosDois}</Texto> : null}
            {formato !== 'AMBOS' && ladoALado ? <Texto variante="pequeno" aria-hidden style={estilos.reservado}>{explicacaoDosDois}</Texto> : null}
          </View>
          {fotoId ? (
            <View style={estilos.grupo}>
              <Escolha rotulo="Ajustar a foto de" valor={fotoId} aoMudar={setEscolhida} distribuida opcoes={opcoesDeFoto} />
              <View style={estilos.ajustes}>
                <Texto numerico cor={cores.texto}>Zoom {textoDoZoom(efetivo.zoom)}</Texto>
                {/* Foto carregando ou com erro: o motivo uma vez só, para os cinco botões. */}
                {motivoDaFoto ? <Texto variante="pequeno">{motivoDaFoto}</Texto> : null}
                <LinhaDeAcoes>
                  <Botao rotulo="Afastar" tipo="secundario" Icone={ZoomOut}
                    desabilitado={!!motivoDaFoto || efetivo.zoom <= zoomMinimo + 1e-6}
                    motivo={motivoDaFoto ? undefined : 'Já mostra a foto inteira.'}
                    aoTocar={() => pelosBotoes((e, g) => zoomPorPasso(e, g, -1), (e) => `Zoom ${textoDoZoom(e.zoom)}`)} />
                  <Botao rotulo="Aproximar" tipo="secundario" Icone={ZoomIn}
                    desabilitado={!!motivoDaFoto || efetivo.zoom >= ZOOM_MAXIMO - 1e-6}
                    motivo={motivoDaFoto ? undefined : 'Já está no zoom máximo.'}
                    aoTocar={() => pelosBotoes((e, g) => zoomPorPasso(e, g, 1), (e) => `Zoom ${textoDoZoom(e.zoom)}`)} />
                </LinhaDeAcoes>
                <LinhaDeAcoes>
                  <Botao rotulo="Girar ←" rotuloAcessivel="Girar à esquerda" tipo="secundario" Icone={RotateCcw} desabilitado={!!motivoDaFoto}
                    aoTocar={() => pelosBotoes((e, g) => girarAjuste(e, g, 'esquerda'), () => 'Foto girada')} />
                  <Botao rotulo="Girar →" rotuloAcessivel="Girar à direita" tipo="secundario" Icone={RotateCw} desabilitado={!!motivoDaFoto}
                    aoTocar={() => pelosBotoes((e, g) => girarAjuste(e, g, 'direita'), () => 'Foto girada')} />
                </LinhaDeAcoes>
                <Botao rotulo="Restaurar enquadramento" tipo="secundario" Icone={Undo2}
                  desabilitado={!!motivoDaFoto || ehPadrao(efetivo)}
                  motivo={motivoDaFoto ? undefined : 'Já está no enquadramento original.'}
                  aoTocar={() => pelosBotoes(() => ajustePadrao(), () => 'Enquadramento restaurado')} />
                <Texto variante="pequeno">{dicaDoGesto}</Texto>
                <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{anuncio}</Texto>
              </View>
            </View>
          ) : null}
          {/* O `Interruptor` estica o rótulo até a borda; numa caixa do tamanho do conteúdo o switch fica junto dele. */}
          <View style={estilos.junto}>
            <Interruptor
              rotulo="Com a logo da consultoria"
              valor={comLogo && temLogo}
              aoMudar={mudarLogo}
              ajuda={temLogo ? undefined : 'A consultoria não tem logo.'}
            />
          </View>
          <Texto variante="pequeno">{AVISO_DE_SAIDA}</Texto>
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  chip: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1), minHeight: 44, justifyContent: 'center' },
  par: { gap: espaco(1) },
  fileira: { flexDirection: 'row', gap: ESPACO_ENTRE_FOTOS },
  celula: { gap: 2 },
  envio: { gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO_ENTRE_FOTOS },
  miniatura: { borderRadius: RAIO },
  gerar: { gap: espaco(3) },
  gerarLadoALado: { flexDirection: 'row', alignItems: 'flex-start' },
  previas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(2) },
  previasLadoALado: { flex: 1, minWidth: 0 },
  vaga: { alignItems: 'center', gap: espaco(1) },
  rotuloDaVaga: { textAlign: 'center' },
  configuracoes: { gap: espaco(2) },
  grupo: { gap: espaco(0.5) },
  junto: { alignSelf: 'flex-start', maxWidth: '100%' },
  status: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), flexShrink: 1 },
  textoDoStatus: { flexShrink: 1 },
  ajustes: { gap: espaco(1), marginTop: espaco(1) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  reservado: { opacity: 0 },
});

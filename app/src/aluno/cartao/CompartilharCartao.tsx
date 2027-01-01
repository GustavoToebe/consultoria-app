import { Camera, CircleFadingPlus, Crop, Download, ImagePlus, Settings, Share2, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode, type RefObject } from 'react';
import { Linking, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type Svg from 'react-native-svg';

import { dimensoesDoCartao, ROTULO_DA_PROPORCAO, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import type { Tamanho } from '../../dominio/enquadramento';
import { FolhaDeAcoes } from '../../treinador/FolhaDeAcoes';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Alerta, Carregando } from '../../ui/Estados';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { FolhaAjustarFoto } from '../atualizacao/fotos/FolhaAjustarFoto';
import { MENSAGEM_SEM_CAMERA, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';
import { aparelhoComCamera } from './aparelhoComCamera';
import { CarrosselDoCartao } from './CarrosselDoCartao';
import { textoDoErroDoCartao } from './erroDoCartao';
import { exportarCartao, modosDeSaida, SALVE_PELO_COMPARTILHAR, SEM_PERMISSAO_DA_GALERIA, type ModoDeSaida, type OutroCartao } from './exportarCartao';
import { Quadriculado } from './Quadriculado';
import type { useFotoNoCartao } from './useFotoNoCartao';

/** Largura máxima da prévia por proporção (a altura da 9:16 fica perto de 530 px). */
const PREVIA_MAXIMA: Record<Proporcao, number> = { '9:16': 300, '4:5': 340 };
/** Os dois botões do carrossel (44) e os vãos ao lado da prévia. */
const LADOS_DO_CARROSSEL = 2 * 44 + 2 * espaco(1);
/** Vão entre as duas colunas das grades de botões (o mesmo do `LinhaDeAcoes`). */
const VAO_DA_GRADE = espaco(1);
/** O rótulo mais longo da grade ("Publicar na comunidade") em 15 px semi, com o ícone e o vão dele: ~210 px de conteúdo. */
const CONTEUDO_DO_MAIOR_ROTULO = 210;
/** "comunidade", a palavra mais larga dele, com o ícone: abaixo disto (celular com menos de 360 px) o texto sai do botão, e a grade vira uma coluna. */
const CONTEUDO_DA_MAIOR_PALAVRA = 108;
/** Duas linhas de rótulo no botão: a altura que toda a grade assume quando uma célula quebra (todas iguais, 21/12). */
const ALTURA_DE_DUAS_LINHAS = 64;
/** Lado a lado: a coluna dos controles; a mesa da prévia fica com o resto e tem a altura do Stories nos dois formatos. */
const LARGURA_DOS_CONTROLES = 420;
const MINIMO_LADO_A_LADO = LARGURA_DOS_CONTROLES + espaco(3) + 440;

export interface AcaoExtra { rotulo: string; Icone: LucideIcon; desabilitado?: boolean; carregando?: boolean; aoTocar: () => void }

/**
 * O bloco "Compartilhar" de uma imagem (o cartão do treino e a do cardio): prévia com os fundos, Layout, Formato, foto e as
 * saídas. O principal é "Compartilhar nos Stories"; sem compartilhar (PC), é "Baixar imagem". A grade nunca tem célula vazia:
 * `extras` vem em número par.
 */
export function CompartilharCartao({
  svg, desenho, estilo, comArte, carregando = false, layouts, fundos, fundo, aoMudarFundo, proporcao, aoMudarProporcao, foto, inicioDosTextos, nomeDoArquivo, rotulo, outro, extras = [], aviso, notas, ladoALado = false,
}: {
  svg: RefObject<Svg | null>;
  desenho: (largura: number) => ReactNode;
  /** A escolha do estilo, antes de tudo; sem ela (cardio), só há o Padrão. */
  estilo?: ReactNode;
  /** Um estilo com arte própria: o fundo é o dele ou a foto, numa escolha, sem carrossel. `carregando`: a arte ainda vem. */
  comArte?: { carregando: boolean; quadroDaFoto: Tamanho } | null;
  /** Falta uma parte do desenho (a arte do elo): a prévia e as saídas esperam por ela. */
  carregando?: boolean;
  layouts: ReactNode;
  fundos: readonly FundoDoCartao[];
  fundo: FundoDoCartao;
  aoMudarFundo: (f: FundoDoCartao) => void;
  proporcao: Proporcao;
  aoMudarProporcao: (p: Proporcao) => void;
  foto: ReturnType<typeof useFotoNoCartao>;
  inicioDosTextos?: number;
  nomeDoArquivo: string;
  /** "cartão do treino": o que o "Ajustar foto" diz que está ajustando. */
  rotulo: string;
  outro?: OutroCartao;
  extras?: readonly AcaoExtra[];
  /** Por que uma ação extra não está disponível. */
  aviso?: string | null;
  notas: readonly ItemComIcone[];
  /** Com largura, a prévia numa mesa à esquerda e os controles à direita (P4). */
  ladoALado?: boolean;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [saindo, setSaindo] = useState<ModoDeSaida | null>(null);
  const [larguraDoBloco, setLarguraDoBloco] = useState(0);
  const [deOndeVemAFoto, setDeOndeVemAFoto] = useState(false);
  const lado = ladoALado && larguraDoBloco >= MINIMO_LADO_A_LADO;
  const larguraDosControles = lado ? LARGURA_DOS_CONTROLES : larguraDoBloco;
  const daMesa = lado ? larguraDoBloco - LARGURA_DOS_CONTROLES - espaco(3) - 2 * espaco(2) : larguraDoBloco;
  const largura = larguraDoBloco > 0 ? Math.min(PREVIA_MAXIMA[proporcao], Math.max(160, daMesa - LADOS_DO_CARROSSEL)) : PREVIA_MAXIMA[proporcao];
  const quadro = dimensoesDoCartao(proporcao);
  const quadroDaFoto = comArte?.quadroDaFoto ?? quadro;
  const semImagem = carregando || !!comArte?.carregando;
  const medir = (e: LayoutChangeEvent) => setLarguraDoBloco(Math.floor(e.nativeEvent.layout.width));

  const sair = async (modo: ModoDeSaida) => {
    setSaindo(modo);
    try {
      const feito = await exportarCartao(svg.current, nomeDoArquivo, modo, quadro, outro);
      // O desvio do Android antigo só informa: a pessoa pode ter fechado o compartilhar sem salvar.
      if (feito) avisar(feito, feito === SALVE_PELO_COMPARTILHAR ? 'neutro' : 'sucesso');
    } catch (erro) {
      const texto = textoDoErroDoCartao(erro);
      avisar(texto, 'perigo', texto === SEM_PERMISSAO_DA_GALERIA ? { rotulo: 'Abrir ajustes', aoTocar: () => void Linking.openSettings() } : undefined);
    } finally {
      setSaindo(null);
    }
  };
  // Pôr a foto leva direto ao cartão com ela; "Ajustar" a partir de um fundo sem foto também.
  const porFoto = async (origem: OrigemDaFoto) => {
    if (await foto.escolher(origem)) aoMudarFundo('foto');
  };

  // No celular o seletor da galeria e a câmera não abrem enquanto o Modal da folha ainda está saindo (iOS).
  const depoisDaFolha = (origem: OrigemDaFoto) => () => (Platform.OS === 'web' ? void porFoto(origem) : setTimeout(() => void porFoto(origem), 350));

  // Uma altura para a grade inteira: se a célula não comporta o rótulo mais longo numa linha, todas ganham duas.
  const celula = (larguraDosControles - VAO_DA_GRADE) / 2;
  const apertada = (conteudo: number) => extras.length > 0 && larguraDosControles > 0 && celula - 2 * espaco(2) < conteudo;
  const umaColuna = apertada(CONTEUDO_DA_MAIOR_PALAVRA);
  const naGrade = umaColuna ? estilos.inteira : [estilos.celula, apertada(CONTEUDO_DO_MAIOR_ROTULO) ? { minHeight: ALTURA_DE_DUAS_LINHAS } : null];
  const comCamera = aparelhoComCamera();
  const nomeDaFoto = foto.atual ? 'Trocar foto' : 'Usar minha foto';
  const comCompartilhar = modosDeSaida().includes('stories');
  const ocupado = !!foto.ocupado;
  const comBotoesDaFoto = !comArte || fundo === 'foto';
  const daGrade = [
    ...(comCompartilhar ? [<Botao key="baixar" rotulo="Baixar imagem" tipo="secundario" Icone={Download} carregando={saindo === 'baixar'} desabilitado={semImagem} style={naGrade} aoTocar={() => void sair('baixar')} />] : []),
    ...extras.map((e) => <Botao key={e.rotulo} {...e} desabilitado={e.desabilitado || semImagem} tipo="secundario" style={naGrade} />),
    ...(comCompartilhar ? [<Botao key="mais" rotulo="Mais opções" rotuloAcessivel="Mais opções de compartilhar" tipo="secundario" Icone={Share2}
      carregando={saindo === 'compartilhar'} desabilitado={semImagem} style={naGrade} aoTocar={() => void sair('compartilhar')} />] : []),
  ];

  const previa = semImagem ? (
    <View accessibilityLiveRegion="polite" aria-live="polite" style={[estilos.espera, { width: largura, height: (largura * quadro.altura) / quadro.largura, backgroundColor: cores.superficie2 }]}><Carregando texto="Abrindo o estilo" /></View>
  ) : comArte ? <View style={estilos.sozinha}>{desenho(largura)}</View> : (
    <CarrosselDoCartao fundos={fundos} atual={fundo} aoMudar={aoMudarFundo}>
      <View>
        {/* Fora do `<svg>` do cartão: a imagem que sai não leva o quadriculado. */}
        {fundo === 'transparente' ? <Quadriculado /> : null}
        {desenho(largura)}
      </View>
    </CarrosselDoCartao>
  );
  const controles = (
    <>
      {estilo}
      {comArte ? (
        <Escolha
          rotulo="Fundo"
          opcoes={[{ valor: 'estilo', rotulo: 'Do estilo' }, { valor: 'foto', rotulo: 'Minha foto' }]}
          valor={fundo === 'foto' ? 'foto' : 'estilo'}
          aoMudar={(v) => {
            if (v === 'estilo') aoMudarFundo('marca');
            else if (foto.atual) aoMudarFundo('foto');
            else if (ocupado) return;
            else if (comCamera) setDeOndeVemAFoto(true);
            else void porFoto('galeria');
          }}
          segmentosIguais
        />
      ) : null}
      {layouts}
      <Escolha
        rotulo="Formato"
        opcoes={(['9:16', '4:5'] as const).map((p) => ({ valor: p, rotulo: ROTULO_DA_PROPORCAO[p] }))}
        valor={proporcao}
        aoMudar={aoMudarProporcao}
        segmentosIguais
      />
      {/* A foto (21/12): duas colunas iguais, o mesmo destaque; com foto escolhida aqui, "Trocar" e "Remover" no lugar.
          Rótulo de uma palavra (22/12): "Usar minha foto" quebrava em duas linhas na meia largura do celular; o nome inteiro fica no leitor de tela.
          Num estilo com arte (31/12), a foto entra só por "Minha foto", no Fundo; estes botões aparecem quando ela já está na imagem. */}
      {comBotoesDaFoto ? <View style={estilos.linhaDeDois}>
        {foto.escolhidaAqui ? (
          <>
            <Botao rotulo="Trocar" rotuloAcessivel="Trocar foto" tipo="acao" Icone={ImagePlus} carregando={foto.ocupado === 'galeria'} desabilitado={ocupado}
              style={estilos.celula} aoTocar={() => void porFoto('galeria')} />
            <Botao rotulo="Remover" rotuloAcessivel="Remover foto" tipo="secundario" Icone={Trash2} desabilitado={ocupado} style={estilos.celula} aoTocar={foto.remover} />
          </>
        ) : (
          <>
            <Botao rotulo={comCamera ? 'Galeria' : nomeDaFoto} rotuloAcessivel={nomeDaFoto} tipo="acao" Icone={ImagePlus} carregando={foto.ocupado === 'galeria'}
              desabilitado={ocupado} style={estilos.celula} aoTocar={() => void porFoto('galeria')} />
            {/* No navegador do celular também: em parte dos Android a galeria não oferece a câmera. */}
            {comCamera ? (
              <Botao rotulo="Câmera" rotuloAcessivel="Tirar foto para o cartão" tipo="acao" Icone={Camera} carregando={foto.ocupado === 'camera'}
                desabilitado={ocupado} style={estilos.celula} aoTocar={() => void porFoto('camera')} />
            ) : null}
          </>
        )}
      </View> : ocupado ? <View accessibilityLiveRegion="polite" aria-live="polite"><Carregando texto="Preparando a foto" /></View> : null}
      {foto.semCamera ? (
        <Alerta tom="atencao" texto={MENSAGEM_SEM_CAMERA}>
          <Botao rotulo="Abrir configurações" tipo="secundario" Icone={Settings} aoTocar={() => void Linking.openSettings()} />
        </Alerta>
      ) : null}
      {foto.atual && comBotoesDaFoto ? (
        <Botao rotulo="Ajustar foto" rotuloAcessivel="Ajustar a foto do cartão" tipo="secundario" Icone={Crop} cheio desabilitado={ocupado} aoTocar={foto.ajustar} />
      ) : null}
      {/* shortcut: sem App ID da Meta, Stories abre o compartilhamento do sistema (exportarCartao); trocar quando houver o App ID. */}
      {comCompartilhar
        ? <Botao rotulo="Compartilhar nos Stories" Icone={CircleFadingPlus} cheio desabilitado={semImagem} carregando={saindo === 'stories'} aoTocar={() => void sair('stories')} />
        : <Botao rotulo="Baixar imagem" Icone={Download} cheio desabilitado={semImagem} carregando={saindo === 'baixar'} aoTocar={() => void sair('baixar')} />}
      {daGrade.length ? (
        <View style={estilos.grade}>
          {daGrade.flatMap((_, i) => (i % 2 ? [] : [<View key={i} style={umaColuna ? estilos.grade : estilos.linhaDeDois}>{daGrade.slice(i, i + 2)}</View>]))}
          {aviso ? <Texto variante="pequeno">{aviso}</Texto> : null}
        </View>
      ) : null}
      <ListaComIcones itens={notas} compacta />
    </>
  );

  return (
    <Cartao titulo="Compartilhar">
      <View onLayout={medir} style={lado ? estilos.lado : estilos.pilha}>
        <View style={lado ? [estilos.mesa, { backgroundColor: cores.superficie2 }] : null}>{previa}</View>
        <View style={lado ? estilos.controles : estilos.pilha}>{controles}</View>
      </View>
      {deOndeVemAFoto ? (
        <FolhaDeAcoes titulo="Minha foto" aoFechar={() => setDeOndeVemAFoto(false)} acoes={[
          { rotulo: 'Escolher da galeria', Icone: ImagePlus, aoTocar: depoisDaFolha('galeria') },
          { rotulo: 'Tirar foto', Icone: Camera, aoTocar: depoisDaFolha('camera') },
        ]} />
      ) : null}
      <FolhaAjustarFoto
        emAndamento={foto.emAjuste}
        rotulo={rotulo}
        ocupado={foto.ocupado === 'ajuste'}
        erro={foto.erro}
        quadroFixo={quadroDaFoto}
        inicioDosTextos={inicioDosTextos}
        aoUsar={(tamanho, enquadramento, cobertura) => {
          void foto.usar(tamanho, enquadramento, cobertura, quadroDaFoto).then((mudou) => {
            if (mudou) aoMudarFundo('foto');
          });
        }}
        aoTrocar={() => undefined}
        aoFechar={foto.fecharAjuste}
      />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  lado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  // 533 do Stories (300 de largura), os pontos (44), o nome do fundo e o recuo: trocar o formato não mexe na altura do bloco.
  mesa: { flex: 1, minWidth: 0, minHeight: 650, alignItems: 'center', justifyContent: 'center', padding: espaco(2), borderRadius: RAIO },
  controles: { width: LARGURA_DOS_CONTROLES, gap: espaco(2) },
  grade: { gap: VAO_DA_GRADE },
  sozinha: { alignSelf: 'center' },
  espera: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderRadius: RAIO },
  inteira: { alignSelf: 'stretch' },
  linhaDeDois: { flexDirection: 'row', gap: VAO_DA_GRADE },
  // Colunas iguais: a base 0 divide a linha ao meio, qualquer que seja o rótulo; o `stretch` dá a mesma altura na linha.
  celula: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, alignSelf: 'stretch' },
});

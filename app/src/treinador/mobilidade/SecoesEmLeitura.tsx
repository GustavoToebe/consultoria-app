import { ClipboardList, ExternalLink, Eye } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LARGURA_DA_PREVIA_AO_VIVO, LARGURA_DO_INDICE_COM_RESUMO, previaAoVivoNaLinha, secaoEmEdicao } from '../../dominio/colunasDaMobilidade';
import { LARGURA_DO_INDICE_DO_EDITOR, LARGURA_DO_RESUMO_DO_TREINO } from '../../dominio/colunasDoEditor';
import { type ConteudoMobilidade, estadoDoVideo, type ItemMobilidade, mobilidadeSemItens, resumoDaSecao, type SecaoMobilidade } from '../../dominio/mobilidade';
import { metaDaSecao, nomeDoItem, tituloDaSecao } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Vazio } from '../../ui/Estados';
import { IndiceDeSecoes } from '../../ui/IndiceDeSecoes';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { Texto } from '../../ui/Texto';
import { LinhaComPrevia, useDuasColunas, useTresColunas } from '../plano/ColunasDoEditor';
import { TituloComContagens } from '../plano/SeloContagem';
import { PainelRecolhivel, usePainelRecolhivel } from '../plano/PainelRecolhivel';
import { mostrarAbaixoDaBarra, useFixoAbaixoDaBarra } from '../plano/TelaDoEditor';
import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { PreviaAoVivoDaMobilidade, PreviaDaMobilidade } from './PreviaDaMobilidade';
import { contagensDaMobilidade, ResumoDaMobilidade } from './ResumoDaMobilidade';
import { ColunaRecolhivel, PAINEL_DA_PREVIA, PAINEL_DO_RESUMO, ROLA_POR_DENTRO } from './SecoesDeMobilidade';

/** Abaixo desta largura da lista os itens viram texto corrido (a régua do editor, `ItensDaSecao`). */
const LARGURA_DA_TABELA = 540;
const LARGURA_DO_NUMERO = 28;
const RAIO_DA_LINHA = 12;

const idDaSecao = (uid: string) => `secao-${uid}`;

/**
 * As seções e os itens da mobilidade só para ler (Frente 4, passo 5): o arranjo do editor (`SecoesDeMobilidade`) sem nenhum
 * controle de escrita. Em duas colunas, o índice "Nesta página" escolhe a seção, que abre no meio, e da faixa larga em diante
 * o Resumo fica à direita (recolhível, a mesma chave do editor); na ultralarga o índice e o Resumo se empilham à esquerda e
 * a direita mostra a prévia do aluno ao vivo. Abaixo das três colunas o Resumo é a faixa compacta no topo; no celular, as
 * seções empilhadas. Os itens são linhas fixas (nº, nome, prescrição, vídeo e a observação embaixo), sem abrir nem mover.
 * Sem pendências nem "Corrigir": isso é do editor, onde se corrige. "Ver como o aluno vê" fica na faixa do Resumo ou, com a
 * 3ª coluna, na linha de "Seções".
 */
export function SecoesEmLeitura({ conteudo: mob, situacao }: {
  conteudo: ConteudoMobilidade;
  /** No Resumo: "Publicado v1 · sem alterações" (o plano do aluno passa; o modelo não tem versão). */
  situacao?: string;
}) {
  const duas = useDuasColunas();
  const tres = useTresColunas();
  const fixo = useFixoAbaixoDaBarra();
  // Sem faixa vazia: as colunas que grudam vão no máximo até a altura da seção (ou da janela) e rolam por dentro.
  const [alturaDaSecao, setAlturaDaSecao] = useState<number | null>(null);
  const teto = fixo && typeof fixo.maxHeight === 'number' && alturaDaSecao ? { maxHeight: Math.min(fixo.maxHeight, alturaDaSecao) } : null;
  const colunaQueRola = [fixo, fixo ? ROLA_POR_DENTRO : null, teto];
  const [larguraDaLinha, setLarguraDaLinha] = useState<number | null>(null);
  const aoVivo = previaAoVivoNaLinha(larguraDaLinha, tres);
  const [escolhidaUid, setEscolhidaUid] = useState<string | null>(null);
  const [verComoAluno, setVerComoAluno] = useState(false);
  const escolhida = secaoEmEdicao(mob.secoes, escolhidaUid);
  const colunas = duas && !!escolhida && !mobilidadeSemItens(mob);
  // Recolhido, o painel da direita não fica num trilho (deixava um vão vazio ao lado da seção na tela alta, como no treino em
  // leitura): o botão de expandir vai para a linha de "Seções" e a seção usa a largura toda.
  const painelDoResumo = usePainelRecolhivel(PAINEL_DO_RESUMO, colunas && tres && !aoVivo);
  const painelDaPrevia = usePainelRecolhivel(PAINEL_DA_PREVIA, colunas && aoVivo);
  const recolhido = painelDoResumo.ativo && painelDoResumo.recolhido ? { painel: painelDoResumo, nome: 'resumo' }
    : painelDaPrevia.ativo && painelDaPrevia.recolhido ? { painel: painelDaPrevia, nome: 'prévia do aluno' } : null;
  if (mobilidadeSemItens(mob)) return <Vazio titulo="Sem itens" texto="Ainda não há seções nem itens de mobilidade. Quem pode editar monta pelo editor." />;

  const escolher = (i: number) => {
    const sec = mob.secoes[i];
    if (!sec) return;
    setEscolhidaUid(sec.uid);
    // Com o índice grudado e a página rolada, o topo da seção nova ficaria acima da janela.
    if (Platform.OS === 'web') setTimeout(() => mostrarAbaixoDaBarra(idDaSecao(sec.uid)), ESPERA_DA_SELECAO);
  };
  const indice = (style: StyleProp<ViewStyle>) => (
    <IndiceDeSecoes key="indice" itens={mob.secoes.map((s, i) => ({ chave: s.uid, numero: i + 1, titulo: tituloDaSecao(s, i), meta: resumoDaSecao(s) }))}
      atual={escolhida ? mob.secoes.indexOf(escolhida) : 0} aoEscolher={escolher} aria="Índice da mobilidade" testID="indice-da-mobilidade" style={style} />
  );
  // "Ver como o aluno vê": na faixa compacta do Resumo; com a 3ª coluna, na linha de "Seções", porque a coluna do Resumo vai
  // só até a altura da seção (sem faixa vazia) e, com uma seção curta, o botão no fim dela ficava escondido na rolagem interna.
  // Na ultralarga a prévia já está ao vivo ao lado, sem botão.
  const verNoTitulo = tres && colunas && !aoVivo;
  const ver = () => setVerComoAluno(true);
  const resumo = (compacto: boolean) => (
    <ResumoDaMobilidade conteudo={mob} situacao={situacao} compacto={compacto} aoVerComoAluno={compacto ? ver : undefined} />
  );
  const titulo = (
    <View testID="titulo-das-secoes" style={estilos.titulo}>
      <TituloComContagens titulo="Seções" contagens={contagensDaMobilidade(mob.secoes.length, mob.secoes.reduce((n, s) => n + s.itens.length, 0))} />
      {verNoTitulo || recolhido ? (
        <View style={estilos.acoesDoTitulo}>
          {verNoTitulo ? <Botao rotulo="Ver como o aluno vê" tipo="secundario" Icone={Eye} aoTocar={ver} /> : null}
          {recolhido ? <PainelRecolhivel painel={recolhido.painel} nome={recolhido.nome} lado="direita" trilho={(expandir) => expandir}>{null}</PainelRecolhivel> : null}
        </View>
      ) : null}
    </View>
  );

  return <>
    {tres && colunas ? null : <Cartao faixa titulo="Resumo">{resumo(true)}</Cartao>}
    {colunas && escolhida ? (
      <LinhaComPrevia onLayout={(e) => setLarguraDaLinha(e.nativeEvent.layout.width)}>
        {aoVivo ? (
          <View key="indice" style={[estilos.indiceComResumo, colunaQueRola]} testID="coluna-indice-e-resumo">
            {indice(estilos.indiceNaColuna)}
            <Cartao faixa titulo="Resumo">{resumo(false)}</Cartao>
          </View>
        ) : indice([estilos.indice, fixo, teto])}
        <View key="secao" style={estilos.secao} onLayout={(e) => setAlturaDaSecao(Math.round(e.nativeEvent.layout.height))}>
          {titulo}
          <SecaoEmLeitura secao={escolhida} posicao={mob.secoes.indexOf(escolhida)} total={mob.secoes.length} />
        </View>
        {aoVivo && !painelDaPrevia.recolhido ? (
          <ColunaRecolhivel key="direita" chave={PAINEL_DA_PREVIA} nome="prévia do aluno" Icone={Eye} recolhida={fixo}
            style={[estilos.colunaDaPrevia, colunaQueRola]} testID="coluna-previa-mobilidade">
            {(recolher) => <PreviaAoVivoDaMobilidade conteudo={mob} acao={recolher} />}
          </ColunaRecolhivel>
        ) : tres && !aoVivo && !painelDoResumo.recolhido ? (
          <ColunaRecolhivel key="direita" chave={PAINEL_DO_RESUMO} nome="resumo" Icone={ClipboardList} recolhida={fixo}
            style={[estilos.colunaDoResumo, colunaQueRola]} testID="coluna-resumo-mobilidade">
            {(recolher) => <Cartao faixa titulo="Resumo" acoes={recolher}>{resumo(false)}</Cartao>}
          </ColunaRecolhivel>
        ) : null}
      </LinhaComPrevia>
    ) : <>
      {titulo}
      {mob.secoes.map((s, i) => <SecaoEmLeitura key={s.uid} secao={s} posicao={i} total={mob.secoes.length} />)}
    </>}
    {verComoAluno && !(aoVivo && colunas) ? <PreviaDaMobilidade conteudo={mob} aoFechar={() => setVerComoAluno(false)} /> : null}
  </>;
}

/** O cartão da seção do editor (cabeçalho na faixa `superficie3`), com o título como texto e os itens em linhas fixas. */
function SecaoEmLeitura({ secao: sec, posicao, total }: { secao: SecaoMobilidade; posicao: number; total: number }) {
  const { cores, bordas } = useTema();
  return (
    <View nativeID={idDaSecao(sec.uid)}>
      <Cartao cabecalho={
        <View style={[estilos.cabecalho, { backgroundColor: cores.superficie3, borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco }]}>
          <Texto variante="pequeno" numerico>{`Seção ${posicao + 1} de ${total} · ${metaDaSecao(sec)}`}</Texto>
          <Texto variante="bloco" nivel={3}>{tituloDaSecao(sec, posicao)}</Texto>
        </View>
      }>
        {sec.itens.length ? <ItensEmLeitura secao={sec} /> : <Texto variante="suave">Seção sem item.</Texto>}
      </Cartao>
    </View>
  );
}

/** Os itens como as linhas fechadas do editor: "#", "Nome", "Prescrição" e "Vídeo"; estreita (390), texto corrido. */
function ItensEmLeitura({ secao }: { secao: SecaoMobilidade }) {
  const [largura, setLargura] = useState<number | null>(null);
  const empilhado = largura !== null && largura < LARGURA_DA_TABELA;
  return (
    <View style={estilos.lista} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {empilhado ? null : (
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.colunas, estilos.recuo]}>
          <View style={estilos.colunaDoNumero}><Texto variante="rotulo">#</Texto></View>
          <Texto variante="rotulo" style={estilos.colunaDoNome}>Nome</Texto>
          <Texto variante="rotulo" style={estilos.colunaDaPrescricao}>Prescrição</Texto>
          <Texto variante="rotulo" style={estilos.colunaDoVideo}>Vídeo</Texto>
        </View>
      )}
      <View role="list" aria-label={`Itens de ${secao.titulo.trim() || 'seção'}`} style={estilos.linhas}>
        {secao.itens.map((it, i) => <ItemEmLeitura key={it.uid} item={it} posicao={i} empilhado={empilhado} />)}
      </View>
    </View>
  );
}

function ItemEmLeitura({ item: it, posicao, empilhado }: { item: ItemMobilidade; posicao: number; empilhado: boolean }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const nome = nomeDoItem(it, posicao);
  const estado = estadoDoVideo(it.videoUrl);
  // "Abrir vídeo" sai do app sem token nem cookie, como na tela do aluno; link inválido do rascunho fica dito em texto.
  const video = estado === 'valido' ? (
    <Botao tipo="fantasma" tamanho="pequeno" rotulo="Abrir vídeo" rotuloAcessivel={`Abrir vídeo: ${nome}`} Icone={ExternalLink}
      aoTocar={() => void abrirLinkExterno(it.videoUrl.trim()).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); })} />
  ) : <Texto variante="suave">{estado === 'invalido' ? 'Link inválido' : '—'}</Texto>;
  const textoDoNome = <Texto style={[estilos.forte, it.nome.trim() ? null : { color: cores.textoSuave }]}>{it.nome.trim() || 'Sem nome'}</Texto>;
  const prescricao = <Texto numerico cor="suave">{it.prescricao.trim() || '—'}</Texto>;
  const observacao = it.observacao.trim() ? <Texto variante="pequeno" style={estilos.observacao}>{it.observacao.trim()}</Texto> : null;
  return (
    <View role="listitem" style={[estilos.linha, { backgroundColor: cores.superficie2 }]}>
      {empilhado ? (
        <View style={estilos.colunas}>
          <View style={estilos.colunaDoNumero}><NumeroInvertido numero={posicao + 1} invertido={false} /></View>
          <View style={estilos.empilhado}>
            {textoDoNome}{prescricao}{observacao}
            {estado === 'vazio' ? null : <View style={estilos.videoEmpilhado}>{video}</View>}
          </View>
        </View>
      ) : <>
        <View style={estilos.colunas}>
          <View style={estilos.colunaDoNumero}><NumeroInvertido numero={posicao + 1} invertido={false} /></View>
          <View style={estilos.colunaDoNome}>{textoDoNome}</View>
          <View style={estilos.colunaDaPrescricao}>{prescricao}</View>
          <View style={estilos.colunaDoVideo}>{video}</View>
        </View>
        {observacao ? <View style={estilos.observacaoNaTabela}>{observacao}</View> : null}
      </>}
    </View>
  );
}

const estilos = StyleSheet.create({
  indice: { width: LARGURA_DO_INDICE_DO_EDITOR },
  indiceComResumo: { width: LARGURA_DO_INDICE_COM_RESUMO, flexShrink: 0, alignSelf: 'flex-start', gap: espaco(3) },
  indiceNaColuna: { width: '100%' },
  colunaDaPrevia: { width: LARGURA_DA_PREVIA_AO_VIVO, flexShrink: 0, alignSelf: 'flex-start' },
  colunaDoResumo: { width: LARGURA_DO_RESUMO_DO_TREINO, flexShrink: 0, alignSelf: 'flex-start' },
  // A seção fica com o resto da linha, com o título "Seções" junto do cartão (o `listaNoEditor` do editor).
  secao: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  acoesDoTitulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginLeft: 'auto' },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  cabecalho: { gap: espaco(0.5), paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  lista: { gap: espaco(0.5), width: '100%' },
  linhas: { gap: 6 },
  // A linha fechada do item do editor, sem a borda de edição: o fundo `superficie2` e o alvo de 44 de altura.
  linha: { borderRadius: RAIO_DA_LINHA, minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), gap: 2 },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), width: '100%' },
  recuo: { paddingHorizontal: espaco(1.5) },
  colunaDoNumero: { width: LARGURA_DO_NUMERO, alignItems: 'center' },
  colunaDoNome: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 100 },
  colunaDaPrescricao: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 100 },
  colunaDoVideo: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 56, alignItems: 'flex-start' },
  empilhado: { flex: 1, minWidth: 0, gap: 2 },
  videoEmpilhado: { alignItems: 'flex-start', marginLeft: -espaco(1) },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  // A observação começa na coluna do nome (depois do número e do vão), como um complemento da linha.
  observacaoNaTabela: { paddingLeft: LARGURA_DO_NUMERO + espaco(1.5) },
  observacao: { maxWidth: 640 },
});

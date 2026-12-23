import { CheckCircle2, FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { DatasDaMobilidade } from '../../aluno/DatasDaMobilidade';
import { CartaoDaSecaoDaMobilidade, CartaoDasOrientacoesDaMobilidade } from '../../aluno/PecasDaMobilidade';
import { SeletorPlano } from '../../aluno/SeletorPlano';
import type { ConteudoMobilidadeApi, VersaoDetalhe } from '../../api/tipos';
import { dataCurta, hojeIso } from '../../dominio/formatos';
import { TEXTO_PACOTE_RECUSADO } from '../../dominio/inicioDoAluno';
import { mobilidadeParaExibir, normalizarMobilidade } from '../../dominio/mobilidade';
import { travadoPelaConclusao } from '../../dominio/planoConcluido';
import { contagemDoDia, dataInicialDaMobilidade, datasDaMobilidade, feitosDoDia, textoDaContagem } from '../../dominio/mobilidadeFeita';
import { tituloDoPlano } from '../../dominio/tituloDoPlano';
import { useAluno } from '../../offline/AlunoProvider';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoMobilidade } from '../../pdf/pdfMobilidade';
import { useContatoDoPdf } from '../../aluno/useContatoDoPdf';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { BotaoMarcar } from '../../ui/BotaoMarcar';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { NoPlano } from '../../ui/NoPlano';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Grade } from '../../ui/Grade';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { colunasDaGradeDoAluno } from '../../dominio/telaLargaDoAluno';

/**
 * Mobilidade publicada: nome, prescrição e vídeo, e o aluno marca cada item como feito no dia (sem cronômetro: só feito
 * ou não feito). A marca grava no aparelho na hora e vai para o treinador pela mesma fila das séries, então funciona sem
 * internet. A mobilidade vem do aparelho, que guarda a última vista online. Plano de outra pasta é só consulta.
 */
export default function MobilidadeAluno() {
  const { mobilidade, escolhida, pacote, pacoteRecusado, carregando, erroPacote, tentarDeNovo } = useAluno();
  const versao = mobilidadeParaExibir(mobilidade, escolhida ? { mobilidade: escolhida.planos.mobilidade } : null);
  return (
    <TelaDoAluno bordas={['top']}>
      {(largo) => (<>
      <Cabecalho titulo="Mobilidade" />
      <Texto variante="suave">Mobilidade e alongamentos do seu treinador, com vídeo quando houver.</Texto>
      <SeletorPlano rotulo={null} />
      {!pacote && pacoteRecusado ? <View testID="pacote-recusado"><Alerta tom="atencao" texto={TEXTO_PACOTE_RECUSADO} /></View> : null}
      {!pacote && !pacoteRecusado && carregando ? <Esqueleto texto="Carregando a mobilidade" cartoes={2} /> : null}
      {!pacote && !pacoteRecusado && !carregando && erroPacote ? (
        <MensagemErro texto={`${textoDoErro(erroPacote)} Conecte-se uma vez para baixar a mobilidade; depois ela funciona sem internet.`} erro={erroPacote} tentarDeNovo={() => void tentarDeNovo()} />
      ) : null}
      {versao ? <ConteudoDaMobilidade versao={versao} largo={largo} /> : pacote ? <Vazio titulo="Sem mobilidade" texto={escolhida ? 'Este plano não tem mobilidade publicada.' : 'Seu treinador ainda não publicou a mobilidade.'} /> : null}
      </>)}
    </TelaDoAluno>
  );
}

/**
 * O bloco da mobilidade, usado na aba Treino e no endereço antigo `/aluno/mobilidade`. `largo` (tela larga, 24/11): as seções
 * ganham colunas e o PDF fica do tamanho do texto, em vez de cartões e botão da largura da tela.
 */
export function ConteudoDaMobilidade({ versao, largo = false }: { versao: VersaoDetalhe<ConteudoMobilidadeApi>; largo?: boolean }) {
  const { avisar } = useAviso();
  const { cores, marcaPeca } = useTema();
  const { width } = useWindowDimensions();
  const { temFuncionalidade } = useSessao();
  const contato = useContatoDoPdf();
  const { pacote, mobilidade, escolhida, marcasDeMobilidade, marcarMobilidade } = useAluno();
  const [gerando, setGerando] = useState(false);
  const [dataEscolhida, setDataEscolhida] = useState<string | null>(null);
  const c = versao.conteudo;
  const hoje = hojeIso();
  // Marcar só vale na mobilidade vigente: a de outra pasta, ou uma versão que já foi trocada, é só consulta.
  const vigente = !escolhida && versao.id === mobilidade?.id;
  const noPlano = temFuncionalidade('MOBILIDADE');
  // Pasta concluída que já não é a atual (D6): só os dias até a conclusão, a mesma regra do servidor, também sem internet.
  const pasta = { concluidaEm: vigente ? mobilidade?.pastaConcluidaEm : null, atual: mobilidade?.pastaAtual };
  const todasAsDatas = datasDaMobilidade(versao, hoje);
  const datas = todasAsDatas.filter((d) => !travadoPelaConclusao(d, pasta));
  const data = dataEscolhida && datas.includes(dataEscolhida) ? dataEscolhida : dataInicialDaMobilidade(datas, hoje);
  const podeMarcar = vigente && noPlano && data !== null;
  const feitos = data ? feitosDoDia(marcasDeMobilidade, versao.id, data) : new Set<string>();
  // Marcados pelo toque nesta abertura e neste dia (regra de 11/11, D9): outro dia, outra versão ou sair da tela zeram.
  // Vem do toque, não da passagem de não feito a feito: a marca que chega do servidor depois não é "agora".
  const chaveDoDia = `${versao.id}|${data}`;
  const [tocados, setTocados] = useState<{ chave: string; uids: ReadonlySet<string> }>({ chave: chaveDoDia, uids: new Set() });
  // Trocou de dia (ou de versão): esquece já no render, como o `useMarcadoAgora`; voltar ao dia não traz o verde de volta.
  if (tocados.chave !== chaveDoDia) setTocados({ chave: chaveDoDia, uids: new Set() });
  const marcadosAgora = tocados.chave === chaveDoDia ? tocados.uids : new Set<string>();
  const contagem = contagemDoDia(c, feitos);
  const pdf = async () => {
    if (!pacote) return;
    setGerando(true);
    try {
      const marca = pacote.pacote.marca;
      await imprimir(
        documentoMobilidade({
          marca,
          logoDataUri: await logoComoDataUri(marca),
          aluno: pacote.pacote.aluno.nome,
          titulo: versao.titulo,
          versao: versao.numero,
          conteudo: normalizarMobilidade(c),
          rodapePdf: null,
          emitidoEm: new Date(),
          contato,
        }),
      );
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGerando(false);
    }
  };
  const abrirVideo = (url: string) => {
    // Abre fora do app (navegador ou app do YouTube), sem token nem cookie; só link https seguro.
    void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  };
  // O cartão da seção é o mesmo da prévia ao vivo e da leitura do treinador (`aluno/PecasDaMobilidade`); só aqui ele recebe
  // os feitos do dia e o ✓. O ✓ é o `BotaoMarcar` da série com etapas do treino (D9, 04/12): vazio sem ✓, neutro no que
  // já estava feito e verde só no marcado agora (`marcadosAgora`). O `MarcarSerie` não serve aqui: o estado "pronta" dele
  // é a caixa cheia com ✓, que lê como feito. O que se grava ao marcar não mudou.
  const secoes = c.secoes.map((secao) => (
    <CartaoDaSecaoDaMobilidade key={secao.uid} secao={secao} aoVerVideo={abrirVideo}
      feitos={podeMarcar ? feitos : undefined}
      marcadosAgora={marcadosAgora}
      marcar={podeMarcar && data ? (item, completaOBloco) => {
        const feito = feitos.has(item.uid);
        return (
          <BotaoMarcar
            feito={feito}
            agora={feito && marcadosAgora.has(item.uid)}
            ultimaDoExercicio={completaOBloco}
            rotulo={`${item.nome}: ${feito ? 'feito' : 'não feito'} em ${data === hoje ? 'hoje' : dataCurta(data)}`}
            aoTocar={() => {
              const uids = new Set(marcadosAgora);
              if (feito) uids.delete(item.uid); else uids.add(item.uid);
              setTocados({ chave: chaveDoDia, uids });
              void marcarMobilidade({ planoVersaoId: versao.id, secaoUid: secao.uid, itemUid: item.uid, data, feito: !feito });
            }}
          />
        );
      } : undefined} />
  ));
  const textoDoDia = data ? textoDaContagem(contagem, data === hoje, dataCurta(data)) : '';
  const diaFeito = contagem.total > 0 && contagem.feitos === contagem.total;
  const cartaoDoDia = (
    // O plano em uso e o dia que se marca num cartão só, no topo, como o cartão do dia do treino: a contagem com a barra
    // e os dias embaixo.
    <Cartao titulo={tituloDoPlano(versao.titulo, 'mobilidade', pacote?.pacote.aluno.nome)} descricao={versao.inicio && versao.fim ? `${dataCurta(versao.inicio)} a ${dataCurta(versao.fim)}` : undefined}>
      {podeMarcar && data ? (
        <>
          <View style={estilos.progresso}>
            <View style={estilos.linhaDaContagem}>
              <Texto numerico style={estilos.contagem} accessibilityLiveRegion="polite">{textoDoDia}</Texto>
              {diaFeito ? <Selo texto="Concluído" tipo="sucesso" Icone={CheckCircle2} /> : null}
            </View>
            <BarraProgresso feitas={contagem.feitos} total={contagem.total} cor={marcaPeca} trilho={cores.superficie3}
              rotulo="Mobilidade feita no dia" valorEmTexto={textoDoDia} />
          </View>
          <DatasDaMobilidade
            datas={datas}
            hoje={hoje}
            atual={data}
            comAlgoFeito={(d) => feitosDoDia(marcasDeMobilidade, versao.id, d).size > 0}
            aoAbrir={setDataEscolhida}
          />
        </>
      ) : (
        <Texto variante="suave" cor={cores.textoSuave}>{semMarcar(vigente, noPlano, datas.length > 0, todasAsDatas.length > 0)}</Texto>
      )}
    </Cartao>
  );
  const orientacoes = <CartaoDasOrientacoesDaMobilidade texto={c.orientacoes} />;
  return (
    <>
      {/* Lado a lado quando cabem duas colunas de cartão do aluno (sem faixa vazia no PC); no celular, um embaixo do outro. */}
      {c.orientacoes?.trim() ? (
        <Grade gap={espaco(2)} alinhar="inicio" colunas={(l) => Math.min(2, colunasDaGradeDoAluno(l, 2, espaco(2)))}>
          {cartaoDoDia}
          {orientacoes}
        </Grade>
      ) : cartaoDoDia}
      {/* A grade decide as colunas pela própria largura (1 no celular): a mobilidade embaixo da aba Treino sem treino, no PC,
          também ganha colunas em vez de linhas com o ✓ a 1500 px do nome. */}
      <Grade gap={espaco(2)} alinhar="inicio" colunas={(l) => Math.min(Math.max(c.secoes.length, 1), colunasDaGradeDoAluno(l, c.secoes.length, espaco(2)))}>{secoes}</Grade>
      <NoPlano funcionalidade="PDF"><Botao rotulo="Baixar PDF da mobilidade" tipo="secundario" cheio={!largo && width < LARGURA_MENU_LATERAL} Icone={FileDown} carregando={gerando} aoTocar={() => void pdf()} /></NoPlano>
    </>
  );
}

/** Por que a tela não oferece marcar (o aluno vê o conteúdo, mas sem os botões). */
function semMarcar(vigente: boolean, noPlano: boolean, temDatas: boolean, tinhaDatas: boolean): string {
  if (!vigente) return 'Este plano é só para consulta: marcar como feito vale na mobilidade em uso.';
  if (!noPlano) return 'A marcação da mobilidade não está disponível agora: dá para ver, mas não para marcar como feito. Fale com o seu treinador.';
  if (!temDatas && tinhaDatas) return 'Esta pasta foi concluída: dá para ver, mas não para marcar como feito.';
  if (!temDatas) return 'Fora do período desta mobilidade: não há dia para marcar.';
  return '';
}

const estilos = StyleSheet.create({
  progresso: { gap: espaco(1.25) },
  linhaDaContagem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  contagem: { fontFamily: fontes.semi, fontSize: 16 },
});

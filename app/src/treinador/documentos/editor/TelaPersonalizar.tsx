import { router, useLocalSearchParams } from 'expo-router';
import { FlaskConical, Lock, Monitor, RotateCcw, Save, ScrollText } from 'lucide-react-native';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../../../api/cliente';
import { alterarDocumentosPdf, consultoria } from '../../../api/rotas';
import { coresDoDestaque, eDoModelo, resolver, restaurar, trocarModelo, type ConfigPdf, type ModeloPdf } from '../../../dominio/configuracaoPdf';
import { areaDePreviaDaLinha, arranjoDoEditor, colunasDoEditorDoPdf, configDaMarca, eDocumento, estadoDaBarra, mensagemDoErroDeCampo, mesmaConfig, modeloDoEndereco, nomeDoModelo, rascunhoDepoisDeSalvar, VAO_DO_EDITOR, type GrupoDoEditor, type ZoomDaFolha } from '../../../dominio/editorDoPdf';
import { MOTIVO_FORA_DO_PLANO } from '../../../dominio/funcionalidadesDoPlano';
import { escolherNaPrevia, ESCOLHIDOS_PADRAO, mostrarNaPrevia, previasDaLargura } from '../../../dominio/previasDaLargura';
import { DOCUMENTOS_DO_PDF, NOME_DO_DOCUMENTO, type DocumentoDoPdf } from '../../../dominio/secoesDoPdf';
import { EXEMPLO_DO_DOCUMENTO } from '../../../pdf/exemplos';
import { logoComoDataUri } from '../../../pdf/logo';
import { contatoDaEquipe } from '../../../pdf/secoes';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_FORMULARIO, LARGURA_MAXIMA } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { Cabecalho } from '../../../ui/Cabecalho';
import { EscolhaSuspensa } from '../../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { useGuardaDeSaida } from '../../../ui/GuardaDeSaida';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { ListaComIcones } from '../../../ui/ListaComIcones';
import { Tela } from '../../../ui/Tela';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { useFaixaDeLargura } from '../../../ui/useFaixaDeLargura';
import { BarraDoEditor } from '../../plano/BarraDoEditor';
import { FixoAbaixoDaBarra, TelaDoEditor } from '../../plano/TelaDoEditor';
import { PainelDeOpcoes } from './PainelDeOpcoes';
import { PreviaNaMesa, VAO_ENTRE_AS_PREVIAS } from './PreviaNaMesa';

const TITULO = 'Personalizar documentos';
const DESCRICAO = 'Ajuste o estilo, o rodapé e as seções de cada documento e confira na prévia com dados de exemplo. Nada muda nos PDFs até você salvar.';
const GALERIA = '/treinador/documentos';
const TRILHA = [{ rotulo: 'Documentos (PDF)', href: GALERIA }, { rotulo: 'Personalizar' }] as const;
const DO_DOCUMENTO: Record<DocumentoDoPdf, string> = {
  treino: 'do treino', dieta: 'da dieta', mobilidade: 'da mobilidade', listaDeCompras: 'da lista de compras', cargas: 'do relatório de cargas', avaliacaoFisica: 'da avaliação física',
};
const DOCUMENTOS = DOCUMENTOS_DO_PDF.map((valor) => ({ valor, rotulo: NOME_DO_DOCUMENTO[valor] }));

/**
 * Editor dos PDFs (`/treinador/documentos/personalizar`; D-F1 a D-F8 de `docs/planos/documentos-pdf-motor.md`). A guarda
 * da rota exige administrador com MARCA_ALTERAR; o plano sem PDF é conferido aqui, como na galeria.
 */
export function TelaPersonalizar() {
  const { temFuncionalidade } = useSessao();
  if (!temFuncionalidade('PDF')) {
    return (
      <Tela>
        <Vazio Icone={Lock} nivel={1} titulo={MOTIVO_FORA_DO_PLANO} texto="Os documentos em PDF não fazem parte do plano da sua consultoria."
          acao={{ rotulo: 'Voltar às configurações', aoTocar: () => router.replace('/treinador/configuracoes') }} />
      </Tela>
    );
  }
  return <Personalizar />;
}

function voltarAosModelos() {
  if (router.canGoBack()) router.back();
  else router.replace(GALERIA);
}

/**
 * Dono do estado: a base gravada (a consultoria lida), o rascunho e o modelo pedido pela galeria. Nada grava antes do
 * "Salvar" (D-F3). O arranjo vem da ÁREA de conteúdo medida aqui, por fora do recuo da `TelaDoEditor` (orientações 3.2):
 * abaixo de 1024 só se confirma o modelo pedido (D24). Nada é desenhado antes da primeira medida: o PC não pisca o painel
 * de confirmação do celular. Em colunas, a largura da linha se reparte por `colunasDoEditorDoPdf` (08/12, "sem faixa vazia"):
 * a área de prévia para onde as folhas param de crescer e o painel fica com o resto.
 */
function Personalizar() {
  const { atualizarMarca } = useSessao();
  const { avisar } = useAviso();
  const { dados, erro, carregando, recarregar, definir: definirDados } = useCarregar('consultoria', () => consultoria());
  const { largura: area, aoMedir } = useFaixaDeLargura();
  // `?modelo=` da galeria: lido na chegada e tirado do endereço (o voltar não reabre a escolha; regra de Voltar do AGENTS).
  const { modelo: noEndereco } = useLocalSearchParams<{ modelo?: string }>();
  const [pedido, setPedido] = useState<ModeloPdf | null>(() => modeloDoEndereco(noEndereco));
  useEffect(() => {
    if (noEndereco !== undefined) router.setParams({ modelo: undefined });
  }, [noEndereco]);
  const [rascunho, setRascunho] = useState<ConfigPdf | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroAoSalvar, setErroAoSalvar] = useState<string | null>(null);
  const [conflito, setConflito] = useState(false);
  // "Modelo" chega aberto, com a grade das miniaturas; os outros grupos, recolhidos com o resumo (28/11).
  const [aberto, setAberto] = useState<GrupoDoEditor | null>('modelo');
  // O documento de cada coluna, da esquerda para a direita; a que não cabe agora guarda o dela.
  const [escolhidos, setEscolhidos] = useState(ESCOLHIDOS_PADRAO);
  // A largura da área de prévia decide quantas prévias (`previasDaLargura`), não a janela nem a área de conteúdo. Empilhado,
  // é a medida da própria área; em colunas, o que a linha oferece (`areaDePreviaDaLinha`): a área medida já vem repartida.
  const { largura: areaMedidaDasPrevias, aoMedir: aoMedirAsPrevias } = useFaixaDeLargura();
  // A linha das colunas (o conteúdo, sem o recuo da tela): reparte a largura entre o painel e as prévias (`colunasDoEditorDoPdf`).
  const { largura: linha, aoMedir: aoMedirALinha } = useFaixaDeLargura();
  const [zoom, setZoom] = useState<ZoomDaFolha>('AJUSTAR');
  const [logo, setLogo] = useState<string | null>(null);
  // Uma data por visita: a prévia não muda sozinha a cada opção.
  const [emitidoEm] = useState(() => new Date());

  const marca = dados?.marca;
  const janela = useWindowDimensions().width;
  // Só o tipo do arranjo importa aqui (compacto, empilhado ou colunas); quantas prévias vem da área delas, medida abaixo.
  const arranjo = area > 0 ? arranjoDoEditor(area, janela) : null;
  const editor = !!arranjo && arranjo.tipo !== 'compacto';
  const salvo = marca ? configDaMarca(marca) : null;
  // Modelo pedido igual ao gravado abre o gravado (com as personalizações): reabrir não apaga nada.
  const doPedido = pedido && salvo && pedido !== salvo.modelo ? trocarModelo(pedido, salvo.sobrescritas) : null;
  const atual = rascunho ?? doPedido ?? salvo;
  // Digitar no rodapé e no texto livre não espera as folhas se refazerem: a prévia vem logo atrás (D-F7).
  const naPrevia = useDeferredValue(atual);
  // Na tela pequena não se edita: o modelo pedido só é confirmado no painel, e o Cancelar não pode cair no "Sair sem salvar?".
  const pendente = editor && !!atual && !!salvo && !mesmaConfig(atual, salvo);
  useGuardaDeSaida(pendente);

  // A logo vem à parte e não segura a prévia: sem ela (ou sem internet), o cabeçalho mostra o nome da consultoria.
  useEffect(() => {
    if (!marca) return;
    let vivo = true;
    logoComoDataUri(marca).then((l) => vivo && setLogo(l), () => undefined);
    return () => {
      vivo = false;
    };
  }, [marca]);

  // O que a tela tem agora: o `.then` do salvar roda depois de o `rascunho` do fechamento ficar velho.
  const rascunhoAtual = useRef(rascunho);
  useEffect(() => { rascunhoAtual.current = rascunho; }, [rascunho]);
  const mudar = (proxima: ConfigPdf) => {
    rascunhoAtual.current = proxima;
    setRascunho(proxima);
    setErroAoSalvar(null);
  };
  const botaoSalvar = useRef<View>(null);
  // Trocar de modelo e restaurar avisam com "Desfazer" no aviso (27/11, sem faixa na tela). O Desfazer só volta se nada
  // mudou depois (outra opção, ou o salvar): senão apagaria o que veio depois dele.
  const comDesfazer = (proxima: ConfigPdf, rotulo: string, focarSalvar: boolean) => {
    if (!atual || mesmaConfig(proxima, atual)) return;
    const anterior = atual;
    mudar(proxima);
    avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => { if (rascunhoAtual.current === proxima) mudar(anterior); } });
    // O "Restaurar" fica apagado depois do toque e o foco do teclado cairia no corpo da página: vai para o Salvar.
    if (focarSalvar) requestAnimationFrame(() => botaoSalvar.current?.focus());
  };

  const gravar = (alvo: ConfigPdf, depois?: () => void) => {
    if (!dados || salvando) return;
    setSalvando(true);
    setErroAoSalvar(null);
    alterarDocumentosPdf({ modelo: alvo.modelo, opcoes: alvo.sobrescritas, versao: dados.versao })
      .then((c) => {
        atualizarMarca(c.marca);
        definirDados(c);
        // Mexeu nas opções com o salvar em voo: o rascunho (e o desfazer) ficam; só some o que foi mesmo gravado.
        const mantido = rascunhoDepoisDeSalvar(rascunhoAtual.current, alvo);
        setRascunho(mantido);
        setPedido(null);
        avisar(`Documentos salvos no modelo ${nomeDoModelo(alvo.modelo)}. Os próximos PDFs já saem assim.`, 'sucesso');
        depois?.();
      })
      .catch((e: unknown) => {
        if (e instanceof ErroApi && e.codigo === 'CONFLITO_EDICAO') setConflito(true);
        else if (e instanceof ErroApi && e.codigo === 'DOCUMENTOS_PDF_INVALIDOS') setErroAoSalvar(mensagemDoErroDeCampo(e.campos, e.message));
        else setErroAoSalvar(textoDoErro(e));
      })
      .finally(() => setSalvando(false));
  };
  const recarregarDepoisDoConflito = () => {
    setConflito(false);
    setRascunho(null);
    setErroAoSalvar(null);
    recarregar();
  };
  const painelDoConflito = (
    <PainelConfirmacao visivel={conflito} titulo="Os documentos foram alterados em outro lugar"
      mensagem="Outra pessoa ou outra aba salvou os documentos depois que você abriu esta tela. Recarregue para ver a versão atual; o que você mudou aqui e ainda não salvou será perdido."
      rotuloConfirmar="Recarregar" rotuloCancelar="Fechar" aoConfirmar={recarregarDepoisDoConflito} aoCancelar={() => setConflito(false)} />
  );

  let corpo;
  if (!arranjo) corpo = null;
  else if (!dados || !marca || !atual || !salvo || !naPrevia) {
    corpo = (
      <Tela bordas={['top']} largura={LARGURA_FORMULARIO}>
        <Cabecalho titulo={TITULO} descricao={DESCRICAO} trilha={[...TRILHA]} voltar={GALERIA} />
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : carregando ? <Esqueleto /> : null}
      </Tela>
    );
  } else if (arranjo.tipo === 'compacto') {
    corpo = (
      <Tela bordas={['top']} largura={LARGURA_FORMULARIO}>
        <Cabecalho titulo={TITULO} descricao={DESCRICAO} trilha={[...TRILHA]} voltar={GALERIA} />
        <Vazio Icone={Monitor} nivel={2} titulo="Personalize numa tela maior"
          texto="Cores, cabeçalho, rodapé e seções se ajustam no computador, com a prévia ao lado. Aqui você escolhe o modelo na lista de modelos."
          acao={{ rotulo: 'Ver os modelos', aoTocar: voltarAosModelos }} />
        <ConfirmarModelo pedido={doPedido} salvoPersonalizado={!eDoModelo(salvo)} salvando={salvando} erro={erroAoSalvar}
          aoConfirmar={() => doPedido && gravar(doPedido, voltarAosModelos)} aoCancelar={voltarAosModelos} />
        {painelDoConflito}
      </Tela>
    );
  } else {
    const valores = resolver(atual.modelo, atual.sobrescritas);
    const nome = nomeDoModelo(atual.modelo);
    const contato = contatoDaEquipe(dados);
    const barra = estadoDaBarra(atual, salvo, { salvando, erro: !!erroAoSalvar });
    const config = { ...marca, temaPdf: naPrevia.modelo, opcoesPdf: naPrevia.sobrescritas };
    const areaDasPrevias = arranjo.tipo === 'colunas' ? areaDePreviaDaLinha(linha) : areaMedidaDasPrevias;
    const documentos = previasDaLargura(areaDasPrevias, escolhidos);
    const previas = (
      <View style={estilos.previas} onLayout={aoMedirAsPrevias}>
        {/* Fora do modo compacto a área das prévias é larga: as duas ideias lado a lado. */}
        <ListaComIcones colunas={2} itens={[
          { icone: FlaskConical, texto: 'Dados de exemplo, nenhum é real.' },
          { icone: ScrollText, texto: 'A folha é contínua: as quebras de página só aparecem no PDF.' },
        ]} />
        {/* Nada antes da primeira medida: o PC não pisca uma prévia só antes de abrir as três. */}
        {areaDasPrevias > 0 ? (
          <View style={estilos.linhaDasPrevias}>
            {documentos.map((doc, i) => {
              const ondeFica = documentos.length === 1 ? '' : ` ${i + 1} de ${documentos.length}`;
              return (
                <PreviaNaMesa key={i} documento={EXEMPLO_DO_DOCUMENTO[doc](config, emitidoEm, logo, contato)} rotulo={`Prévia do PDF ${DO_DOCUMENTO[doc]} no modelo ${nome}, com dados de exemplo`}
                  regiao={`Prévia ${DO_DOCUMENTO[doc]}`} chave={`editor-do-pdf-${doc}`} zoom={zoom} aoMudarZoom={setZoom}
                  cabeca={<EscolhaSuspensa semBusca rotulo="Documento da prévia" rotuloAcessivel={`Documento da prévia${ondeFica}`} opcoes={DOCUMENTOS} valor={doc}
                    aoMudar={(d) => setEscolhidos((atuais) => escolherNaPrevia(atuais, i, d))} />} />
              );
            })}
          </View>
        ) : null}
      </View>
    );
    // A folha para no teto do "Ajustar": o que a área de prévia não consegue ocupar vai para o painel (duas colunas quando cabem).
    const colunas = arranjo.tipo === 'colunas' ? colunasDoEditorDoPdf(linha, documentos.length) : { painel: 0, colunasDoPainel: 1 as const };
    // Abrir as seções de um documento traz a prévia dele: o que se muda ali aparece ao lado.
    const abrir = (grupo: GrupoDoEditor | null) => {
      setAberto(grupo);
      if (eDocumento(grupo)) setEscolhidos((atuais) => mostrarNaPrevia(atuais, documentos.length, grupo));
    };
    const painel = (
      <PainelDeOpcoes config={atual} valores={valores} corDaMarca={coresDoDestaque('MARCA', marca.corPrimaria).fundo}
        contato={contato} colunas={colunas.colunasDoPainel} aberto={aberto} aoAbrir={abrir} aoMudar={mudar}
        aoRestaurar={(padrao, d) => comDesfazer(padrao, `Seções ${DO_DOCUMENTO[d]} no padrão.`, true)}
        aoTrocarModelo={(m) => comDesfazer(trocarModelo(m, atual.sobrescritas), `Modelo trocado para ${nomeDoModelo(m)}.`, false)} />
    );
    corpo = (
      <TelaDoEditor largura={LARGURA_MAXIMA}
        cabecalho={<Cabecalho titulo={TITULO} descricao={DESCRICAO} trilha={[...TRILHA]} voltar={GALERIA} />}
        barra={
          <BarraDoEditor selo={barra.selo} info={barra.info} erro={erroAoSalvar}>
            <Botao rotulo="Restaurar o modelo" tipo="secundario" Icone={RotateCcw} desabilitado={eDoModelo(atual) || salvando}
              aoTocar={() => comDesfazer(restaurar(atual), `Estilo do modelo ${nome} restaurado.`, true)} />
            <Botao ref={botaoSalvar} rotulo="Salvar" Icone={Save} carregando={salvando} desabilitado={!pendente} aoTocar={() => gravar(atual)} />
          </BarraDoEditor>
        }>
        {arranjo.tipo === 'colunas' ? (
          <View style={estilos.colunas} onLayout={aoMedirALinha}>
            {/* Fixo abaixo da barra ao rolar, com rolagem própria quando passa da janela. */}
            <FixoAbaixoDaBarra rola testID="painel-de-opcoes" style={[estilos.painel, { width: colunas.painel }]}>{painel}</FixoAbaixoDaBarra>
            {previas}
          </View>
        ) : (
          // Janela abaixo de 1280 (menu recolhido): opções em cima e a prévia embaixo, na largura toda (sem grudar: cobriria a prévia ao rolar).
          <View style={estilos.empilhado}>
            <View testID="painel-de-opcoes">{painel}</View>
            {previas}
          </View>
        )}
        {painelDoConflito}
      </TelaDoEditor>
    );
  }
  return <View style={estilos.raiz} onLayout={aoMedir}>{corpo}</View>;
}

/** Tela pequena (D24): o modelo escolhido na galeria é confirmado e gravado sem o estilo mudado (rodapé e seções ficam). */
function ConfirmarModelo({ pedido, salvoPersonalizado, salvando, erro, aoConfirmar, aoCancelar }: {
  pedido: ConfigPdf | null; salvoPersonalizado: boolean; salvando: boolean; erro: string | null; aoConfirmar: () => void; aoCancelar: () => void;
}) {
  const { cores } = useTema();
  const nome = pedido ? nomeDoModelo(pedido.modelo) : '';
  return (
    <PainelConfirmacao visivel={!!pedido} titulo={`Usar o modelo ${nome}?`}
      mensagem={`Os PDFs de treino, dieta e os demais documentos passam a sair no modelo ${nome}.${salvoPersonalizado ? ' As mudanças de estilo do modelo atual deixam de valer; o rodapé e as seções continuam.' : ''}`}
      rotuloConfirmar="Usar este modelo" carregando={salvando} aoConfirmar={aoConfirmar} aoCancelar={aoCancelar}>
      {erro ? <Texto cor={cores.perigo}>{erro}</Texto> : null}
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  // `flex-start`: sem ele o painel estica até a altura da prévia e o `sticky` não tem para onde andar.
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DO_EDITOR },
  painel: { flexShrink: 0 },
  previas: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  // 32 px entre as folhas (o espaço da sombra das duas); nas pontas elas encostam na área. `flex-start`: começam pelo topo.
  // As colunas de prévia esticam até a mais alta: a mesa de cada uma vai até a base (09/12).
  linhaDasPrevias: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_ENTRE_AS_PREVIAS },
  empilhado: { gap: espaco(4) },
});

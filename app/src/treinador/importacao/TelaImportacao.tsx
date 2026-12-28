import * as DocumentPicker from 'expo-document-picker';
import { Apple, ArrowUpToLine, Ban, Check, Columns3, Download, Dumbbell, FileSpreadsheet, FileUp, FlaskConical, PencilLine, Pill, Rows3, Scale, ScanSearch, Trash2, Type, Undo2, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { createElement, useId, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { colunasDaImportacao, confirmarImportacao, csvDeErrosDaImportacao, detalheDaImportacao, listarImportacoes, previaDaImportacao, reconhecerArquivo } from '../../api/rotas';
import type { ColunasDaImportacao, DetalheDeImportacao, PreviaDeImportacao, ReconhecimentoDoArquivo } from '../../api/tipos';
import {
  ETAPAS_DA_IMPORTACAO, LINHA_DO_CABECALHO_PADRAO, motivoDoArquivo, textoDoReconhecimento, SEM_AJUSTES, agruparErros, ajustarCelula, avisoDeTituloDeDado, colunasComTituloDeDado, ondeDoErro, textoDoGrupoDeErros, ajustesParaApi, alternarRemovida, avisoDoCorte, campoDaColuna, camposPermitidos,
  celulaAjustada, errosNaTabela, escolherCampoDaColuna, explicacaoDosExistentes, linhasDaPlanilha, motivoParaNaoContinuar,
  opcoesDaLinhaDoCabecalho, opcoesDoCampoDaColuna, paginaDaPlanilha, primeiraLinhaDeDados, resumoDaValidacao, tamanhoParaTela, textoDoQueVaiAcontecer, tipoDoArquivo,
  totalDeAjustes, type AjustesDaTabela, type EtapaDaImportacao, type MapaDaImportacao,
} from '../../dominio/assistenteDaImportacao';
import { DESTINOS, destinosPermitidos, faltandoColuna, mapaDasSugestoes, podeCampoSensivel, type Destino, type DestinoDaImportacao } from '../../dominio/mapeamentoDaImportacao';
import { avisoDosLembretes, CAMINHO_DAS_COBRANCAS, COMO_O_ALUNO_E_RECONHECIDO, contagensDaPrevia, textoDaPreviaDeCobrancas, textoDoResultadoDeCobrancas, type PreviaDeCobrancas } from '../../dominio/importacaoDeCobrancas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { AVISO_DE_INATIVAR_NA_IMPORTACAO, importacaoPodeInativar, TEXTO_GENERICO_DO_INATIVAR } from '../../dominio/saidaDoPlano';
import {
  ARQUIVOS, CHAVES_DO_ENDERECO, chipsDosFiltros, lerDoEndereco, paraEndereco, pedidoDaApi, SEM_FILTROS, semOFiltro, SITUACOES,
  type ChaveDoFiltro, type FiltrosDaImportacao, type ParametrosDoEndereco, type SituacaoDaImportacao,
} from '../../dominio/filtrosDaImportacao';
import { dataHoraParaTela } from '../../dominio/formatos';
import { CAMINHO_PLANILHA_COMPLETA, DESTINO_PLANILHA_COMPLETA, ROTULO_PLANILHA_COMPLETA } from '../../dominio/planilhaCompleta';
import { ZonaSoltarArquivos, type ArquivoPendenteImportacao } from '../../desktop/ZonaSoltarArquivos';
import { ehDesktop } from '../../plataforma/ambiente';
import { converterItemDesktopParaArquivoEscolhido } from './converterArquivoDesktop';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, LARGURA_FOLHA_LARGA, LARGURA_MAXIMA, RAIO, espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { AreaDeEnvio } from '../../ui/AreaDeEnvio';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { useGuardaDeSaida, useSairSemPerguntar, useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { EntradaDaImportacao } from './EntradaDaImportacao';
import { FolhaNovaImportacao } from './FolhaNovaImportacao';
import { ImportacoesAssistidasEmAberto } from './ImportacoesAssistidasEmAberto';
import { corDoNumero } from '../../ui/indicador';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Tabela } from '../../ui/Tabela';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { codigoApi, textoDoErro as textoDoErroDaApi } from '../../ui/erros';
import { CamposDePeriodo, UmaOpcao } from '../SeletoresDeFiltro';
import { useCarregar } from '../../ui/useCarregar';
import { useSoltarArquivos } from '../../ui/useSoltarArquivos';
import { baixarCsv } from '../financeiro/baixarCsv';
import { TelaDoEditor } from '../plano/TelaDoEditor';
import { deixarArquivoEmEspera, formulario, type ArquivoEscolhido } from './formularioDaImportacao';
import { resumoDoResultado } from './resumoDoResultado';
import { DetalheDaPlanilha } from './planilhaCompleta/NoHistorico';

const SITUACAO: Record<string, { texto: string; tipo: TipoSelo }> = {
  CONCLUIDA: { texto: 'Concluída', tipo: 'sucesso' },
  CONCLUIDA_COM_ERROS: { texto: 'Concluída com erros', tipo: 'atencao' },
  FALHOU: { texto: 'Falhou', tipo: 'perigo' },
};

const BASE_MODELO = 'https://overtraining.app/modelos/importacao';
/** Colunas fixas da tabela do mapeamento: o número da linha e a lixeira. */
const LARGURA_DO_NUMERO = 72;
const LARGURA_DA_ACAO = 56;
/** Abaixo desta largura o indicador de etapas vira "Etapa N de 5" e as colunas da tabela ficam mais estreitas. */
const LARGURA_ESTREITA = 600;
const ERROS_NA_TELA = 50;

function abrirModelo(nome: string) {
  const caminho = `/modelos/importacao/${nome}`;
  if (Platform.OS === 'web') {
    const abrir = (globalThis as { open?: (url: string, alvo: string, recursos: string) => void }).open;
    abrir?.(caminho, '_blank', 'noopener');
    return;
  }
  void Linking.openURL(`${BASE_MODELO}/${nome}`);
}

/** Rótulo do destino ("Alunos"), ou o próprio id se a versão da API trouxer um destino que o app não conhece. */
/** A importação assistida concluída também entra no histórico (28/11, 2.5: destino `assistida`, sem nome de arquivo). */
const ROTULO_ASSISTIDA = 'Importação assistida';
const rotuloDoDestino = (id: string) =>
  DESTINOS.find((d) => d.id === id)?.rotulo ?? (id === DESTINO_PLANILHA_COMPLETA ? ROTULO_PLANILHA_COMPLETA : id === 'assistida' ? ROTULO_ASSISTIDA : id);
const tituloDoDetalhe = (destino: string) => (destino === 'assistida' ? ROTULO_ASSISTIDA : `Importação de ${rotuloDoDestino(destino)}`);

/**
 * Lista do que já foi importado; "Nova importação" abre a escolha entre a manual (o assistente em etapas numa tela
 * inteira, `/treinador/importacao/nova`) e a assistida (`/treinador/importacao/assistida`), na `FolhaNovaImportacao`. O arquivo não fica guardado: o histórico guarda só a extensão, por isso cada
 * importação é identificada pelo destino e pela data. Destino, situação, tipo do arquivo e período ficam na barra de
 * filtros, no endereço (`?destino=&situacao=&arquivo=&de=&ate=`; `docs/planos/filtros-nas-listas.md`, D10 e lote 2).
 */
export function TelaImportacao() {
  const { pode, migracaoAssistidaHabilitada, pagamentosHabilitados, emTeste } = useSessao();
  const router = useRouter();
  const permitidos = destinosPermitidos(pode, pagamentosHabilitados);
  const filtros = lerDoEndereco(useLocalSearchParams<Record<keyof ParametrosDoEndereco, string>>(), permitidos);
  const [pagina, setPagina] = useState(0);
  const [modelos, setModelos] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [detalhe, setDetalhe] = useState<{ id: string; destino: string } | null>(null);
  const filtro = { ...pedidoDaApi(filtros), pagina };
  const lista = useCarregar(JSON.stringify(filtro), () => listarImportacoes(filtro));
  // Trocar um filtro troca o endereço sem empilhar histórico e volta à página 1.
  const aplicar = (novos: FiltrosDaImportacao) => {
    const params = paraEndereco(novos);
    if (JSON.stringify(params) === JSON.stringify(paraEndereco(filtros))) return; // Aplicar sem mudar nada não faz nada
    setPagina(0);
    router.setParams(paraSetParams(CHAVES_DO_ENDERECO, params));
  };
  const chips = chipsDosFiltros(filtros, rotuloDoDestino);

  return (
    <>
      <LinhaDeAcoes>
        <Botao rotulo="Nova importação" Icone={FileUp} aoTocar={() => setEscolhendo(true)} />
        <Botao rotulo="Modelos de planilha" tipo="secundario" aoTocar={() => setModelos(true)} />
      </LinhaDeAcoes>
      {pode('ALUNO_ALTERAR') && migracaoAssistidaHabilitada && !emTeste ? <EntradaDaImportacao /> : null}
      {/* 2.6: a importação assistida em aberto se retoma daqui também (a rota dela pede ALUNO_ALTERAR; desligada, a API dá 503). */}
      {pode('ALUNO_ALTERAR') && migracaoAssistidaHabilitada ? (
        <ImportacoesAssistidasEmAberto aoRetomar={(id) => router.push({ pathname: '/treinador/importacao/assistida', params: { sessaoId: id } })} />
      ) : null}
      <BarraDeFiltros valor={filtros} aoAplicar={aplicar} limpo={SEM_FILTROS} chips={chips}
        aoTirar={(chave) => aplicar(semOFiltro(filtros, chave as ChaveDoFiltro))}
        painelLateral={{ titulo: 'Filtros de importações' }}
        resultado={{ itens: { um: 'importação', varios: 'importações' }, total: lista.dados?.total, buscar: (r) => listarImportacoes({ ...pedidoDaApi(r), pagina: 0 }).then((p) => p.total) }}
        seletores={(atuais, mudar) => <>
          {/* Destino e Situação: vários de cada (nada marcado = todos), repetidos no pedido à API. */}
          <GrupoDoPainel titulo="Identificação" primeiro>
            <ChipsMultiplos rotulo="Destino" marcados={atuais.destinos} aoMudar={(destinos) => mudar({ ...atuais, destinos })}
              opcoes={permitidos.map((d) => ({ valor: d.id, rotulo: d.rotulo }))} />
            <UmaOpcao rotulo="Arquivo" valor={atuais.arquivo} aoMudar={(arquivo) => mudar({ ...atuais, arquivo })}
              opcoes={[{ valor: '' as const, rotulo: 'Todos' }, ...ARQUIVOS]} />
          </GrupoDoPainel>
          <GrupoDoPainel titulo="Situação">
            <ChipsMultiplos<SituacaoDaImportacao> rotulo="Situação" marcados={atuais.situacoes}
              aoMudar={(situacoes) => mudar({ ...atuais, situacoes })} opcoes={SITUACOES} />
          </GrupoDoPainel>
          <GrupoDoPainel titulo="Datas">
            <CamposDePeriodo rotulo="Data da importação" regra="PLANEJAMENTO" valor={atuais.periodo} aoMudar={(periodo) => mudar({ ...atuais, periodo })} />
          </GrupoDoPainel>
        </>} />
      {lista.erro ? <MensagemErro texto={textoDoErroDaApi(lista.erro)} tentarDeNovo={lista.recarregar} /> : null}
      {lista.carregando && !lista.dados ? <Esqueleto /> : null}
      {lista.dados?.itens.length === 0 ? (chips.length
        ? <Vazio titulo="Nenhuma importação com esses filtros" texto="Tire algum filtro para ver mais." acao={{ rotulo: 'Limpar filtros', aoTocar: () => aplicar(SEM_FILTROS) }} />
        : <Vazio titulo="Nenhuma importação" texto="Quando você confirmar uma planilha, ela aparece aqui. O arquivo em si não fica guardado." />) : null}
      {lista.dados && lista.dados.itens.length > 0 ? (
        <Cartao titulo="Histórico" descricao={`${lista.dados.total} ${lista.dados.total === 1 ? 'importação' : 'importações'}.`}>
          <Tabela rotulo="Importações" linhas={lista.dados.itens} chave={(i) => i.id} aoTocarLinha={(i) => setDetalhe({ id: i.id, destino: i.destino })}
            rotuloDaLinha={(i) => `Abrir a importação de ${rotuloDoDestino(i.destino)} de ${dataHoraParaTela(i.criadoEm)}`} colunas={[
            { chave: 'destino', titulo: 'Destino', flex: 1.5, principal: true, render: (i) => <Texto variante="bloco">{rotuloDoDestino(i.destino)}</Texto> },
            { chave: 'quando', titulo: 'Quando', flex: 1.2, render: (i) => <Texto numerico>{dataHoraParaTela(i.criadoEm)}</Texto> },
            { chave: 'arquivo', titulo: 'Arquivo', flex: 0.8, render: (i) => <Texto variante="suave">{i.nomeArquivo}</Texto> },
            { chave: 'situacao', titulo: 'Situação', flex: 1.3, render: (i) => <Selo texto={SITUACAO[i.situacao]?.texto ?? i.situacao} tipo={SITUACAO[i.situacao]?.tipo ?? 'neutro'} /> },
          ]} />
          {lista.dados.total > 30 ? (
            <View style={estilos.linha}>
              <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina === 0} aoTocar={() => setPagina(pagina - 1)} />
              <Texto>Página {pagina + 1} de {Math.ceil(lista.dados.total / 30)}</Texto>
              <Botao rotulo="Próxima" tipo="secundario" desabilitado={(pagina + 1) * 30 >= lista.dados.total} aoTocar={() => setPagina(pagina + 1)} />
            </View>
          ) : null}
        </Cartao>
      ) : null}
      {escolhendo ? <FolhaNovaImportacao aoFechar={() => setEscolhendo(false)} /> : null}
      {modelos ? <FolhaModelos destinos={permitidos} aoFechar={() => setModelos(false)} /> : null}
      {detalhe ? <FolhaDetalhe id={detalhe.id} destino={detalhe.destino} aoFechar={() => setDetalhe(null)} /> : null}
    </>
  );
}

/** Como usar os modelos de planilha, uma regra por item (14/12, lista com ícones). */
const SOBRE_OS_MODELOS: readonly ItemComIcone[] = [
  { icone: FlaskConical, texto: 'Três linhas fictícias em cada arquivo.' },
  { icone: Type, texto: 'CPF, telefone e CEP vão como texto.' },
  { icone: FileUp, texto: 'Baixe, troque pelos seus dados e envie em Nova importação, Importação manual.' },
];

/** O que acontece com as linhas com erro da prévia, uma ideia por item (14/12, lista com ícones). */
const SOBRE_AS_LINHAS_COM_ERRO: readonly ItemComIcone[] = [
  { icone: Ban, texto: 'Ficam de fora se você confirmar agora.' },
  { icone: PencilLine, texto: 'Ajuste os valores diretamente na tabela e valide de novo.' },
];

/** O que a "Linha do cabeçalho" faz, sob o controle (14/12, lista com ícones). */
const SOBRE_A_LINHA_DO_CABECALHO: readonly ItemComIcone[] = [
  { icone: Rows3, texto: 'Número da linha no arquivo com o nome das colunas, já escolhida pelo app: troque se estiver errada.' },
  { icone: ArrowUpToLine, texto: 'As linhas acima dela não entram nos dados.' },
  { icone: Columns3, texto: 'Escolha Nenhuma se a planilha começa direto nos dados; as colunas viram A, B, C…' },
];

function FolhaModelos({ destinos, aoFechar }: { destinos: Destino[]; aoFechar: () => void }) {
  return (
    <Folha visivel titulo="Modelos de planilha" aoFechar={aoFechar}>
      <ListaComIcones itens={SOBRE_OS_MODELOS} />
      {destinos.map((d) => (
        <View key={d.id} style={estilos.linha}>
          <Texto variante="bloco">{d.rotulo}</Texto>
          <Botao rotulo={`CSV de ${d.rotulo}`} tipo="secundario" aoTocar={() => abrirModelo(`${d.id}.csv`)} />
          <Botao rotulo={`Excel de ${d.rotulo}`} tipo="secundario" aoTocar={() => abrirModelo(`${d.id}.xlsx`)} />
        </View>
      ))}
    </Folha>
  );
}

/**
 * Novos, atualizados, ignorados e com erro, cada um no seu número, e o CSV dos erros. Os erros vêm agrupados por campo e
 * motivo ("E-mail inválido · 62 linhas: …"), em vez de uma linha por erro (reunião de 30/10).
 */
function ResultadoDaImportacao({ dados }: { dados: DetalheDeImportacao }) {
  const [baixando, setBaixando] = useState(false);
  const baixar = () => {
    setBaixando(true);
    csvDeErrosDaImportacao(dados.id).then((texto) => baixarCsv('erros.csv', texto)).finally(() => setBaixando(false));
  };
  return (
    <>
      {/* A frase do que aconteceu vem primeiro (A4 de 21/12); os cartões detalham, com o zero apagado. */}
      <Texto variante="bloco" testID="resumo-do-resultado">{dados.destino === 'cobrancas' ? textoDoResultadoDeCobrancas(dados) : resumoDoResultado(dados.destino, dados)}</Texto>
      <Texto variante="suave">{`${rotuloDoDestino(dados.destino)} · ${dataHoraParaTela(dados.criadoEm)} · arquivo ${dados.nomeArquivo}`}</Texto>
      {dados.destino === 'cobrancas' ? (
        <>
          <Numeros itens={[
            { rotulo: 'Cobranças criadas', valor: dados.novos },
            { rotulo: 'Já importadas antes (ficaram como estavam)', valor: dados.ignorados },
            { rotulo: 'Não importadas (com erro)', valor: dados.comErro, tipo: dados.comErro > 0 ? 'perigo' : undefined },
          ]} />
          <LinkTexto href={CAMINHO_DAS_COBRANCAS} texto="Ver em Financeiro › Cobranças" />
        </>
      ) : (
        <Numeros itens={[
          { rotulo: 'Novos', valor: dados.novos },
          { rotulo: 'Atualizados', valor: dados.atualizados },
          { rotulo: 'Já existiam (ficaram como estavam)', valor: dados.ignorados },
          { rotulo: 'Com erro (ficaram de fora)', valor: dados.comErro, tipo: dados.comErro > 0 ? 'perigo' : undefined },
        ]} />
      )}
      {dados.erros.length > 0 ? (
        <Cartao titulo="Linhas que ficaram de fora" descricao="Corrija na planilha e importe só essas linhas de novo. O CSV traz linha, campo e motivo de cada uma."
          acoes={<Botao rotulo="Baixar CSV de erros" tipo="secundario" Icone={Download} carregando={baixando} aoTocar={baixar} />}>
          <ListaDeErros erros={dados.erros} onde={(campo) => DESTINOS.find((d) => d.id === dados.destino)?.campos.find((c) => c.id === campo)?.rotulo ?? campo} />
        </Cartao>
      ) : null}
      {dados.avisos.length > 0 ? (
        <Cartao titulo="Alunos salvos sem acesso ao app" descricao="O e-mail já é de outra conta. Troque o e-mail na ficha do aluno para liberar o acesso.">
          <ListaDeErros erros={dados.avisos} onde={(campo) => DESTINOS.find((d) => d.id === dados.destino)?.campos.find((c) => c.id === campo)?.rotulo ?? campo} />
        </Cartao>
      ) : null}
    </>
  );
}

/** Os erros agrupados, um item por campo e motivo; até `ERROS_NA_TELA` grupos (o resto está no CSV). */
function ListaDeErros({ erros, onde }: { erros: readonly { linha: number; campo: string; motivo: string }[]; onde: (campo: string) => string }) {
  const { cores } = useTema();
  const grupos = agruparErros(erros);
  return (
    <View style={estilos.erros}>
      {grupos.slice(0, ERROS_NA_TELA).map((g) => (
        <View key={`${g.campo}-${g.motivo}`} style={[estilos.grupoDeErro, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
          <Texto>{textoDoGrupoDeErros(g, onde(g.campo))}</Texto>
        </View>
      ))}
      {grupos.length > ERROS_NA_TELA ? <Texto variante="suave">{`E mais ${grupos.length - ERROS_NA_TELA} tipos de erro no CSV.`}</Texto> : null}
    </View>
  );
}

/**
 * Detalhe de uma importação. A planilha completa (resultado da importação, 23/11) abre já na folha larga (o destino vem
 * da linha da lista, sem pulo de largura) e leva o selo para baixo do título, junto da data e do arquivo.
 */
function FolhaDetalhe({ id, destino, aoFechar }: { id: string; destino: string; aoFechar: () => void }) {
  const { dados, erro, carregando, recarregar } = useCarregar(`importacao:${id}`, () => detalheDaImportacao(id));
  const situacao = dados ? SITUACAO[dados.situacao] : undefined;
  const selo = situacao ? <Selo texto={situacao.texto} tipo={situacao.tipo} /> : null;
  const completa = destino === DESTINO_PLANILHA_COMPLETA;
  return (
    <Folha visivel titulo={tituloDoDetalhe(dados?.destino ?? destino)} aoFechar={aoFechar}
      // Folha média para os dois resultados (24/11); o comum é curto e fica na altura do conteúdo, sem faixa vazia.
      largura={LARGURA_FOLHA_LARGA} acaoNoTopo={completa ? undefined : selo ?? undefined}>
      {erro ? <MensagemErro texto={textoDoErroDaApi(erro)} tentarDeNovo={recarregar} /> : null}
      {carregando && !dados ? <Esqueleto cartoes={completa ? 3 : 1} /> : null}
      {dados ? (dados.destino === DESTINO_PLANILHA_COMPLETA ? <DetalheDaPlanilha dados={dados} selo={selo} /> : <ResultadoDaImportacao dados={dados} />) : null}
    </Folha>
  );
}

/**
 * Números lado a lado (quebram linha no celular), como o resumo da validação. Neutros (`ui/indicador`): só o "com erro"
 * acima de zero é pintado de `perigo` (cartão de indicador pintado, 23/11, `ui/superficiePintada`; fora do
 * `CartaoDeIndicador` porque o número vem antes do rótulo, como no resumo da validação); zero fica em `textoSuave`, num
 * cartão sem fundo (21/12).
 * Nunca verde: o número não é selo de sucesso.
 */
export function Numeros({ itens }: { itens: { rotulo: string; valor: number; tipo?: 'perigo' }[] }) {
  const { cores, variante } = useTema();
  return (
    <View style={estilos.numeros}>
      {itens.map((i) => {
        const p = i.tipo === 'perigo' && i.valor > 0 ? superficiePintada(cores.perigo, cores.superficie2, variante, cores) : null;
        return (
          // O zero não aconteceu: cartão sem fundo, só o contorno, e o número em `textoSuave` (o que aconteceu fica à frente).
          <View key={i.rotulo} style={[estilos.numero, { borderColor: p?.borda ?? cores.divisor }, p ? fundoPintado(p) : { backgroundColor: i.valor === 0 ? 'transparent' : cores.superficie2 }]}
            accessible accessibilityLabel={`${i.rotulo}: ${i.valor}`}>
            <Texto variante="destaque" numerico cor={p?.texto ?? corDoNumero(cores, i.valor === 0 ? 'zero' : 'geral')}>{i.valor}</Texto>
            <Texto variante="suave">{i.rotulo}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/** Indicador das etapas: número e nome; estreito, só "Etapa N de 5 · Nome". */
function Etapas({ etapa, estreita }: { etapa: EtapaDaImportacao; estreita: boolean }) {
  const { cores } = useTema();
  const nome = ETAPAS_DA_IMPORTACAO[etapa - 1];
  if (estreita) {
    return <Texto variante="secao" accessibilityLabel={`Etapa ${etapa} de 5: ${nome}`}>{`Etapa ${etapa} de 5 · ${nome}`}</Texto>;
  }
  return (
    <View style={estilos.etapas} accessible accessibilityLabel={`Etapa ${etapa} de 5: ${nome}`}>
      {ETAPAS_DA_IMPORTACAO.map((rotulo, i) => {
        const n = i + 1;
        const atual = n === etapa;
        const feita = n < etapa;
        return (
          <View key={rotulo} style={[estilos.etapa, { borderBottomColor: atual ? cores.texto : cores.borda }]}>
            <View style={[estilos.bolinha, { borderColor: atual || feita ? cores.texto : cores.bordaCampo, backgroundColor: atual ? cores.texto : 'transparent' }]}>
              {feita ? <Check size={14} color={cores.texto} /> : <Texto variante="pequeno" cor={atual ? cores.fundo : cores.textoSuave}>{n}</Texto>}
            </View>
            <Texto variante={atual ? 'rotulo' : 'pequeno'} cor={atual ? cores.texto : cores.textoSuave} numberOfLines={2} style={estilos.nomeDaEtapa}>{rotulo}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Nova importação manual em tela inteira (reunião de 30/10: na Folha cabiam quatro colunas da planilha e o treinador rolava
 * para os lados sem ver o todo). Entrada única (D2, 26/11): primeiro o arquivo; a API o reconhece e a etapa 1 já vem com
 * o destino e a aba sugeridos, ou, na planilha completa, Continuar leva o arquivo (em memória) para a tela dela. A linha do
 * cabeçalho e o campo de cada coluna também vêm da API; a sugestão por semelhança fica marcada "Confira". As etapas
 * ficam presas no topo e Voltar/Validar na base. O arquivo, o mapeamento e as
 * correções da tabela ficam só na memória desta tela: sair no meio (menu, seta, voltar do navegador, Cancelar) pergunta
 * antes, pela guarda de saída dos editores.
 */
export function AssistenteDaImportacao() {
  const { pode, pagamentosHabilitados } = useSessao();
  const { cores } = useTema();
  const router = useRouter();
  const { avisar } = useAviso();
  const { confirmar: confirmarSaida } = useSaidaGuardada();
  const sairSemPerguntar = useSairSemPerguntar();
  const destinos = destinosPermitidos(pode, pagamentosHabilitados);
  const podeCompleta = pode('ALUNO_ALTERAR');
  const [etapa, setEtapa] = useState<EtapaDaImportacao>(1);
  const [largura, setLargura] = useState<number>(LARGURA_MAXIMA);
  const [destino, setDestino] = useState<Destino | null>(destinos.length === 1 ? destinos[0] : null);
  const podeSensivel = podeCampoSensivel(destino, pode);
  const [arquivo, setArquivo] = useState<ArquivoEscolhido | null>(null);
  const [colunas, setColunas] = useState<ColunasDaImportacao | null>(null);
  const [aba, setAba] = useState(0);
  const [linhaDoCabecalho, setLinhaDoCabecalho] = useState(LINHA_DO_CABECALHO_PADRAO);
  const [chave, setChave] = useState(destinos.length === 1 ? destinos[0].chaves[0].valor : 'email');
  const [existentes, setExistentes] = useState(destinos.length === 1 ? destinos[0].existentes[0].valor : 'IGNORAR');
  const [mapa, setMapa] = useState<MapaDaImportacao>({});
  /** Campos que a API sugeriu só por semelhança do nome: a coluna leva "Confira" até ser mexida. */
  const [paraConferir, setParaConferir] = useState<ReadonlySet<string>>(new Set());
  const [reconhecimento, setReconhecimento] = useState<ReconhecimentoDoArquivo | null>(null);
  const [reconhecendo, setReconhecendo] = useState(false);
  const [erroDoArquivo, setErroDoArquivo] = useState<unknown>(null);
  const [previa, setPrevia] = useState<PreviaDeImportacao | null>(null);
  const [resultado, setResultado] = useState<DetalheDeImportacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  /** Correções feitas na tabela, só em memória: fechar o assistente as descarta. */
  const [ajustes, setAjustes] = useState<AjustesDaTabela>(SEM_AJUSTES);
  /** Erros da última validação, com o mapeamento de então, para marcar as células na tabela. */
  const [ultimaValidacao, setUltimaValidacao] = useState<{ erros: PreviaDeImportacao['erros']; mapa: MapaDaImportacao } | null>(null);
  const [soComErro, setSoComErro] = useState(false);
  /** Só a resposta do último pedido vale: trocar a aba duas vezes depressa não deixa a primeira resposta vencer. */
  const pedido = useRef(0);
  const vaiParaCompleta = reconhecimento?.trilha === 'COMPLETA' && podeCompleta && !destino;
  /** A última leitura das colunas pedida, para o "Tentar de novo" repetir a mesma. */
  const ultimaLeitura = useRef<{ aba: number; linha?: number }>({ aba: 0 });
  const estreita = largura < LARGURA_ESTREITA;

  const descartarAjustes = () => {
    setAjustes(SEM_AJUSTES);
    setUltimaValidacao(null);
    setSoComErro(false);
  };

  /** Corrigir ou tirar linha descarta a prévia, como mudar o mapeamento: precisa validar de novo. */
  const mudarAjustes = (novos: AjustesDaTabela) => {
    setAjustes(novos);
    setPrevia(null);
  };

  const aplicarDestino = (d: Destino | null) => {
    setDestino(d);
    if (d) {
      setChave(d.chaves[0].valor);
      setExistentes(d.existentes[0].valor);
    }
    setColunas(null);
    setMapa({});
    setPrevia(null);
    descartarAjustes();
  };
  const escolherDestino = (id: string | null) => aplicarDestino(destinos.find((x) => x.id === id) ?? null);

  /** Escolher o arquivo já o manda reconhecer; a resposta sugere o destino e a aba (ou a planilha completa). */
  const escolherArquivo = (a: ArquivoEscolhido) => {
    setArquivo(a);
    setAba(0);
    setColunas(null);
    setMapa({});
    setPrevia(null);
    setErro(null);
    descartarAjustes();
    setReconhecimento(null);
    setErroDoArquivo(null);
    const meu = ++pedido.current;
    if (motivoDoArquivo(a.nome)) {
      setReconhecendo(false);
      return;
    }
    setReconhecendo(true);
    formulario(a).then(reconhecerArquivo).then((r) => {
      if (meu !== pedido.current) return;
      setReconhecendo(false);
      setReconhecimento(r);
      if (r.trilha === 'COMPLETA' && podeCompleta) {
        aplicarDestino(null);
        return;
      }
      const sugerido = r.trilha === 'UMA_ABA' ? destinos.find((d) => d.id === r.destino) : undefined;
      if (sugerido) {
        aplicarDestino(sugerido);
        setAba(r.aba ?? 0);
      }
    }, (e: unknown) => {
      // Sem reconhecimento a escolha do destino continua valendo; só o .xls antigo trava (`recusado`).
      if (meu !== pedido.current) return;
      setReconhecendo(false);
      setErroDoArquivo(e);
    });
  };

  /** Sem `linha` (primeira leitura ou outra aba) a API detecta o cabeçalho e diz qual usou. */
  const lerColunas = (proxAba: number, linha?: number) => {
    if (!destino || !arquivo) return;
    ultimaLeitura.current = { aba: proxAba, linha };
    const meu = ++pedido.current;
    setOcupado(true);
    setErro(null);
    setPrevia(null);
    formulario(arquivo).then((dados) => colunasDaImportacao(destino.id, dados, proxAba, linha)).then((c) => {
      if (meu !== pedido.current) return;
      setColunas(c);
      setAba(c.aba);
      setLinhaDoCabecalho(c.linhaDoCabecalho);
      // Outra aba ou outro cabeçalho: as linhas mudam, e os ajustes e erros antigos não valem mais.
      descartarAjustes();
      const sugerido = mapaDasSugestoes(c.sugestoes, destino, podeSensivel);
      setMapa(sugerido.mapa);
      setParaConferir(sugerido.paraConferir);
      setOcupado(false);
    }, (e: unknown) => {
      if (meu !== pedido.current) return;
      setColunas(null);
      setOcupado(false);
      setErro(e);
    });
  };

  const configuracao = () => {
    const { celulas, removidas } = ajustesParaApi(ajustes);
    return {
      aba, linhaDoCabecalho, chave, existentes,
      mapeamento: Object.fromEntries(Object.entries(mapa).filter(([, v]) => v !== null && v >= 0)),
      ...(celulas.length > 0 || removidas.length > 0 ? { ajustes: { celulas, removidas } } : {}),
    };
  };

  const validar = () => {
    if (!destino || !arquivo) return;
    const meu = ++pedido.current;
    setOcupado(true);
    setErro(null);
    formulario(arquivo, configuracao()).then((dados) => previaDaImportacao(destino.id, dados)).then((p) => {
      if (meu !== pedido.current) return;
      setPrevia(p);
      setUltimaValidacao({ erros: p.erros, mapa });
      setSoComErro(false);
      setOcupado(false);
    }, (e: unknown) => {
      if (meu !== pedido.current) return;
      setOcupado(false);
      setErro(e);
    });
  };

  // Importação que pode inativar quem já é aluno: o mesmo aviso de consequência da ficha, antes de gravar.
  const [avisandoInativar, setAvisandoInativar] = useState(false);
  const confirmar = () => {
    if (!destino || !arquivo || !previa) return;
    setAvisandoInativar(false);
    setOcupado(true);
    setErro(null);
    formulario(arquivo, configuracao()).then((dados) => confirmarImportacao(destino.id, dados, previa.hash)).then((r) => {
      setResultado(r);
      setOcupado(false);
      setEtapa(5);
    }, (e: unknown) => {
      setOcupado(false);
      setErro(e);
    });
  };

  const avancar = () => {
    setErro(null);
    if (etapa === 1) {
      if (vaiParaCompleta && arquivo) {
        // A guarda de saída já está armada (há arquivo): sai sem perguntar, e o arquivo segue só na memória.
        deixarArquivoEmEspera(arquivo);
        sairSemPerguntar(() => router.replace(CAMINHO_PLANILHA_COMPLETA));
        return;
      }
      setEtapa(2);
      if (!colunas) lerColunas(aba);
    } else if (etapa === 2) {
      setEtapa(3);
    } else if (etapa === 3) {
      setEtapa(4);
      if (!previa) validar();
    }
  };

  const voltar = () => {
    setErro(null);
    if (etapa > 1 && etapa < 5) setEtapa((etapa - 1) as EtapaDaImportacao);
  };

  // Há o que perder a partir do destino ou do arquivo escolhido, até a importação ser confirmada.
  useGuardaDeSaida(etapa < 5 && (!!arquivo || (destino !== null && destinos.length > 1)));
  const aoFechar = () => confirmarSaida(() => router.replace('/treinador/importacao'));
  const aoConcluir = () => {
    avisar('Importação registrada.');
    router.replace('/treinador/importacao');
  };

  const recusado = codigoApi(erroDoArquivo) === 'FORMATO_XLS_ANTIGO' ? textoDoErroDaApi(erroDoArquivo) : null;
  const motivo = motivoParaNaoContinuar(etapa, { destino, arquivo, reconhecendo, recusado, vaiParaCompleta, lendo: ocupado, temColunas: !!colunas, chave, mapa });
  const resumo = previa ? resumoDaValidacao(previa) : null;
  const titulo = destino ? `Nova importação · ${destino.rotulo}` : 'Nova importação';
  const tituloDeDado = colunas ? avisoDeTituloDeDado(colunasComTituloDeDado(colunas.colunas)) : null;

  const botoes = etapa === 5 ? (
    <Botao rotulo="Concluir" aoTocar={aoConcluir} />
  ) : (
    <>
      <Botao rotulo={etapa === 1 ? 'Cancelar' : 'Voltar'} tipo="secundario" aoTocar={etapa === 1 ? aoFechar : voltar} desabilitado={ocupado && etapa === 4} />
      {etapa < 4 ? (
        <Botao rotulo={etapa === 3 ? 'Validar' : 'Continuar'} carregando={ocupado && etapa === 2} desabilitado={motivo !== null} motivo={motivo ?? undefined} aoTocar={avancar} />
      ) : (
        <Botao rotulo="Confirmar importação" carregando={ocupado} desabilitado={!previa || !resumo || resumo.corretas === 0}
          motivo={previa ? 'Nenhuma linha correta para importar.' : ocupado ? 'Aguarde a validação.' : 'A validação não terminou. Tente de novo.'}
          aoTocar={destino && previa && importacaoPodeInativar(destino.id, existentes, mapa.situacao, previa.atualizados) ? () => setAvisandoInativar(true) : confirmar} />
      )}
    </>
  );

  // Sem teto (regra "sem faixa vazia", 07/12): as etapas ocupam a área ao lado do menu; os campos esticam.
  const rodape = <View style={estilos.rodape}>{botoes}</View>;

  return (
    <TelaDoEditor largura={LARGURA_MAXIMA} rodape={rodape}
      cabecalho={<Cabecalho titulo={titulo} descricao="Nada é gravado antes de Confirmar importação. O arquivo não fica guardado."
        trilha={[{ rotulo: 'Importação', href: '/treinador/importacao' }]} />}
      barra={<Etapas etapa={etapa} estreita={estreita} />}>
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.coluna}>
        {/* Sem conexão na leitura ou na validação, o "Tentar de novo" repete o mesmo pedido (a confirmação não: o
            treinador confere e toca em Confirmar de novo). */}
        {erro ? <MensagemErro texto={textoDoErroDaApi(erro)} erro={erro}
          tentarDeNovo={etapa === 4 && !previa ? validar : etapa === 2 && !colunas ? () => lerColunas(ultimaLeitura.current.aba, ultimaLeitura.current.linha) : undefined} /> : null}

        {etapa === 1 ? (
          <>
            <Cartao titulo="Carregue seu arquivo de dados (.xlsx, .csv)"
              descricao="O app reconhece o arquivo: uma aba de alunos, pesos ou biblioteca, ou a planilha completa com treinos e dietas.">
              <ZonaDeArquivo arquivo={arquivo} aoEscolher={escolherArquivo} erro={recusado} />
              {erroDoArquivo && !recusado ? <Alerta tom="atencao" texto={`Não deu para reconhecer o arquivo agora (${textoDoErroDaApi(erroDoArquivo)}). Escolha o que vai importar.`} /> : null}
              {reconhecendo ? <Texto variante="suave" accessibilityLiveRegion="polite">Reconhecendo o arquivo…</Texto> : null}
              {reconhecimento ? (
                <Texto accessibilityLiveRegion="polite">
                  {textoDoReconhecimento(reconhecimento, podeCompleta, destinos.find((d) => d.id === reconhecimento.destino)?.rotulo ?? null)}
                </Texto>
              ) : null}
            </Cartao>
            {/* O destino só depois do arquivo: reconhecido, já vem marcado; na planilha completa, escolher um é importar uma aba só. */}
            {arquivo && !reconhecendo && !recusado && !motivoDoArquivo(arquivo.nome)
              ? <CartoesDeDestino destinos={destinos} valor={destino?.id ?? null} aoMudar={escolherDestino} /> : null}
            {destino ? (
              <View style={estilos.linha}>
                <Texto variante="suave">Ainda não tem a planilha?</Texto>
                <Botao rotulo="Baixar modelo Excel" tipo="fantasma" Icone={Download} aoTocar={() => abrirModelo(`${destino.id}.xlsx`)} />
                <Botao rotulo="Baixar modelo CSV" tipo="fantasma" Icone={Download} aoTocar={() => abrirModelo(`${destino.id}.csv`)} />
              </View>
            ) : null}
          </>
        ) : null}

        {etapa === 2 && destino ? (
          <>
            <Texto variante="suave">
              {arquivo?.nome}{colunas ? ` · ${colunas.linhas} ${colunas.linhas === 1 ? 'linha' : 'linhas'} de dados${colunas.abas.length > 1 ? ` na aba “${colunas.abas[colunas.aba]}”` : ''}` : ''}
            </Texto>
            {ocupado && !colunas ? <Esqueleto cartoes={1} /> : null}
            <Cartao titulo="Leitura da planilha">
              {colunas && colunas.abas.length > 1 ? (
                <View style={estilos.campo}>
                  <EscolhaEmFolha rotulo="Aba" valor={String(aba)} aoMudar={(v) => lerColunas(Number(v))}
                    opcoes={colunas.abas.map((nome, i) => ({ valor: String(i), rotulo: nome }))} />
                  <Texto variante="pequeno">{`A planilha tem ${colunas.abas.length} abas; escolha a que tem os dados.`}</Texto>
                </View>
              ) : null}
              {tituloDeDado ? <Alerta tom="atencao" texto={tituloDeDado} /> : null}
              <View style={estilos.campo}>
                <EscolhaEmFolha rotulo="Linha do cabeçalho" valor={linhaDoCabecalho} opcoes={opcoesDaLinhaDoCabecalho()}
                  aoMudar={(v) => { setLinhaDoCabecalho(v); lerColunas(aba, v); }} />
                <ListaComIcones itens={SOBRE_A_LINHA_DO_CABECALHO} />
              </View>
            </Cartao>
            {destino.id === 'cobrancas' ? (
              <Cartao titulo="Como o aluno é reconhecido">
                <Texto>{COMO_O_ALUNO_E_RECONHECIDO}</Texto>
              </Cartao>
            ) : (
            <Cartao titulo="Quem já está cadastrado">
              <View style={estilos.campo}>
                <EscolhaEmFolha rotulo="Reconhecer pelo" valor={chave} aoMudar={(v) => { setChave(v); setPrevia(null); }} opcoes={destino.chaves} />
                <Texto variante="pequeno">É o campo usado para achar o registro que já existe. Mesmo valor = mesmo cadastro.</Texto>
              </View>
              <View style={estilos.campo}>
                <EscolhaEmFolha rotulo="Se já existir" valor={existentes} aoMudar={(v) => { setExistentes(v); setPrevia(null); }}
                  opcoes={destino.existentes.map((o) => ({ ...o, detalhe: explicacaoDosExistentes(o.valor) }))} />
                <Texto variante="pequeno">{explicacaoDosExistentes(existentes)}</Texto>
              </View>
            </Cartao>
            )}
          </>
        ) : null}

        {etapa === 3 && destino && colunas ? (
          <Mapeamento destino={destino} colunas={colunas} linhaDoCabecalho={linhaDoCabecalho} chave={chave} mapa={mapa} estreita={estreita} podeSensivel={podeSensivel}
            larguraDisponivel={largura} tituloDeDado={tituloDeDado} paraConferir={paraConferir}
            aoMudar={(m, coluna) => {
              // Mexer na coluna confere a sugestão dela: o "Confira" sai do campo que estava e do que foi escolhido.
              const mexidos = [campoDaColuna(mapa, coluna), campoDaColuna(m, coluna)];
              if (mexidos.some((c) => c && paraConferir.has(c))) setParaConferir(new Set([...paraConferir].filter((c) => !mexidos.includes(c))));
              setMapa(m);
              setPrevia(null);
            }} ajustes={ajustes} aoAjustar={mudarAjustes}
            ultimaValidacao={ultimaValidacao} soComErro={soComErro} aoMudarSoComErro={setSoComErro} />
        ) : null}

        {etapa === 4 && destino && colunas ? (
          <>
            {ocupado && !previa ? <><Texto variante="suave">Validando a planilha…</Texto><Esqueleto cartoes={1} /></> : null}
            {previa && resumo ? (
              <>
                {destino.id === 'cobrancas' ? <PreviaDasCobrancas previa={previa} /> : (
                  <>
                    <Numeros itens={[
                      { rotulo: 'Total', valor: resumo.total },
                      { rotulo: 'Novos', valor: previa.novos },
                      { rotulo: 'Atualizados', valor: previa.atualizados },
                      { rotulo: 'Já existem (ficam como estão)', valor: previa.ignorados },
                      { rotulo: 'Com erro (ficam de fora)', valor: previa.comErro, tipo: 'perigo' },
                    ]} />
                    <Texto>{textoDoQueVaiAcontecer(previa)}</Texto>
                  </>
                )}
                {previa.comErro > 0 ? (
                  <Cartao titulo="Linhas com erro"
                    acoes={<Botao rotulo="Corrigir na tabela" tipo="secundario" aoTocar={() => { setSoComErro(true); setEtapa(3); }} />}>
                    <ListaComIcones itens={SOBRE_AS_LINHAS_COM_ERRO} />
                    <ListaDeErros erros={previa.erros} onde={(campo) => ondeDoErro(campo, destino, colunas.colunas, mapa)} />
                    {previa.errosAlem > 0
                      ? <Texto variante="suave">{`E mais ${previa.errosAlem} ${previa.errosAlem === 1 ? 'erro' : 'erros'} além dos listados.`}</Texto>
                      : null}
                  </Cartao>
                ) : null}
                <Texto variante="pequeno" cor={cores.textoSuave}>Nada foi gravado ainda. “Confirmar importação” lê o arquivo de novo e grava as linhas corretas.</Texto>
              </>
            ) : null}
          </>
        ) : null}

        {etapa === 5 && resultado ? (
          <>
            {/* "Concluída com erros" em âmbar: não pode parecer sucesso completo. */}
            <View style={estilos.linha}>
              <Selo texto={SITUACAO[resultado.situacao]?.texto ?? resultado.situacao} tipo={SITUACAO[resultado.situacao]?.tipo ?? 'neutro'} />
            </View>
            <ResultadoDaImportacao dados={resultado} />
          </>
        ) : null}
      </View>
      <PainelConfirmacao visivel={avisandoInativar} titulo="Confirmar a importação?" mensagem={AVISO_DE_INATIVAR_NA_IMPORTACAO}
        rotuloConfirmar="Confirmar importação" perigo aoCancelar={() => setAvisandoInativar(false)} aoConfirmar={confirmar}>
        <Texto variante="suave">{TEXTO_GENERICO_DO_INATIVAR}</Texto>
      </PainelConfirmacao>
    </TelaDoEditor>
  );
}

const ICONES_DO_DESTINO: Record<DestinoDaImportacao, LucideIcon> = {
  alunos: Users, pesos: Scale, exercicios: Dumbbell, alimentos: Apple, suplementos: Pill, outros: FlaskConical, cobrancas: Wallet,
};

/**
 * Prévia das cobranças: as três contagens (casaram, não casaram, com outro erro) e o que a confirmação vai criar. O motivo de
 * cada linha recusada fica na lista de erros abaixo, como nos outros destinos.
 */
function PreviaDasCobrancas({ previa }: { previa: PreviaDeCobrancas }) {
  const c = contagensDaPrevia(previa);
  const aviso = avisoDosLembretes(previa);
  return (
    <>
      <Numeros itens={[
        { rotulo: 'Total', valor: previa.linhas },
        { rotulo: 'Casaram com um aluno', valor: c.casaram },
        { rotulo: 'Não casaram (ficam de fora)', valor: c.naoCasaram, tipo: 'perigo' },
        { rotulo: 'Com outro erro (ficam de fora)', valor: c.comOutroErro, tipo: 'perigo' },
      ]} />
      <Texto>{textoDaPreviaDeCobrancas(previa)}</Texto>
      {/* Com a pausa automática ligada, o aviso fica em âmbar: a cobrança vencida importada pode pausar o aluno. */}
      {aviso ? (previa.pausaAutomaticaLigada ? <Alerta tom="atencao" texto={aviso} /> : <Texto variante="suave">{aviso}</Texto>) : null}
    </>
  );
}

/** Um cartão grande com ícone por destino (como a referência de 30/10); o escolhido fica com a seleção invertida. */
function CartoesDeDestino({ destinos, valor, aoMudar }: { destinos: Destino[]; valor: string | null; aoMudar: (id: string) => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo">Escolha um destino para a importação</Texto>
      <View accessibilityRole="radiogroup" accessibilityLabel="O que vai importar" style={estilos.destinos}>
        {destinos.map((d) => {
          const ativo = d.id === valor;
          const Icone = ICONES_DO_DESTINO[d.id];
          return (
            <Pressable key={d.id} accessibilityRole="radio" accessibilityLabel={d.rotulo} accessibilityState={{ checked: ativo }} aria-checked={ativo}
              onPress={() => aoMudar(d.id)}
              style={(e) => [estilos.destino, {
                // Seleção neutra (`ui/selecao`): superfície de seleção, contorno forte e o rótulo em semi.
                borderColor: ativo ? coresDaSelecao(cores, true).borda : cores.divisor,
                backgroundColor: ativo ? coresDaSelecao(cores, true).fundo : sobre(e) ? cores.sobre : cores.superficie2,
              }]}>
              <Icone size={26} color={cores.texto} strokeWidth={ativo ? 2.25 : 1.75} />
              <Texto style={[estilos.rotuloDoDestino, { color: cores.texto }, ativo && { fontFamily: fontes.semi }]} numberOfLines={2}>{d.rotulo}</Texto>
              {ativo ? <View style={estilos.marcaDoDestino}><Check size={16} color={cores.texto} strokeWidth={2.5} /></View> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A planilha como está no arquivo (até o teto da API), com a escolha do campo no cabeçalho de cada coluna, busca,
 * páginas de 50 linhas, células editáveis e a lixeira por linha (referência de 30/10). O que se corrige ou tira fica só
 * na memória da tela e vai junto na validação; a célula que veio cortada não se edita.
 */
function Mapeamento({ destino, colunas, linhaDoCabecalho, chave, mapa, estreita, podeSensivel, larguraDisponivel, tituloDeDado, paraConferir, aoMudar, ajustes, aoAjustar, ultimaValidacao, soComErro, aoMudarSoComErro }: {
  destino: Destino; colunas: ColunasDaImportacao; linhaDoCabecalho: number; chave: string; mapa: MapaDaImportacao;
  estreita: boolean; podeSensivel: boolean; larguraDisponivel: number; tituloDeDado: string | null;
  paraConferir: ReadonlySet<string>; aoMudar: (mapa: MapaDaImportacao, coluna: number) => void;
  ajustes: AjustesDaTabela; aoAjustar: (ajustes: AjustesDaTabela) => void;
  ultimaValidacao: { erros: PreviaDeImportacao['erros']; mapa: MapaDaImportacao } | null;
  soComErro: boolean; aoMudarSoComErro: (v: boolean) => void;
}) {
  const { cores } = useTema();
  const { height: alturaDaJanela } = useWindowDimensions();
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const campos = camposPermitidos(destino, podeSensivel);
  const faltando = faltandoColuna(destino, chave, mapa);
  const nomeDaColuna = (i: number) => colunas.colunas[i] || `Coluna ${i + 1}`;
  const erros = errosNaTabela(ultimaValidacao?.erros ?? [], ultimaValidacao?.mapa ?? {});
  const linhasComErro = erros.linhas.size;
  const todas = linhasDaPlanilha(colunas.amostra, colunas.numerosDasLinhas, linhaDoCabecalho, busca, ajustes, soComErro && linhasComErro > 0 ? erros.linhas : undefined);
  const pag = paginaDaPlanilha(todas, pagina);
  const numeros = colunas.numerosDasLinhas;
  const cortadas = new Set((colunas.celulasCortadas ?? []).map(([posicao, coluna]) => `${numeros?.[posicao] ?? posicao}:${coluna}`));
  const aviso = avisoDoCorte(colunas);
  const total = totalDeAjustes(ajustes);
  const original = (linha: number, coluna: number) => {
    const posicao = numeros ? numeros.indexOf(linha) : linha - primeiraLinhaDeDados(linhaDoCabecalho);
    return colunas.amostra[posicao]?.[coluna] ?? '';
  };
  // Na tela inteira as colunas dividem a largura (entre 200 e 320 px); com muitas colunas, a tabela rola para o lado.
  const livre = larguraDisponivel - LARGURA_DO_NUMERO - LARGURA_DA_ACAO - 4;
  const largura = estreita ? 200 : Math.max(200, Math.min(320, Math.floor(livre / Math.max(1, colunas.colunas.length))));
  // O cabeçalho (o campo de cada coluna) fica parado e as linhas rolam embaixo dele, numa altura que cabe na janela.
  const alturaDasLinhas = Math.max(280, alturaDaJanela - 360);

  return (
    <>
      {faltando.length > 0 ? (
        <Alerta tom="atencao" texto={`Falta escolher a coluna de: ${faltando.join(', ')}.`} />
      ) : null}
      {tituloDeDado ? <Alerta tom="atencao" texto={tituloDeDado} /> : null}
      {colunas.amostra.length > 0 ? (
        <ListaComIcones itens={[
          { icone: Columns3, texto: 'Em cada coluna, confira o campo do sistema; o que ficar em “Não importar” não entra.' },
          ...([...paraConferir].some((c) => mapa[c] != null) ? [{ icone: ScanSearch, texto: 'As marcadas com “Confira” foram sugeridas por um nome parecido.' }] : []),
          { icone: PencilLine, texto: 'Dá para corrigir um valor direto na tabela ou tirar uma linha: o arquivo não muda e a correção vai junto na validação.' },
        ]} />
      ) : <Texto variante="suave">A aba não tem linhas de dados. Volte e confira a aba ou o cabeçalho.</Texto>}
      {!podeSensivel && destino.campos.some((c) => c.sensivel) ? (
        <Texto variante="pequeno">{destino.id === 'cobrancas'
          ? 'O CPF precisa da permissão de ver dados sensíveis e não aparece na lista: o aluno é achado só pelo e-mail.'
          : 'CPF, endereço, objetivo e observações precisam da permissão de dados sensíveis e não aparecem na lista.'}</Texto>
      ) : null}
      <View style={estilos.linha}>
        <View style={estilos.busca}>
          <Campo rotulo="Pesquisar na planilha" valor={busca} aoMudar={(v) => { setBusca(v); setPagina(0); }} autoCorrect={false} placeholder="Texto ou número da linha" />
        </View>
        {linhasComErro > 0 ? (
          <Botao rotulo={soComErro ? 'Mostrar todas as linhas' : `Só as linhas com erro (${linhasComErro})`} tipo="secundario"
            aoTocar={() => { aoMudarSoComErro(!soComErro); setPagina(0); }} />
        ) : null}
      </View>
      {aviso ? <Texto variante="pequeno">{aviso}</Texto> : null}
      {total.celulas > 0 || total.removidas > 0 ? (
        <View style={[estilos.linha, estilos.resumoDosAjustes, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
          <Texto>{[
            total.celulas > 0 ? `${total.celulas} ${total.celulas === 1 ? 'célula corrigida' : 'células corrigidas'}` : null,
            total.removidas > 0 ? `${total.removidas} ${total.removidas === 1 ? 'linha tirada' : 'linhas tiradas'} (${[...ajustes.removidas].sort((a, b) => a - b).join(', ')})` : null,
          ].filter(Boolean).join(' · ')}</Texto>
          {total.removidas > 0 ? (
            <Botao rotulo="Desfazer a última" tipo="fantasma" Icone={Undo2}
              aoTocar={() => aoAjustar(alternarRemovida(ajustes, ajustes.removidas[ajustes.removidas.length - 1]))} />
          ) : null}
          {total.removidas > 1 ? <Botao rotulo="Devolver todas" tipo="fantasma" aoTocar={() => aoAjustar({ ...ajustes, removidas: [] })} /> : null}
        </View>
      ) : null}
      <ScrollView horizontal style={[estilos.tabela, { borderColor: cores.divisor }]}>
        <View>
          <View style={[estilos.linhaDaTabela, { backgroundColor: cores.superficie3, borderBottomColor: cores.borda }]}>
            <View style={estilos.celulaLinha}><Texto variante="rotulo">ID</Texto></View>
            {colunas.colunas.map((_, i) => (
              <View key={i} style={[estilos.celulaCabecalho, { width: largura }]}>
                <Texto variante="pequeno" numberOfLines={1}>{`Coluna “${nomeDaColuna(i)}”`}</Texto>
                <EscolhaSuspensa rotulo="Campo" titulo={`Campo da coluna “${nomeDaColuna(i)}”`} valor={campoDaColuna(mapa, i)}
                  opcoes={opcoesDoCampoDaColuna(campos, mapa, i, nomeDaColuna)} aoMudar={(campo) => aoMudar(escolherCampoDaColuna(mapa, i, campo), i)} />
                {/* Embaixo da lista: as listas de todas as colunas ficam na mesma altura. */}
                {paraConferir.has(campoDaColuna(mapa, i) ?? '') ? <View style={estilos.linhaPequena}><Selo texto="Confira" /></View> : null}
              </View>
            ))}
            <View style={estilos.celulaAcao} />
          </View>
          <ScrollView style={{ maxHeight: alturaDasLinhas }} nestedScrollEnabled>
          {pag.linhas.length === 0 && colunas.amostra.length > 0 ? (
            <Texto variante="suave" style={estilos.semLinhas}>Nenhuma linha com essa busca.</Texto>
          ) : null}
          {pag.linhas.map((linha) => {
            const motivosDaLinha = erros.motivosDaLinha(linha.numero);
            const temErro = erros.linhas.has(linha.numero);
            return (
              <View key={linha.numero} style={[estilos.linhaDaTabela, { borderBottomColor: cores.divisor }]}>
                <View style={estilos.celulaLinha}>
                  <Texto numerico variante={temErro ? 'rotulo' : 'suave'} cor={temErro ? cores.perigo : undefined}>{linha.numero}</Texto>
                  {motivosDaLinha.length > 0 ? <Texto variante="pequeno" cor={cores.perigo} numberOfLines={3}>{motivosDaLinha.join(' ')}</Texto> : null}
                </View>
                {colunas.colunas.map((_, c) => (
                  <CelulaDaPlanilha key={c} largura={largura} linha={linha.numero} coluna={nomeDaColuna(c)}
                    valor={linha.valores[c] ?? ''} ajustada={celulaAjustada(ajustes, linha.numero, c)} cortada={cortadas.has(`${linha.numero}:${c}`)}
                    erro={erros.motivoDaCelula(linha.numero, c)}
                    aoMudar={(v) => aoAjustar(ajustarCelula(ajustes, linha.numero, c, v, original(linha.numero, c)))}
                    aoVoltar={() => aoAjustar(ajustarCelula(ajustes, linha.numero, c, original(linha.numero, c), original(linha.numero, c)))} />
                ))}
                <View style={estilos.celulaAcao}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Tirar a linha ${linha.numero}`} onPress={() => aoAjustar(alternarRemovida(ajustes, linha.numero))}
                    style={(e) => [estilos.lixeira, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
                    <Trash2 size={18} color={cores.perigo} />
                  </Pressable>
                </View>
              </View>
            );
          })}
          </ScrollView>
        </View>
      </ScrollView>
      {pag.total > 1 ? (
        <View style={estilos.linha}>
          <Botao rotulo="Anterior" tipo="secundario" desabilitado={pag.pagina === 0} motivo="Esta é a primeira página." aoTocar={() => setPagina(pag.pagina - 1)} />
          <Texto numerico>{`Página ${pag.pagina + 1} de ${pag.total} · ${todas.length} ${todas.length === 1 ? 'linha' : 'linhas'}`}</Texto>
          <Botao rotulo="Próxima" tipo="secundario" desabilitado={pag.pagina + 1 >= pag.total} motivo="Esta é a última página." aoTocar={() => setPagina(pag.pagina + 1)} />
        </View>
      ) : null}
    </>
  );
}

/**
 * Uma célula da tabela: campo que grava ao sair dele (ou com Enter), sem refazer a tabela a cada tecla. Corrigida,
 * mostra "Corrigida · Voltar ao original"; com erro da última validação, a borda e o motivo em vermelho.
 */
function CelulaDaPlanilha({ largura, linha, coluna, valor, ajustada, cortada, erro, aoMudar, aoVoltar }: {
  largura: number; linha: number; coluna: string; valor: string; ajustada: boolean; cortada: boolean; erro: string | null;
  aoMudar: (valor: string) => void; aoVoltar: () => void;
}) {
  const { cores } = useTema();
  const rotulo = `Linha ${linha}, coluna “${coluna}”`;
  /** O que a pessoa digitou desde a última gravação (nulo = nada). */
  const digitado = useRef<string | null>(null);
  const gravar = () => {
    const t = digitado.current;
    digitado.current = null;
    if (t !== null && t !== valor) aoMudar(t);
  };
  return (
    <View style={[estilos.celula, { width: largura }]}>
      {cortada ? (
        <Texto numberOfLines={2} accessibilityLabel={`${rotulo}: ${valor}. Texto longo: corrija na planilha.`}>{valor}</Texto>
      ) : (
        <TextInput key={valor} defaultValue={valor} accessibilityLabel={rotulo} aria-invalid={!!erro}
          onChangeText={(t) => { digitado.current = t; }} onBlur={gravar} onSubmitEditing={gravar}
          style={[estilos.entrada, {
            color: cores.texto, backgroundColor: cores.campo,
            borderColor: erro ? cores.perigo : ajustada ? cores.texto : cores.bordaCampo, borderWidth: erro || ajustada ? 2 : 1,
          }]} />
      )}
      {erro ? <Texto variante="pequeno" cor={cores.perigo} numberOfLines={3}>{erro}</Texto> : null}
      {ajustada ? (
        <View style={estilos.linhaPequena}>
          <Texto variante="pequeno">Corrigida ·</Texto>
          <Pressable accessibilityRole="button" accessibilityLabel={`Voltar ao original: ${rotulo}`} onPress={aoVoltar} hitSlop={8}>
            <Texto variante="pequeno" style={estilos.link}>Voltar ao original</Texto>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Área do arquivo: vazia ou recusada, a `ui/AreaDeEnvio`; com o arquivo bom, o cartão dele, que também aceita soltar outro. `erro` =
 * recusa da API (ex.: 422 `FORMATO_XLS_ANTIGO`). `tamanho` `grande` (planilha completa, 30/11): a área é alta e o cartão do
 * arquivo não tem moldura (o cartão de fora já é ela).
 */
export function ZonaDeArquivo({ arquivo, aoEscolher, erro, tamanho: porte }: {
  arquivo: ArquivoEscolhido | null; aoEscolher: (arquivo: ArquivoEscolhido) => void; erro?: string | null; tamanho?: 'grande';
}) {
  const { cores } = useTema();
  const grande = porte === 'grande';
  const idDaEntrada = `arquivo-da-planilha-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [convertendoDesktop, setConvertendoDesktop] = useState(false);
  const [erroDesktop, setErroDesktop] = useState<string | null>(null);
  const escolherNativo = () => {
    DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '*/*'], copyToCacheDirectory: true }).then((r) => {
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      if (Platform.OS === 'web' && a.file) aoEscolher({ nome: a.name, tamanho: a.file.size, parte: a.file });
      else aoEscolher({ nome: a.name, tamanho: a.size ?? undefined, parte: { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } });
    });
  };
  const receber = (f: File | undefined) => { if (f) aoEscolher({ nome: f.name, tamanho: f.size, parte: f }); };
  const escolher = () => {
    if (Platform.OS !== 'web') { escolherNativo(); return; }
    (globalThis as { document?: { getElementById: (id: string) => { click: () => void } | null } }).document?.getElementById(idDaEntrada)?.click();
  };
  const problema = arquivo ? motivoDoArquivo(arquivo.nome) ?? erro : null;
  if (ehDesktop() && (!arquivo || problema)) {
    const confirmarDesktop = async (itens: ArquivoPendenteImportacao[]) => {
      const primeiro = itens[0];
      if (!primeiro || convertendoDesktop) return;
      setErroDesktop(null);
      setConvertendoDesktop(true);
      try {
        const escolhido = await converterItemDesktopParaArquivoEscolhido(primeiro);
        aoEscolher(escolhido);
      } catch {
        setErroDesktop('Não foi possível ler o arquivo selecionado. Tente novamente.');
      } finally {
        setConvertendoDesktop(false);
      }
    };
    return (
      <View style={estilos.coluna}>
        <ZonaSoltarArquivos
          multiplos={false}
          filtros={[{ nome: 'Planilhas', extensoes: ['xlsx', 'csv'] }]}
          titulo="Arraste a planilha aqui"
          descricao="XLSX ou CSV · até 900 KB. O arquivo só é enviado após sua confirmação."
          rotuloConfirmar="Usar este arquivo"
          carregando={convertendoDesktop}
          aoConfirmar={confirmarDesktop}
        />
        {erroDesktop ? <Texto cor={cores.perigo} accessibilityLiveRegion="polite">{erroDesktop}</Texto> : null}
        {arquivo && problema ? <Texto cor={cores.perigo} accessibilityLiveRegion="polite">{`${arquivo.nome}: ${problema}`}</Texto> : null}
      </View>
    );
  }
  return (
    <>
      {arquivo && !problema ? <CartaoDoArquivo arquivo={arquivo} semMoldura={grande} aoTrocar={escolher} aoSoltar={receber} /> : (
        <AreaDeEnvio testID="area-da-planilha" Icone={FileUp} oQue="o arquivo" botao="Escolher arquivo" formatos="XLSX ou CSV" limite="até 900 KB" style={grande ? estilos.areaGrande : null}
          aoEscolher={escolher} aoSoltar={([solto]) => receber(solto)} erros={arquivo && problema ? [{ nome: arquivo.nome, motivo: problema }] : []} />
      )}
      {Platform.OS === 'web' ? createElement('input', {
        id: idDaEntrada,
        type: 'file',
        accept: '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'aria-label': 'Arquivo da planilha',
        style: { display: 'none' },
        onChange: (e: Event) => { const alvo = e.target as HTMLInputElement; receber(alvo.files?.[0]); alvo.value = ''; },
      }) : null}
    </>
  );
}

function CartaoDoArquivo({ arquivo, semMoldura, aoTrocar, aoSoltar }: { arquivo: ArquivoEscolhido; semMoldura: boolean; aoTrocar: () => void; aoSoltar: (f: File) => void }) {
  const { cores } = useTema();
  const cartao = useRef<View>(null);
  const porCima = useSoltarArquivos(cartao, ([solto]) => aoSoltar(solto), false);
  return (
    <View ref={cartao} collapsable={false} style={[estilos.arquivo, semMoldura ? estilos.semMoldura : [estilos.zona, { borderColor: porCima ? cores.acao : cores.bordaCampo }],
      { backgroundColor: porCima ? cores.acaoSuave : semMoldura ? 'transparent' : cores.superficie2 }]}>
      <FileSpreadsheet size={28} color={cores.texto} />
      <View style={estilos.textosDoArquivo}>
        <Texto variante="bloco" numberOfLines={2}>{arquivo.nome}</Texto>
        <Texto variante="suave" cor={porCima ? cores.acao : undefined}>{porCima ? 'Solte aqui para trocar' : [tipoDoArquivo(arquivo.nome), tamanhoParaTela(arquivo.tamanho), 'selecionado, ainda não enviado'].filter(Boolean).join(' · ')}</Texto>
      </View>
      <Botao rotulo="Trocar arquivo" tipo="acao" aoTocar={aoTrocar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  // O rodapé do editor alinha à direita; `marginRight: auto` traz a linha de 1400 px para a esquerda, junto do conteúdo.
  rodape: { width: '100%', marginRight: 'auto', flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: espaco(1) },
  linha: { flexDirection: 'row', gap: espaco(1), flexWrap: 'wrap', alignItems: 'center' },
  campo: { gap: espaco(0.5) },
  etapas: { flexDirection: 'row' },
  etapa: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), paddingBottom: espaco(1), paddingRight: espaco(0.5), borderBottomWidth: 2 },
  bolinha: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  nomeDaEtapa: { flexShrink: 1 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  numero: { flexGrow: 1, flexBasis: 140, borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: 2 },
  zona: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, padding: espaco(2) },
  areaGrande: { minHeight: 240 },
  semMoldura: { borderRadius: RAIO },
  arquivo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexWrap: 'wrap' },
  textosDoArquivo: { flex: 1, minWidth: 180, gap: 2 },
  tabela: { borderWidth: 1, borderRadius: RAIO },
  destinos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  marcaDoDestino: { position: 'absolute', top: espaco(1), right: espaco(1) },
  destino: { flexGrow: 1, flexBasis: 150, minHeight: 96, borderWidth: 1, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(1.5) },
  rotuloDoDestino: { fontFamily: fontes.semi, textAlign: 'center' },
  busca: { flexGrow: 1, flexBasis: 260 },
  resumoDosAjustes: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.5) },
  celulaAcao: { width: LARGURA_DA_ACAO, alignItems: 'center', justifyContent: 'center' },
  lixeira: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO },
  entrada: { minHeight: ALVO_TOQUE, borderRadius: RAIO, paddingHorizontal: espaco(1), fontFamily: fontes.normal, fontSize: 15 },
  linhaPequena: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), flexWrap: 'wrap' },
  link: { textDecorationLine: 'underline', fontFamily: fontes.semi },
  semLinhas: { padding: espaco(2) },
  linhaDaTabela: { flexDirection: 'row', borderBottomWidth: 1 },
  celulaLinha: { width: LARGURA_DO_NUMERO, padding: espaco(1), justifyContent: 'center', gap: 2 },
  erros: { gap: espaco(1) },
  grupoDeErro: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  celulaCabecalho: { padding: espaco(1), gap: espaco(0.5) },
  celula: { padding: espaco(0.75), justifyContent: 'center', gap: 2 },
});

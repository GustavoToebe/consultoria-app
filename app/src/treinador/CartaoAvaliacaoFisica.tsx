import { Plus, Send, SlidersHorizontal } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import type { AvaliacaoFisica, CampoDaMedida } from '../api/avaliacaoFisicaTipos';
import type { Marca } from '../api/tipos';
import { avaliacoesFisicasDoAluno, coletasDeAvaliacaoDoAluno, configuracaoDaAvaliacao, consultoria, excluirAvaliacaoFisica, minhasAvaliacoesFisicas, pesosAluno, pesosDoAluno } from '../api/rotas';
import {
  BLOCOS_PADRAO, chaveDaSerie, COMPARAR_MINIMO, medidaEscolhida, opcoesDeMedida, podeBaixarComparativo, seriesDasAvaliacoes,
} from '../dominio/avaliacaoFisica';
import { dataParaTela } from '../dominio/formatos';
import { periodoDesdeOPrimeiro } from '../dominio/historicoDoAluno';
import { noPeriodo, type Periodo } from '../dominio/periodoDaEvolucao';
import { imprimir } from '../pdf/imprimir';
import { logoComoDataUri } from '../pdf/logo';
import { documentoAvaliacaoFisica } from '../pdf/pdfAvaliacaoFisica';
import { contatoDaEquipe, type ContatoDoPdf } from '../pdf/secoes';
import { ColetaDoAluno } from '../aluno/coleta/ColetaDoAluno';
import { useContatoDoPdf } from '../aluno/useContatoDoPdf';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { useRecarregarAoResponder } from '../ui/useRecarregarAoResponder';
import { FolhaBlocos, FolhaPedirColeta } from './avaliacao/BlocosDoFormulario';
import { ColetaDaFicha } from './avaliacao/ColetaDaFicha';
import { graficoDoPdfDasMarcadas, seriesDaEvolucao } from './avaliacao/apresentacao';
import { FolhaComparar } from './avaliacao/CompararAvaliacoes';
import { EvolucaoDaMedida } from './avaliacao/EvolucaoDaMedida';
import { FolhaAvaliacao } from './avaliacao/FolhaAvaliacao';
import { HistoricoDeAvaliacoes } from './avaliacao/HistoricoDeAvaliacoes';
import { useCarregarDaFicha } from './cacheDaFicha';
import { VazioNoPeriodo } from './evolucao/VazioNoPeriodo';

type Props =
  /**
   * Ficha do aluno (equipe): lista, nova, editar, excluir, comparar e baixar o comparativo. `aoRegistrarPeso` avisa quem
   * monta a ficha que um peso foi registrado pela folha da avaliação (o cartão Peso da mesma tela precisa recarregar).
   * `geracaoPeso` (sobe quando outro lugar da tela grava peso) e `metaDoPeso` (a meta do cadastro) entram na chave dos
   * pesos: mudou, os pesos e a cor da meta vêm de novo, sem remontar o cartão (a folha aberta e o que foi digitado ficam).
   */
  | { alunoId: string; alunoNome: string; anonimizado?: boolean; aoRegistrarPeso?: () => void; geracaoPeso?: number; metaDoPeso?: string | null;
    /** O último de uma pilha da Evolução da ficha cresce até a base da mais alta (09/12). */
    esticar?: boolean;
    /** O período único da aba Evolução (22/12): só as avaliações dele; o "Comparar" continua com todas as datas. */
    periodo?: Periodo; aoVerTudo?: () => void }
  /**
   * Histórico do próprio aluno: só leitura, a mesma comparação e o PDF dela (com a marca da sessão). `online` vem do
   * `AlunoProvider` (que a ficha do treinador não tem): sem internet o botão do PDF não aparece.
   */
  | { alunoId?: undefined; alunoNome?: undefined; anonimizado?: undefined; aoRegistrarPeso?: undefined; geracaoPeso?: undefined; metaDoPeso?: undefined; esticar?: undefined; periodo?: undefined; aoVerTudo?: undefined; online?: boolean };

/**
 * Avaliação física (circunferências em cm por data; dado sensível, só na tela). A equipe registra; o aluno só lê. Em cima
 * a "Evolução por medida" (resumo, gráfico e datas de uma medida, ou direito × esquerdo); embaixo o histórico em tabela,
 * com a variação desde a anterior e o "Comparar" de duas datas (com o PDF). A única cor é a da meta do peso do aluno
 * (`metaDoPeso` do registro de peso), no peso, na cintura, no abdômen e no quadril; sem registro de peso, tudo neutro. Sem
 * soma nem interpretação. Regras em `dominio/avaliacaoFisica` e `dominio/comparacaoDeAvaliacoes`. No Histórico do aluno
 * (28/11) não há o bloco "Histórico" (repetia a tabela das datas): a observação abre na linha da tabela da Evolução e o
 * "Comparar" fica ao lado do campo da medida (04/12), sem frase de descrição no topo.
 */
export function CartaoAvaliacaoFisica(p: Props) {
  const { pode, marca: marcaDaSessao, usuario } = useSessao();
  const contatoDaSessao = useContatoDoPdf();
  const { avisar } = useAviso();
  const daEquipe = p.alunoId !== undefined;
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(daEquipe ? `avaliacoes:${p.alunoId}` : 'avaliacoes-aluno',
    () => (daEquipe ? avaliacoesFisicasDoAluno(p.alunoId) : minhasAvaliacoesFisicas()), daEquipe);
  const [editando, setEditando] = useState<AvaliacaoFisica | 'nova' | null>(null);
  const [excluir, setExcluir] = useState<AvaliacaoFisica | null>(null);
  const [erroAcao, setErroAcao] = useState<unknown>(null);
  // Os registros de peso dão o peso da data na folha e a meta efetiva (a cor). Falha aqui é silenciosa: fica neutro e sem a linha do peso.
  // shortcut: segunda busca de /pesos na ficha (o CartaoPeso já busca a mesma lista); trocar por um cache compartilhado se pesar.
  const pesos = useCarregar(daEquipe ? `peso-da-avaliacao:${p.alunoId}:${p.geracaoPeso ?? 0}:${p.metaDoPeso ?? ''}` : 'peso-da-avaliacao-aluno',
    () => (daEquipe ? pesosDoAluno(p.alunoId) : pesosAluno()));
  const meta = pesos.dados?.find((r) => r.metaDoPeso)?.metaDoPeso;
  // Blocos e coletas são só da equipe; falha aqui não derruba o cartão (vale o padrão e não há painel do pedido).
  const config = useCarregar(daEquipe ? 'configuracao-da-avaliacao' : null, configuracaoDaAvaliacao);
  const coletas = useCarregar(daEquipe ? `coletas-de-avaliacao:${p.alunoId}` : null, () => coletasDeAvaliacaoDoAluno(p.alunoId!));
  const aberta = coletas.dados?.find((c) => c.situacao === 'PEDIDA' || c.situacao === 'ENVIADA');
  const blocos = config.dados ?? BLOCOS_PADRAO;
  const [configurando, setConfigurando] = useState(false);
  const [pedindo, setPedindo] = useState(false);
  const [serie, setSerie] = useState<string | null>(null);
  const [comparando, setComparando] = useState(false);
  const [medida, setMedida] = useState<CampoDaMedida | null>(null);
  const [verPar, setVerPar] = useState(true);
  const [incluirGrafico, setIncluirGrafico] = useState(false);
  const [gerando, setGerando] = useState(false);
  const podeGravar = daEquipe && pode('ALUNO_SENSIVEL_ALTERAR') && !p.anonimizado;
  const poucas = (dados?.length ?? 0) < COMPARAR_MINIMO;

  const todas = dados ?? [];
  const { periodo } = p;
  const lista = periodo ? todas.filter((a) => noPeriodo(a.data, periodo)) : todas;
  // A Evolução e o gráfico mostram uma série por vez (mesma origem e unidade): medido e informado não se misturam.
  const disponiveis = seriesDasAvaliacoes(lista);
  const serieAtual = disponiveis.find((s) => s.chave === serie)?.chave ?? disponiveis[0]?.chave;
  const daSerie = lista.filter((a) => chaveDaSerie(a) === serieAtual);
  const opcoes = opcoesDeMedida(daSerie);
  const campo = medidaEscolhida(opcoes, medida);
  const series = campo ? seriesDaEvolucao(daSerie, campo, verPar) : null;
  const semConexao = erro instanceof ErroApi && erro.semConexao;
  useRecarregarAoResponder(daEquipe ? null : erro, recarregar);
  // Equipe sem avaliação: o vazio e a explicação numa frase só, na faixa do cartão (sem selo de período nem corpo).
  const vazioDaEquipe = daEquipe && dados?.length === 0;

  const tentarDeNovo = () => {
    setErroAcao(null);
    recarregar();
  };

  // O erro de uma ação some quando a pessoa abre a Folha, tenta de novo ou salva (não fica um erro velho na tela).
  // Os pesos vêm de novo ao abrir: um peso gravado pelo cartão Peso (que não avisa este cartão) ou em outro aparelho
  // apareceria como "Sem registro de peso nesta data" e o "Registrar peso" daria 409.
  const abrirFolha = (alvo: AvaliacaoFisica | 'nova') => {
    setErroAcao(null);
    setEditando(alvo);
    pesos.recarregar();
  };

  const confirmarExclusao = () => {
    const alvo = excluir;
    setExcluir(null);
    if (!alvo) return;
    setErroAcao(null);
    excluirAvaliacaoFisica(alvo.id, alvo.versao).then(recarregar, (e: unknown) => {
      setErroAcao(e);
      recarregar();
    });
  };

  // O aluno usa a marca que a sessão já tem (a rota `/consultoria` é da equipe); a equipe a busca como sempre.
  const online = p.alunoId === undefined ? p.online === true : true;
  const mostrarBaixar = podeBaixarComparativo({ daEquipe, online, temMarca: marcaDaSessao !== null });
  // Aluno: o "Comparar" fica ao lado do campo da medida (no topo do cartão empurrava o selo do período para duas linhas no celular).
  const comparar = !daEquipe && lista.length ? (
    <Botao rotulo="Comparar" tipo="secundario" aoTocar={() => setComparando(true)}
      desabilitado={poucas} motivo={poucas ? 'Com duas avaliações dá para comparar.' : undefined} />
  ) : null;

  const baixar = (marcadas: string[]) => {
    if (!daEquipe && !marcaDaSessao) return;
    setGerando(true);
    const nome = daEquipe ? p.alunoNome : (usuario?.nome ?? '');
    const doPdf: Promise<{ marca: Marca; contato: ContatoDoPdf }> = daEquipe ? consultoria().then((c) => ({ marca: c.marca, contato: contatoDaEquipe(c) }))
      : Promise.resolve({ marca: marcaDaSessao as Marca, contato: contatoDaSessao });
    doPdf
      .then(async ({ marca, contato }) =>
        imprimir(
          documentoAvaliacaoFisica({
            marca,
            logoDataUri: await logoComoDataUri(marca),
            aluno: nome,
            avaliacoes: todas,
            escolhidas: marcadas,
            meta,
            // Só as datas marcadas (as da tabela do PDF), na medida escolhida.
            grafico: incluirGrafico && campo ? graficoDoPdfDasMarcadas(todas.filter((a) => chaveDaSerie(a) === serieAtual), marcadas, campo, verPar) : undefined,
            emitidoEm: new Date(),
            contato,
          }),
        ),
      )
      .catch((e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(() => setGerando(false));
  };

  return (
    <Cartao
      style={p.esticar ? estilos.esticar : undefined}
      titulo="Avaliação física"
      periodo={dados && !vazioDaEquipe && !periodo ? periodoDesdeOPrimeiro(dados.map((a) => a.data)) : undefined}
      descricao={vazioDaEquipe ? 'Nenhuma avaliação registrada. Circunferências e fotos, por data.'
        : daEquipe && !periodo ? 'Circunferências e fotos, por data.' : undefined}
      aoLadoDoTitulo={!periodo ? undefined : vazioDaEquipe ? null : <DicaDeTexto rotulo="Sobre a avaliação física" texto="Circunferências e fotos, por data. O Comparar usa qualquer data, também de fora do período." />}
      acoes={podeGravar ? (
        <>
          <Botao rotulo="Configurar blocos" tipo="fantasma" Icone={SlidersHorizontal} desabilitado={!config.dados} aoTocar={() => setConfigurando(true)} />
          <Botao rotulo="Pedir nova coleta" tipo="secundario" Icone={Send} desabilitado={!!aberta || !config.dados}
            motivo={aberta ? 'Já há um pedido aberto.' : undefined} aoTocar={() => setPedindo(true)} />
          <Botao rotulo="Nova avaliação" tipo="acao" Icone={Plus} aoTocar={() => abrirFolha('nova')} />
        </>
      ) : null}>
      {erro && !semConexao ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={tentarDeNovo} /> : null}
      {semConexao ? <Texto variante="suave">Sem conexão.</Texto> : null}
      {erroAcao ? <MensagemErro texto={textoDoErro(erroAcao)} /> : null}
      {!dados && carregando ? <Esqueleto cartoes={1} texto="Carregando avaliações" /> : null}
      {daEquipe && aberta ? (
        <ColetaDaFicha key={aberta.id} alunoId={p.alunoId} coleta={aberta} avaliacoes={todas} podeGravar={podeGravar}
          aoMudar={() => { coletas.recarregar(); recarregar(); }} />
      ) : null}
      {daEquipe ? null : <ColetaDoAluno />}
      {!daEquipe && dados && dados.length === 0 ? <Texto variante="suave">Nenhuma avaliação registrada.</Texto> : null}
      {todas.length && !lista.length ? <VazioNoPeriodo texto="Nenhuma avaliação neste período." aoVerTudo={p.aoVerTudo} /> : null}
      {lista.length ? (
        <View style={estilos.corpo}>
          {daEquipe ? <Texto variante="bloco" nivel={3}>Evolução por medida</Texto> : null}
          {disponiveis.length > 1 ? (
            <ChipsDeUmaOpcao rotulo="Valores" opcoes={disponiveis.map((s) => ({ valor: s.chave, rotulo: s.rotulo }))} valor={serieAtual!} aoMudar={setSerie} />
          ) : null}
          {campo && series ? (
            <EvolucaoDaMedida key={serieAtual} avaliacoes={daSerie} daEquipe={daEquipe} opcoes={opcoes} campo={campo} aoEscolher={setMedida}
              series={series} verPar={verPar} aoVerPar={setVerPar} meta={meta} acao={comparar}
              comparar={daEquipe ? { aoTocar: () => setComparando(true), motivo: poucas ? 'Com duas avaliações dá para comparar.' : undefined } : undefined} />
          ) : comparar}
          {daEquipe ? (
            <HistoricoDeAvaliacoes avaliacoes={lista} todasAsDatas={todas} meta={meta} podeGravar={podeGravar} aoEditar={abrirFolha} aoExcluir={setExcluir} />
          ) : null}
        </View>
      ) : null}
      {comparando && todas.length ? (
        <FolhaComparar
          alunoId={daEquipe ? p.alunoId : null}
          avaliacoes={todas}
          meta={meta}
          aoFechar={() => setComparando(false)}
          pdf={mostrarBaixar ? {
            gerando,
            aoBaixar: baixar,
            grafico: series ? (series.b ? `${series.a.rotulo} e ${series.b.rotulo.toLowerCase()}` : series.nome) : null,
            incluirGrafico,
            aoIncluirGrafico: setIncluirGrafico,
          } : null}
        />
      ) : null}
      {editando && daEquipe ? (
        <FolhaAvaliacao
          alunoId={p.alunoId}
          config={blocos}
          aoMudarFotos={recarregar}
          avaliacao={editando === 'nova' ? null : editando}
          avaliacoes={todas}
          // Enquanto a conferência da abertura não volta, nada (o `PesoDaData` não afirma "sem registro" com a lista velha).
          // Na troca de chave (o peso que a própria folha gravou sobe a geração) a lista já é a nova, do `definir`: fica.
          pesos={pesos.erro || (pesos.carregando && !pesos.dadosDeOutraChave) ? null : (pesos.dados ?? null)}
          meta={meta}
          aoPesoRegistrado={(registros) => {
            // O peso entra na lista na hora; as avaliações vêm de novo porque o `pesoKg` delas é do servidor.
            pesos.definir(registros);
            recarregar();
            p.aoRegistrarPeso?.();
          }}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            setErroAcao(null);
            recarregar();
          }}
          aoConflito={(e) => {
            // Outra pessoa mudou a avaliação: fecha, mostra a mensagem da API e busca a lista de novo (a versão aberta ficou velha).
            setEditando(null);
            setErroAcao(e);
            recarregar();
          }}
        />
      ) : null}
      {configurando && config.dados ? (
        <FolhaBlocos config={config.dados} aoFechar={() => setConfigurando(false)}
          aoSalvar={(nova) => { config.definir(nova); setConfigurando(false); avisar('Blocos salvos.', 'sucesso'); }} />
      ) : null}
      {pedindo && daEquipe && config.dados ? (
        <FolhaPedirColeta alunoId={p.alunoId} config={config.dados} aoFechar={() => setPedindo(false)}
          aoPedido={(programada) => {
            setPedindo(false);
            avisar(programada ? 'Reavaliação programada.' : 'Coleta pedida ao aluno.', 'sucesso');
            coletas.recarregar();
          }} />
      ) : null}
      {/* Sem avaliação não há o que excluir; montado, o painel daria corpo ao cartão vazio (`Cartao` conta os filhos). */}
      {vazioDaEquipe ? null : <PainelConfirmacao
        visivel={excluir !== null}
        titulo="Excluir esta avaliação física?"
        mensagem={excluir ? `Avaliação de ${dataParaTela(excluir.data)}. As medidas saem; o registro de peso continua.` : undefined}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setExcluir(null)}
      />}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  corpo: { gap: espaco(2) },
});

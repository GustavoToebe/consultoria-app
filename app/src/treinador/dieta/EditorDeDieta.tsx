import { router, useLocalSearchParams } from 'expo-router';
import { ChevronsDownUp, ChevronsUpDown, NotebookTabs, Plus, ShoppingCart } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { listarAlimentos, listarErgogenicos, suplementoDaResposta } from '../../api/rotas';
import type { Alimento, ConteudoDieta, Receita, Refeicao, ResultadoValidacao } from '../../api/tipos';
import { uidsComProblema } from '../../dominio/caminhos';
import type { AbaDosComplementos } from '../../dominio/complementosDaDieta';
import { LARGURA_TOTAL_NA_ULTRALARGA, larguraDoTotalNaColuna } from '../../dominio/colunasDaDieta';
import { comNomesPadrao, itensSemValorNoTotal, nomeDaOpcao, novaRefeicao, normalizarDieta, reletrarOpcoes } from '../../dominio/dieta';
import { abaDoProblema, complementosNoIndice, type EscolhaDaDieta, escolhaValida } from '../../dominio/indiceDaDieta';
import { mover, remover, substituir } from '../../dominio/editorTreino';
import { proximaSelecao } from '../../dominio/inspetorDoTreino';
import { moverPara } from '../../dominio/reordenar';
import { SUBTITULO_DO_MODELO, tituloDoModelo, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { mudarRefeicoesDaSecao, refeicoesDaSecao, secoesDaDieta, variacaoAberta } from '../../dominio/variacoesDaDieta';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { AlcaDeArraste, ItemArrastavel, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useRolagem } from '../../ui/RolagemComTopo';
import { useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { CartaoCicloNoPeriodo } from '../ciclo/CicloNaFicha';
import { AtualizacaoDoPlano } from '../plano/AtualizacaoDoPlano';
import { BarraDesfazer, type Desfazer } from '../plano/BarraDesfazer';
import type { PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { ComColunas } from '../plano/ColunasDoEditor';
import { FaixaDoPlanoDoAluno, useNomeDoAluno } from '../plano/FaixaDoPlano';
import { ItemDaListaDoEditor } from '../plano/ItemDaListaDoEditor';
import { FixoAbaixoDaBarra, mostrarAbaixoDaBarra, TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { BarraDoModeloDoEditor } from '../plano/TopoModelo';
import { BarraDoPlano, ProblemasDoPlano } from '../plano/TopoPlano';
import { trilhaDoPlano } from '../plano/trilha';
import { usePlanoEditor } from '../plano/usePlanoEditor';
import { VoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { AcoesDoModeloDoEditor } from '../treino/AcoesDoModelo';
import { ESPERA_DA_SELECAO } from '../treino/ContadoresDoTreino';
import { CartaoRefeicao, idDaRefeicao, resumoDaRefeicao, tituloDaRefeicao } from './CartaoRefeicao';
import { ComplementoNoEditor, ComplementosDaDieta } from './ComplementosDaDieta';
import { ConfiguracaoDoPlanoDaDieta } from './ConfiguracaoDoPlanoDaDieta';
import { type FolhaDaDieta, FolhasDaDieta } from './FolhasDaDieta';
import { ItemDoComplemento } from './ItemDoComplemento';
import { LapisDoNome, NomeDoModeloDeDieta } from './NomeDoModeloDeDieta';
import { TotalDoDia } from './TotalDoDia';
import { VariacoesNoTopo } from './VariacoesDaDieta';

/**
 * Editor do plano de dieta, no formato dos PDFs do Saraiva. Os valores dos itens vêm da biblioteca e são gravados no item;
 * o total do dia soma só a opção A de cada refeição. O topo segue a ordem do editor de treino (pasta, problemas, contexto,
 * configuração) e depois vêm o total, as refeições e os complementos. Cabeçalho (30/11, receita do treino): no modelo, o
 * nome é o título com o lápis e, na web a partir de 768 px, estado e ações na mesma faixa grudada (`AcoesDoModeloDoEditor`);
 * no plano do aluno, o cabeçalho e a `BarraDoPlano` do treino do aluno. Dias da semana, variação e água moram na
 * "Configuração do plano" recolhida (com o resumo à vista); as abas das variações e o aviso dos dias ficam fora, à vista. Com 960 px de conteúdo (`TelaDoEditor colunas`), as
 * refeições viram uma lista à esquerda e a escolhida abre inteira à direita (inspetor); os complementos (30/11) entram
 * nesse índice depois das refeições e abrem no mesmo lugar (`ComplementoNoEditor`). A prévia do aluno é uma só, a dieta
 * inteira no "Ver como o aluno" (D7 de 01/12: no cabeçalho do modelo; no plano do aluno, na `BarraDoPlano`). Abaixo disso,
 * os cartões empilhados que abrem e fecham e, no fim, o cartão dos complementos com abas; da faixa `larga` em diante (1600 de área) o total do dia vira a 3ª coluna, fixa ao rolar, e as três
 * preenchem a largura (`larguraDoTotalNaColuna`). O modelo de uma refeição só fica sempre empilhado e aberto. Com variações por dia, total, refeições e
 * folhas agem na variação aberta (`secao`): toda escrita passa por `mudarRefeicoesDaSecao` com o uid dela, nunca na raiz.
 */
export default function EditorDeDieta({ modelo = false, unica = false, receita }: { modelo?: boolean; unica?: boolean; receita?: Receita }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Ao abrir: nome vazio vira "Refeição N" e o modelo não leva data de início (C57, C59; o campo nem aparece nele).
  const abrirConteudo = (c: unknown): ConteudoDieta => {
    const d = comNomesPadrao(normalizarDieta(c));
    return modelo ? { ...d, dataInicio: null } : d;
  };
  const editor = usePlanoEditor<ConteudoDieta>('dieta', id, abrirConteudo, modelo);
  const nomeDoAluno = useNomeDoAluno(modelo ? null : editor.estado?.plano.alunoId);
  const alimentosComuns = useCarregar('biblioteca-alimentos', () => listarAlimentos()).dados ?? [];
  const { pode } = useSessao();
  // Sem BIBLIOTECA_LER a API recusa a lista: nem pede, e o botão "Suplemento da biblioteca" some.
  const veBiblioteca = pode('BIBLIOTECA_LER');
  const suplementosAlimento = useCarregar(veBiblioteca ? 'biblioteca-suplementos-alimento' : null, () => listarAlimentos(undefined, 'SUPLEMENTO')).dados ?? [];
  const suplementosDaBiblioteca = suplementosAlimento.map(suplementoDaResposta);
  const alimentos = [...alimentosComuns, ...suplementosAlimento];
  // Medicação e ergogênicos é dado sensível: sem ERGOGENICO_LER a lista nem é pedida; modelos nunca a levam.
  const veErgogenicos = !modelo && pode('ERGOGENICO_LER');
  const editaErgogenicos = veErgogenicos && pode('ERGOGENICO_ALTERAR');
  const ergogenicosDaBiblioteca = useCarregar(veErgogenicos && editaErgogenicos ? 'biblioteca-ergogenicos' : null, () => listarErgogenicos()).dados ?? [];
  const porId = new Map<string, Alimento>(alimentos.map((a) => [a.id, a]));
  // O que a coluna do editor mostra em duas colunas: uma refeição (a que sumiu da lista cai na primeira) ou um complemento
  // (da raiz: trocar de variação não o tira); `escolhaValida` resolve.
  const [escolha, setEscolha] = useState<EscolhaDaDieta | null>(null);
  const escolherRefeicao = (uid: string) => setEscolha({ tipo: 'refeicao', uid });
  // Variação aberta (dieta por dia); a que sumiu (excluída, desfeita, modelo aplicado) cai na primeira.
  const [abertaUid, setAbertaUid] = useState<string | null>(null);
  const [problemas, setProblemas] = useState<ResultadoValidacao | null>(null);
  // "Ir ao primeiro" que atinge Suplementação ou Outros: o cartão deles é sem estado de fora, então reabre remontando.
  const [irAoComplemento, setIrAoComplemento] = useState<{ uids: string[]; vez: number } | null>(null);
  const [folha, setFolha] = useState<FolhaDaDieta | null>(null);
  // `refeicaoDaOpcao`/`indiceDaRefeicao`: onde o aviso aparece empilhado (no lugar do que saiu, para o Desfazer ficar à vista).
  const [desfazer, setDesfazer] = useState<(Desfazer<ConteudoDieta> & OndeDesfazer) | null>(null);
  // Porção da embalagem dos produtos escolhidos nesta abertura, só para referência ao escrever a dose (não é gravada).
  const [porcoes, setPorcoes] = useState<Record<string, string>>({});
  // Largura medida da linha das colunas (lista | refeição | total): decide a 3ª coluna (`larguraDoTotalNaColuna`).
  const [linhaDasColunas, setLinhaDasColunas] = useState<number | null>(null);
  // "Editar nome" do modelo; e a configuração remonta aberta (por `key`) quando é preciso mostrar algo de dentro dela
  // (variação nova sem dia, problema de variação ou de campo da raiz no "ir ao primeiro").
  const [editandoNome, setEditandoNome] = useState(false);
  const [aberturaDaConfiguracao, setAberturaDaConfiguracao] = useState(0);
  const abrirConfiguracao = () => setAberturaDaConfiguracao((n) => n + 1);
  // Modelo na web com o menu lateral: título, estado e ações numa faixa só, grudada (como o modelo de treino).
  const cabecalhoUnico = useCabecalhoUnico();

  const estado = editor.estado;
  // Refeições da seção que o editor mostra: a raiz sem variações, senão a variação aberta (antes do hook, que não pode
  // ficar depois do retorno do carregamento).
  const aberta = estado ? variacaoAberta(estado.conteudo, abertaUid) : null;
  // A única seção abre sozinha (D2); a que chega depois (outra variação, refeição de modelo) entra fechada. Nova, erro e desfazer abrem à mão.
  const refeicoesAbertas = useSecoesAbertas((estado ? refeicoesDaSecao(estado.conteudo, aberta?.uid ?? null) : []).map((r) => r.uid));
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo="Plano de dieta" voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }

  const c = estado.conteudo;
  // A seção que o editor mostra: a raiz sem variações (`null`), senão a variação aberta.
  const secao = aberta?.uid ?? null;
  const refs = refeicoesDaSecao(c, secao);
  const temRefeicao = secoesDaDieta(c).some((s) => s.refeicoes.length > 0);
  const naSecao = (a: ConteudoDieta, fn: (r: Refeicao[]) => Refeicao[]) => mudarRefeicoesDaSecao(a, secao, fn);
  const comErro = uidsComProblema(c, (problemas?.erros ?? []).map((p) => p.caminho));
  // Toda mudança (menos digitar no Nome da refeição, que o cartão manda direto) sai com "Refeição N" nos nomes vazios:
  // refeição nova, de modelo ou de desfazer nunca chega ao rascunho sem nome (C57; o validador recusa "Refeição sem nome").
  const mudar = (parcial: Partial<ConteudoDieta>) => editor.alterarConteudo((a) => comNomesPadrao({ ...a, ...parcial }));
  const mudarRefeicoes = (fn: (r: ConteudoDieta['refeicoes']) => ConteudoDieta['refeicoes']) =>
    editor.alterarConteudo((a) => comNomesPadrao(naSecao(a, fn)));
  const comDesfazer = (rotulo: string, mudanca: (a: ConteudoDieta) => ConteudoDieta, onde: OndeDesfazer = {}) => {
    setDesfazer({ rotulo, conteudo: c, variacao: secao, ...onde });
    editor.alterarConteudo((a) => comNomesPadrao(mudanca(a)));
  };

  const titulo = modelo ? tituloDoModelo(unica ? 'REFEICAO' : 'PLANO_DIETA') : tituloDoPlanoDoAluno('dieta', nomeDoAluno);
  // No modelo o nome é o título (o tipo fica na trilha); sem nome, o título genérico e o campo aberto.
  const nomeDoModelo = modelo ? estado.titulo.trim() : '';
  // D7 (01/12): no modelo, um único "Ver como o aluno" no cabeçalho (o plano do aluno o tem na `BarraDoPlano`): a dieta
  // inteira no de dieta e, no de uma refeição (pedido de 01/12), só a refeição na aba Dieta do aluno.
  const previaDoModelo = (): PreviaDoPlano => ({ tipo: 'dieta', estado, refeicao: unica });
  const cabecalho = modelo
    ? <Cabecalho titulo={nomeDoModelo || titulo} subtitulo={SUBTITULO_DO_MODELO} descricao="O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo." trilha={trilhaDoPlano(true, estado.plano.alunoId, titulo)} voltar="/treinador/planejamento"
        aoLadoDoTitulo={nomeDoModelo && !editandoNome ? <LapisDoNome aoTocar={() => setEditandoNome(true)} /> : undefined}
        acoesNaLinha={cabecalhoUnico} acoes={cabecalhoUnico ? <AcoesDoModeloDoEditor editor={editor} receita={receita} previa={previaDoModelo} /> : undefined} />
    : <Cabecalho titulo={titulo} descricao="Monte as refeições, os alimentos e a suplementação em rascunho. O aluno só vê o que você publica, e cada publicação vira uma versão." trilha={trilhaDoPlano(false, estado.plano.alunoId, titulo)} subtitulo={estado.plano.titulo} voltar={`/treinador/alunos/${estado.plano.alunoId}`} />;
  const semValor = itensSemValorNoTotal(refs);
  const escolhaAtual = escolhaValida(escolha, refs.map((r) => r.uid), veErgogenicos);
  const escolhida = escolhaAtual.tipo === 'refeicao' ? refs.find((r) => r.uid === escolhaAtual.uid) : undefined;
  /** Abre (empilhado) e escolhe (duas colunas) a refeição; a rolagem, quando há, é de quem chama. */
  const abrirRefeicao = (uid: string) => { escolherRefeicao(uid); refeicoesAbertas.abrir(uid); };
  // Os complementos (o cartão com abas empilhado e o da coluna do editor) recebem o mesmo.
  const dosComplementos = {
    conteudo: c, aoMudar: mudar, comDesfazer, porcoes, veBiblioteca, veErgogenicos, editaErgogenicos,
    aoEscolherDaBiblioteca: (tipo: 'suplemento' | 'ergogenico') => setFolha({ tipo }),
  };
  const adicionarRefeicao = () => {
    const nova = novaRefeicao();
    mudarRefeicoes((r) => [...r, nova]);
    abrirRefeicao(nova.uid);
    return nova.uid;
  };

  // O único lugar de adicionar: no fim da lista (PC) ou dos cartões (celular), como o "Adicionar próximo exercício" do treino.
  const adicionar = unica ? null : (
    <BlocoAdicionar titulo="Adicionar próxima refeição" descricao="Comece em branco ou acrescente uma refeição pronta dos modelos.">
      <BotaoAdicionarRefeicao aoAdicionar={adicionarRefeicao} />
      <BotaoDoBloco rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={() => setFolha({ tipo: 'modelos' })} />
    </BlocoAdicionar>
  );

  const barra = desfazer ? (
    <BarraDesfazer
      key="desfazer"
      desfazer={desfazer}
      aoDesfazer={() => {
        const anterior = desfazer.conteudo;
        setDesfazer(null);
        // A refeição removida volta como estava: o estado de abertas a esqueceu quando ela saiu da lista.
        if (desfazer.reabrir) refeicoesAbertas.abrir(desfazer.reabrir);
        editor.alterarConteudo(() => anterior);
      }}
      aoFechar={() => setDesfazer(null)}
    />
  ) : null;

  return (
    <TelaDoEditor
      colunas={!unica}
      cabecalhoGrudado={modelo}
      cabecalho={cabecalho}
      barra={modelo ? (cabecalhoUnico ? null : <BarraDoModeloDoEditor editor={editor} receita={receita} previa={previaDoModelo} />) : <BarraDoPlano tipo="dieta" editor={editor} aoProblemas={setProblemas} />}>
      {/* Plano de uma pasta: volta à Folha dela e lê a atualização sem perder o rascunho (reunião de 30/10). */}
      {!modelo && estado.plano.pastaId ? (
        <LinhaDeAcoes>
          <VoltarParaAPasta alunoId={estado.plano.alunoId} pastaId={estado.plano.pastaId} />
          <AtualizacaoDoPlano alunoId={estado.plano.alunoId} pastaId={estado.plano.pastaId} />
        </LinhaDeAcoes>
      ) : null}
      {modelo ? null : <ProblemasDoPlano editor={editor} problemas={problemas} aoProblemas={setProblemas}
        aoIrAoPrimeiro={(uids) => {
          // Com variações, abre antes a primeira variação com problema (nela ou numa refeição dela).
          const alvo = secoesDaDieta(c).find((s) => (s.uid !== null && uids.includes(s.uid)) || s.refeicoes.some((r) => uids.includes(r.uid)));
          if (alvo?.uid) setAbertaUid(alvo.uid);
          const comProblema = (alvo?.refeicoes ?? refs).filter((r) => uids.includes(r.uid)).map((r) => r.uid);
          // Duas colunas: a refeição com problema vai à coluna do editor; senão, o complemento (Suplementação, Outros).
          const complemento = abaDoProblema(c, uids, veErgogenicos);
          if (comProblema[0]) escolherRefeicao(comProblema[0]);
          else if (complemento) setEscolha({ tipo: 'complemento', aba: complemento });
          // Problema da própria variação (dias, nome) ou de um campo da raiz (água, objetivo): o campo mora na configuração.
          if (uids.length === 0 || (alvo?.uid != null && uids.includes(alvo.uid) && comProblema.length === 0)) abrirConfiguracao();
          refeicoesAbertas.abrir(comProblema);
          setIrAoComplemento((p) => ({ uids, vez: (p?.vez ?? 0) + 1 }));
        }} />}
      {/* Contexto (de quem é o plano, o ciclo da aluna) junto; depois o plano; depois as refeições. */}
      {/* No modelo o aviso do molde vai no subtítulo do cabeçalho (28/11, como no treino e no `EditorModelo`). */}
      {modelo ? null : (
        <View style={estilos.grupo}>
          <FaixaDoPlanoDoAluno tipo="dieta" alunoId={estado.plano.alunoId} />
          <CartaoCicloNoPeriodo alunoId={estado.plano.alunoId} inicio={estado.plano.inicio} fim={estado.plano.fim} />
        </View>
      )}
      {modelo ? <NomeDoModeloDeDieta editor={editor} aberto={editandoNome} aoConcluir={() => setEditandoNome(false)} /> : null}
      {unica ? null : (
        <ConfiguracaoDoPlanoDaDieta key={`configuracao-${aberturaDaConfiguracao}`} aberta={aberturaDaConfiguracao > 0} editor={editor} modelo={modelo}
          aoMudar={mudar} variacao={aberta} aoAbrirVariacao={setAbertaUid}
          comDesfazer={(rotulo, mudanca) => comDesfazer(rotulo, mudanca, { secao: 'variacoes' })} />
      )}
      {unica ? null : (
        <VariacoesNoTopo conteudo={c} aberta={aberta} comProblema={comErro} aoAbrir={setAbertaUid} aoCriar={abrirConfiguracao}
          comDesfazer={(rotulo, mudanca) => comDesfazer(rotulo, mudanca, { secao: 'variacoes' })}
          aviso={desfazer?.secao === 'variacoes' ? barra : undefined} />
      )}
      <ComColunas>{(duas, tres) => {
        const totalDoDiaEl = (
          <TotalDoDia refeicoes={refs} rotulo={aberta?.rotulo} semValor={semValor} aoAbrirRefeicao={abrirRefeicao} />
        );
        // Da faixa `larga` em diante (medida na própria linha), o total vira a 3ª coluna e as três preenchem a largura;
        // antes da primeira medida vale o palpite da `TelaDoEditor` (ultralarga em Automática), para não pular no 1º quadro.
        const larguraDoTotal = linhaDasColunas === null ? (tres ? LARGURA_TOTAL_NA_ULTRALARGA : null) : larguraDoTotalNaColuna(linhaDasColunas);
        // Não depende do que está na coluna do editor: escolher um complemento não tira o total do lugar.
        const totalNaColuna = duas && refs.length > 0 && larguraDoTotal !== null;
        // Empilhadas, várias refeições abertas empurravam o aviso do topo para fora da janela. Opção removida: o aviso fica
        // na refeição dela (se ela está aberta); refeição removida: no lugar dela. Em duas colunas e no resto, no topo.
        const avisoNaRefeicao = !duas && desfazer?.refeicaoDaOpcao !== undefined
          && refs.some((r) => r.uid === desfazer.refeicaoDaOpcao && (unica || refeicoesAbertas.estaAberta(r.uid)));
        // A posição só vale na variação de onde a refeição saiu; em outra, o aviso vai para o topo da lista.
        const avisoNoLugar = !duas && desfazer?.indiceDaRefeicao !== undefined && desfazer.variacao === secao
          ? Math.min(desfazer.indiceDaRefeicao, refs.length) : null;
        // Item de complemento removido: o aviso fica no cartão dos complementos (empilhado) ou no complemento aberto na
        // coluna do editor; com uma refeição aberta ali, no topo da lista.
        const avisoNosComplementos = desfazer?.secao === 'complementos' && (!duas || escolhaAtual.tipo === 'complemento');
        const vazio = <Vazio texto={aberta ? 'Nenhuma refeição nesta variação ainda. Adicione a primeira ou comece de um modelo pronto.' : 'Nenhuma refeição ainda. Adicione a primeira ou comece de um modelo pronto.'} />;
        const cartao = (r: ConteudoDieta['refeicoes'][number], ri: number, noInspetor: boolean) => (
          <CartaoRefeicao
            key={r.uid}
            refeicao={r}
            posicao={ri}
            total={refs.length}
            aberta={noInspetor || unica || refeicoesAbertas.estaAberta(r.uid)}
            comProblema={comErro}
            alimentos={porId}
            aviso={avisoNaRefeicao && desfazer?.refeicaoDaOpcao === r.uid ? barra : undefined}
            avisoDoAlimento={desfazer?.doAlimento}
            aoAbrir={noInspetor || unica ? undefined : () => refeicoesAbertas.alternar(r.uid)}
            // Direto, sem o nome padrão: apagar o Nome para digitar outro não pode preencher na hora (preenche ao sair do campo).
            aoMudar={(nova) => editor.alterarConteudo((a) => naSecao(a, (lista) => substituir(lista, ri, nova)))}
            aoSairDoNome={() => { if (refs.some((x) => x.nome.trim() === '')) editor.alterarConteudo(comNomesPadrao); }}
            preencher={noInspetor}
            aoRemoverOpcao={(oi) => comDesfazer(`${nomeDaOpcao(r.opcoes[oi]?.rotulo ?? String(oi + 1))} removida.`, (a) =>
              naSecao(a, (lista) => substituir(lista, ri, { ...lista[ri], opcoes: reletrarOpcoes(remover(lista[ri].opcoes, oi)) })),
              { refeicaoDaOpcao: r.uid })}
            aoRemoverItem={(oi, ii, nomeItem) => comDesfazer(`Alimento “${nomeItem}” removido.`, (a) =>
              naSecao(a, (lista) => substituir(lista, ri, {
                ...lista[ri],
                opcoes: substituir(lista[ri].opcoes, oi, {
                  ...lista[ri].opcoes[oi],
                  itens: remover(lista[ri].opcoes[oi].itens, ii),
                }),
              })),
              { refeicaoDaOpcao: r.uid, doAlimento: true })}
            aoMover={(d) => mudarRefeicoes((lista) => mover(lista, ri, d))}
            aoRemover={unica ? undefined : () => {
              const depois = remover(refs, ri);
              if (escolhida) {
                const proxima = proximaSelecao(refs.map((x) => x.uid), depois.map((x) => x.uid), escolhida.uid);
                setEscolha(proxima ? { tipo: 'refeicao', uid: proxima } : null);
              }
              comDesfazer(`Refeição “${r.nome || ri + 1}” removida.`, (a) => naSecao(a, (lista) => remover(lista, ri)),
                { indiceDaRefeicao: ri, reabrir: refeicoesAbertas.estaAberta(r.uid) ? [r.uid] : undefined });
            }}
            aoSalvarModelo={unica ? undefined : () => setFolha({ tipo: 'salvarRefeicao', indice: ri })}
            aoEscolherAlimento={(opcao) => setFolha({ tipo: 'alimento', refeicao: ri, opcao })}
            aoTrocarAlimento={(uid) => setFolha({ tipo: 'trocar', refeicao: ri, uid })}
          />
        );
        return <>
          {totalNaColuna ? null : totalDoDiaEl}
          <View style={estilos.cabecalhoRefeicoes}>
            <Texto variante="bloco" nivel={2}>Refeições ({refs.length})</Texto>
            <LinhaDeAcoes>
              {/* Secundário (30/11): só consulta, não cria nada; a cor de ação fica no "Adicionar refeição". */}
              <Botao rotulo="Lista de compras" tipo="secundario" Icone={ShoppingCart} desabilitado={!temRefeicao}
                motivo="Adicione uma refeição primeiro." aoTocar={() => setFolha({ tipo: 'compras' })} />
              {/* Em duas colunas a escolhida já está aberta: não há o que abrir todas. */}
              {!duas && !unica && refs.length > 1 ? (
                <Botao rotulo={refeicoesAbertas.todasAbertas ? 'Fechar todas' : 'Abrir todas'} tipo="fantasma" Icone={refeicoesAbertas.todasAbertas ? ChevronsDownUp : ChevronsUpDown}
                  aoTocar={refeicoesAbertas.todasAbertas ? refeicoesAbertas.fecharTodas : refeicoesAbertas.abrirTodas} />
              ) : null}
            </LinhaDeAcoes>
          </View>
          {avisoNaRefeicao || avisoNoLugar !== null || desfazer?.secao === 'variacoes' || avisoNosComplementos ? null : barra}
          {refs.length === 0 && !duas ? vazio : null}
          {duas ? (
            <View style={estilos.colunas} onLayout={(e) => setLinhaDasColunas(Math.round(e.nativeEvent.layout.width))}>
              {/* A lista gruda abaixo da barra com a altura do conteúdo (09/12, sem faixa vazia embaixo dela), como o total. */}
              <FixoAbaixoDaBarra rola style={estilos.lista} testID="coluna-lista-dieta">
                {refs.length === 0 ? vazio : (
                  <ListaDeRefeicoes refs={refs} escolhidaUid={escolhida?.uid ?? null} comErro={comErro} aoEscolher={(uid) => { escolherRefeicao(uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }}
                    aoSoltar={(de, para) => {
                      const anterior = c;
                      mudarRefeicoes((lista) => moverPara(lista, de, para));
                      return () => editor.alterarConteudo(() => anterior);
                    }} />
                )}
                {adicionar}
                <ListaDosComplementos conteudo={c} veErgogenicos={veErgogenicos} escolhida={escolhaAtual.tipo === 'complemento' ? escolhaAtual.aba : null}
                  aoEscolher={(aba) => { setEscolha({ tipo: 'complemento', aba }); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />
              </FixoAbaixoDaBarra>
              <View style={estilos.inspetor} nativeID={ID_DO_INSPETOR}>
                {escolhida ? cartao(escolhida, refs.indexOf(escolhida), true) : escolhaAtual.tipo === 'complemento' ? (
                  <ComplementoNoEditor {...dosComplementos} preencher aba={escolhaAtual.aba} aviso={desfazer?.secao === 'complementos' ? barra : undefined} />
                ) : null}
              </View>
              {totalNaColuna ? <FixoAbaixoDaBarra rola style={[estilos.colunaTotal, { width: larguraDoTotal }]} testID="coluna-total-dieta">{totalDoDiaEl}</FixoAbaixoDaBarra> : null}
            </View>
          ) : <>
            {refs.flatMap((r, ri) => (ri === avisoNoLugar ? [barra, cartao(r, ri, false)] : [cartao(r, ri, false)]))}
            {avisoNoLugar === refs.length ? barra : null}
            {adicionar}
            {/* Empilhado não há índice: os complementos ficam no cartão com abas, depois das refeições. O modelo de uma
                refeição só não os tem (seriam descartados ao aplicar o modelo numa dieta). */}
            {unica ? null : <ComplementosDaDieta {...dosComplementos} aviso={desfazer?.secao === 'complementos' ? barra : undefined} irPara={irAoComplemento} />}
          </>}
        </>;
      }}</ComColunas>
      <FolhasDaDieta
        folha={folha}
        abrir={setFolha}
        fechar={() => setFolha(null)}
        conteudo={c}
        refeicoes={refs}
        temRefeicao={temRefeicao}
        naSecao={naSecao}
        titulo={estado.titulo}
        modelo={modelo}
        unica={unica}
        nomeDoAluno={nomeDoAluno}
        planoId={id}
        salvar={editor.salvar}
        alimentos={alimentos}
        suplementos={suplementosDaBiblioteca}
        ergogenicos={ergogenicosDaBiblioteca}
        mudar={mudar}
        mudarRefeicoes={mudarRefeicoes}
        comDesfazer={comDesfazer}
        aoPorcao={(uid, porcao) => setPorcoes((atual) => ({ ...atual, [uid]: porcao }))}
      />
    </TelaDoEditor>
  );
}

/**
 * Lista (mestre) das refeições em duas colunas: um item por refeição, com a alça de arrastar (arrastar, 18/11). Soltar
 * leva a refeição pela mesma regra das setas (`moverPara`, de uma casa em uma); as setas ficam no ⋯ da refeição.
 */
function ListaDeRefeicoes({ refs, escolhidaUid, comErro, aoEscolher, aoSoltar }: {
  refs: Refeicao[];
  /** Nulo: um complemento está na coluna do editor. */
  escolhidaUid: string | null;
  comErro: ReadonlySet<string>;
  aoEscolher: (uid: string) => void;
  aoSoltar: (de: number, para: number) => () => void;
}) {
  const arraste = useArrasteDaLista({ total: refs.length, aoSoltar });
  return (
    <View style={estilos.itens} role="group" accessibilityLabel="Refeições do plano">
      {refs.map((r, ri) => {
        const tituloDaLinha = tituloDaRefeicao(r, ri);
        const resumo = resumoDaRefeicao(r);
        const problema = comErro.has(r.uid);
        return (
          <ItemArrastavel key={r.uid} arraste={arraste} indice={ri}>
            <ItemDaListaDoEditor numero={ri + 1} titulo={tituloDaLinha} linha={resumo} escolhido={r.uid === escolhidaUid}
              comProblema={problema} selo={problema ? { texto: 'Corrigir', tipo: 'perigo' } : undefined}
              rotulo={`Refeição ${ri + 1} de ${refs.length}: ${tituloDaLinha}${problema ? ', corrigir' : ''}. ${resumo}`}
              aoEscolher={() => aoEscolher(r.uid)} alca={<AlcaDeArraste arraste={arraste} indice={ri} />} />
          </ItemArrastavel>
        );
      })}
    </View>
  );
}

/**
 * Os complementos no índice (30/11), depois das refeições e do "Adicionar próxima refeição": Orientações, Observações,
 * Suplementação e, com `ERGOGENICO_LER`, Outros, com a contagem e o que falta (`dominio/indiceDaDieta`). Tocar abre o
 * complemento na coluna do editor.
 */
function ListaDosComplementos({ conteudo, veErgogenicos, escolhida, aoEscolher }: {
  conteudo: ConteudoDieta;
  veErgogenicos: boolean;
  escolhida: AbaDosComplementos | null;
  aoEscolher: (aba: AbaDosComplementos) => void;
}) {
  return (
    <View style={estilos.complementos}>
      <Texto variante="bloco" nivel={2}>Complementos</Texto>
      <View style={estilos.itens} role="group" accessibilityLabel="Complementos do plano">
        {complementosNoIndice(conteudo, veErgogenicos).map((item) => (
          <ItemDoComplemento key={item.aba} item={item} escolhido={item.aba === escolhida} aoEscolher={() => aoEscolher(item.aba)} />
        ))}
      </View>
    </View>
  );
}

/** Id (web) da coluna do editor em duas colunas: escolher no índice rola até ela ficar logo abaixo da barra. */
const ID_DO_INSPETOR = 'inspetor-da-dieta';

/**
 * "Adicionar refeição" e a rolagem até a refeição nova (C61): o cartão novo nasce abaixo do botão e o campo Nome ficava
 * cortado na borda de baixo. Um componente à parte porque o `useRolagem` só vale dentro da `TelaDoEditor`. Na web a barra
 * grudada fica dentro da rolagem (`mostrarAbaixoDaBarra`); no nativo o alvo é o cartão (`AlvoDeRolagem chave={uid}`).
 */
function BotaoAdicionarRefeicao({ aoAdicionar }: { aoAdicionar: () => string }) {
  const { rolarAte } = useRolagem();
  return (
    <BotaoDoBloco rotulo="Adicionar refeição" tipo="acao" Icone={Plus} aoTocar={() => {
      const uid = aoAdicionar();
      // Depois de o cartão abrir (o `rolarAte` já espera um pouco por conta própria).
      if (Platform.OS === 'web') setTimeout(() => mostrarAbaixoDaBarra(idDaRefeicao(uid), true), ESPERA_DA_SELECAO);
      else rolarAte([uid]);
    }} />
  );
}

/**
 * De onde saiu o que o "Desfazer" devolve: a refeição da opção removida ou a posição da refeição removida (na `variacao`
 * que estava aberta; `null` = dieta sem variação), ou a seção do editor.
 */
interface OndeDesfazer {
  refeicaoDaOpcao?: string;
  /** Na refeição da opção, foi um alimento que saiu: o aviso fica depois da lista, não acima da opção. */
  doAlimento?: boolean;
  indiceDaRefeicao?: number;
  /** Refeição removida que estava aberta: o "Desfazer" a abre de novo. */
  reabrir?: string[];
  variacao?: string | null;
  secao?: 'complementos' | 'variacoes';
}

/** O anel de foco do `global.css` (2 px a 2 px do controle), que a coluna que rola por dentro cortaria. */
const FOLGA_DO_FOCO = 4;

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1.5) },
  // Lista (mestre) estreita: o inspetor fica com o resto (a opção aberta, em abas desde 19/11, tem uns 668 px em 1280 com o menu aberto).
  // `stretch` (30/11, correções): o cartão da coluna do editor termina na linha da coluna mais alta (regra de mesma altura
  // dos cartões numa linha), em vez de deixar 300 a 950 px vazios embaixo dele e acabar antes do "Total do dia".
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  // 248 px de base (20/11 era 260, antes 280: a tabela de alimentos aparece em 1280 com o menu aberto; 25/11, a coluna
  // "Fibras (g)" numa linha só pediu mais 14 px); quase não cresce: a sobra vai à refeição.
  // Não estica até a linha (precisa ser mais baixa que ela para grudar ao rolar). A folga de 4 px, com a margem negativa
  // (a coluna fica no mesmo lugar), deixa o anel de foco do `global.css` inteiro dentro da rolagem por dentro.
  lista: { flexGrow: 1, flexShrink: 0, flexBasis: 248 + 2 * FOLGA_DO_FOCO, maxWidth: 400 + 2 * FOLGA_DO_FOCO, gap: espaco(2), alignSelf: 'flex-start', padding: FOLGA_DO_FOCO, margin: -FOLGA_DO_FOCO },
  itens: { gap: espaco(1) },
  // Os complementos são outro grupo do índice: o dobro do vão entre os itens acima deles.
  complementos: { gap: espaco(1), marginTop: espaco(1) },
  // A refeição fica com a sobra, sem teto (25/11: com o total ao lado, as três colunas preenchem a largura do conteúdo, sem
  // faixa vazia à direita); o peso 1000 deixa a lista quase parada nos 248.
  inspetor: { flexGrow: 1000, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  // Largura do total por faixa em `larguraDoTotalNaColuna` (400 na larga, 460 na ultralarga).
  // O total NÃO estica: precisa ser mais baixo que a linha para grudar 16 px abaixo da barra ao rolar (esticado até a
  // linha, o `sticky` não tinha para onde andar e o total rolava junto com a refeição).
  colunaTotal: { flexShrink: 0, alignSelf: 'flex-start' },
  cabecalhoRefeicoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
});

import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Import, NotebookTabs, Pencil } from 'lucide-react-native';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { listarExercicios } from '../../api/rotas';
import type { AlternativaDeExercicio, ConteudoTreino, ExercicioPlano, Receita, ResultadoValidacao, Sessao } from '../../api/tipos';
import { adicionarAlternativa, alternativasDepoisDaTroca } from '../../dominio/alternativasDoExercicio';
import { exerciciosForaDaBiblioteca, foraDaBiblioteca, textoDoVinculo, vincularNaBiblioteca } from '../../dominio/adicionarNaBiblioteca';
import { sessaoTodaSimples } from '../../dominio/abasDasSessoes';
import { semPerfilDoExercicio } from '../../dominio/perfilDeResistencia';
import { trocarEmTodasAsSessoes } from '../../dominio/trocarEmTodasAsSessoes';
import { uidsComProblema } from '../../dominio/caminhos';
import {
  alterarGrupoDaSessao,
  desfazerGrupo,
  gruposDaSessao,
  inserirExerciciosApos,
  juntarAoGrupo,
  moverExercicio,
  moverGrupoDeExercicios,
  removerExercicio,
  tirarDoGrupo,
  type ExerciciosEGrupos,
  type MudancaDoGrupo,
} from '../../dominio/combinacoes';
import { limparAquecimentoDasSessoes, limparAquecimentoDoTreino } from '../../dominio/camposDoAquecimento';
import {
  comModalidade,
  mover,
  normalizarTreino,
  novaSessao,
  novoExercicio,
  sessaoSelecionadaDepois,
  substituir,
  trocaApagaSeries,
} from '../../dominio/editorTreino';
import { modoDeTrazer, textoDoResumo, trazerParaOEditor } from '../../dominio/importarTreinoDeTexto';
import { proximaSelecao, serieDoProblema } from '../../dominio/inspetorDoTreino';
import { destinosDoMover, moverParaOutraSessao } from '../../dominio/moverParaOutraSessao';
import type { AbaDaOrigem } from '../../dominio/trazerPronto';
import { moverPara, reordenarPorPassos } from '../../dominio/reordenar';
import { validarTreino } from '../../dominio/validacaoDoTreino';
import { PaineisRedimensionaveis } from '../../desktop/PaineisRedimensionaveis';
import { ehDesktop } from '../../plataforma/ambiente';
import { resumoDoTreino } from '../../dominio/volumeDoTreino';
import { rotuloDaMudancaNoTreino } from '../../dominio/rotuloDaMudanca';
import { adicionarSemana } from '../../dominio/adicionarSemana';
import { comSemana, daSemana, MAXIMO_DE_SEMANAS, quantasSemanas, removerSemana, rotuloDaSemana, semanaDoCaminho, semanaDoUid, semanaValida, todasAsSessoes } from '../../dominio/semanasDoTreino';
import { AbasDeSemanaDoTreino } from './AbasDeSemanaDoTreino';
import { useAtalhosDeDesfazer } from '../../ui/useAtalhosDeDesfazer';
import { SobreOModeloDoEditor, TopoDoModeloDoEditor } from '../../treinador/plano/TopoModelo';
import type { PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { ProblemasDoPlano, TopoDoPlano } from '../plano/TopoPlano';
import { mostrarAbaixoDaBarra, TelaDoEditor, useCabecalhoUnico } from '../plano/TelaDoEditor';
import { ColunaDoResumo } from './ColunaDoResumo';
import { ComColunas } from '../plano/ColunasDoEditor';
import { usePlanoEditor } from '../../treinador/plano/usePlanoEditor';
import { CartaoExercicio, idDoExercicio } from '../../treinador/treino/CartaoExercicio';
import { EditorDoGrupo, GrupoNaLista } from '../../treinador/treino/CartaoGrupo';
import { novoUid } from '../../dominio/uid';
import { CartaoSessao } from '../../treinador/treino/CartaoSessao';
import { FolhaBiblioteca } from '../../treinador/treino/FolhaBiblioteca';
import { CuidadosNoAlto } from '../../ui/AlertaDeCuidado';
import { ComCuidadosDoAluno } from './ComCuidadosDoAluno';
import { FolhaAdicionarNaBiblioteca, type AoVincularNaBiblioteca } from './FolhaAdicionarNaBiblioteca';
import { useSessao } from '../../sessao/SessaoProvider';
import { FolhaCriarGrupo } from '../../treinador/treino/FolhaCriarGrupo';
import { FolhaTrazerTreino } from '../../treinador/treino/FolhaTrazerTreino';
import { criarGrupoPronto, dicaDoGrupo, motivoSemGrupo, vizinhosQuePodemEntrar } from '../../treinador/treino/acoesDeGrupo';
import { juntarProblemas, problemasDoExercicio, problemasDoGrupo } from '../../treinador/treino/problemasDaSessao';
import { ALVO_TOQUE, espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { useTema } from '../../tema/TemaProvider';
import { escalar } from '../../dominio/preferencias';
import { esperandoEscolha } from '../../dominio/cardio';
import { nomeDaCombinacao } from '../../dominio/metodologia';
import { descansoSoDoGrupo } from '../../dominio/textoDoGrupo';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { useVoltarParaAPasta } from '../plano/VoltarParaAPasta';
import { AlcaDeArraste, type ForaDaLista, ItemArrastavel, ListaArrastavel, useDestinosDeArraste } from '../../ui/ArrasteDaLista';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { ContextoDosBlocosNovos, useBlocosNovos } from './blocosNovos';
import { cargaPendente } from './cargaDaSerie';
import { ConfiguracaoDoTreino } from './ConfiguracaoDoTreino';
import { AvisoDoAquecimento } from './AvisoDoAquecimento';
import { BotaoDaValidacao, ContadoresDoTreino, ESPERA_DA_SELECAO, ID_DA_CONFIGURACAO, idDaSessao } from './ContadoresDoTreino';
import { estadoDaSessao, type PrimeiraPendencia } from '../../dominio/editorDeTreino';
import { ResumoDaSemana } from './ResumoDaSemana';
import { ResumoDaSessao } from './ResumoDaSessao';
import { SessaoVazia } from './SessaoVazia';
import { SimplesSessaoVazia } from './SimplesSessaoVazia';
import { SegmentoDoModo, useModoDoEditor } from './ModoDoEditor';
import { folhaDaPendencia, ListaSimples, useColunaDireitaDoSimples, type FolhaDoSimples } from './ListaSimples';
import { campoDoProblema } from './CamposDaLinhaSimples';
import { focarCampoDaLinha } from './LinhaDoExercicioSimples';
import { deOndeHerdar, herdarDoDeCima } from '../../dominio/modoSimples';
import { linhaDaPendencia } from '../../dominio/listaSimples';
import { EscolhaDoExercicio } from './EscolhaDoExercicio';
import { FolhasDoTreino, type FolhaDoTreino } from './FolhasDoTreino';
import { ID_DO_INSPETOR, InspetorDoExercicio, type PropsDoInspetor } from './InspetorDoExercicio';
import { pontosDaSessao, type PontoParaRevisar } from '../../dominio/pontosParaRevisar';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDaListaDeExercicios, ListaDeExercicios } from './ListaDeExercicios';
import { SeletorDeSessoes } from './SeletorDeSessoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DOS_EXERCICIOS, useResumoNaSessao } from '../plano/cacheDosPlanos';
import { cabecalhoDoPlanoDoAluno, ConteudoDaMoldura, EditorCarregando, useEstadoDaAba } from '../plano/MolduraDoEditor';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { gerarPdfDoPlano } from '../gerarPdf';
import { TelaDaVisualizacao, visibilidadeDoEstado } from '../plano/TelaDaVisualizacao';
import { textoDoErro } from '../../ui/erros';
import { Tela } from '../../ui/Tela';
import { SUBTITULO_DO_MODELO, tituloDoModelo, tituloDoPlanoDoAluno } from '../../dominio/planoDoAluno';
import { subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { CartaoDasProximasSemanas } from '../ciclo/CicloNaFicha';
import { FaixaDoPlanoDoAluno, useNomeDoAluno } from '../plano/FaixaDoPlano';
import { trilhaDoPlano } from '../plano/trilha';

/** Exercício alvo da folha; `exercicio` nulo = um novo, depois do escolhido (`inserirNovos`), criado só quando se escolhe algo. `cardio` = o item é de cardio. */
type Alvo = { sessao: number; exercicio: number | null; cardio?: boolean };
/**
 * `alternativa`: a folha da biblioteca para uma alternativa de troca do exercício `exercicioUid` da sessão `sessao`.
 * `busca` da biblioteca: o termo digitado na sessão vazia do modo Simples, já na busca ao abrir.
 */
type FolhaAberta = FolhaDoTreino | { tipo: 'biblioteca'; alvo: Alvo; busca?: string } | { tipo: 'grupo' } | { tipo: 'alternativa'; sessao: number; exercicioUid: string }
  // "Adicionar à biblioteca" (D6, 14/12): os exercícios fora da biblioteca que a folha oferece (um, do cartão; vários, do Resumo).
  | { tipo: 'adicionarBiblioteca'; exercicios: ExercicioPlano[] };

/** Troca de exercício da biblioteca que apagaria as séries (de ou para cardio): espera a confirmação. */
interface TrocaPendente {
  sessaoUid: string;
  exercicioUid: string;
  novo: ExercicioPlano;
  apagadas: number;
  /** As alternativas saem junto (são do tipo antigo). */
  alternativasApagadas: number;
  /** O exercício que sai tem perfil de resistência: a troca o apaga. */
  perdeOPerfil: boolean;
}

/** "Trocar em todas as sessões" esperando a confirmação; `trocados` e `sessoes` são a prévia da contagem. */
interface TrocaEmTodas {
  principalId: string;
  principalNome: string;
  nova: AlternativaDeExercicio;
  trocados: number;
  sessoes: number;
  /** O exercício que sai tem perfil de resistência: a troca o apaga. */
  perdeOPerfil: boolean;
}

const contar = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/**
 * Visualização = o editor em leitura (14/12, `docs/planos/leitura-pelo-editor-e-mobilidade-14-12.md`): a casca é a
 * `TelaDaVisualizacao` (selo "Somente leitura", "Ver como o aluno", PDF e "Editar" só para quem pode); o corpo é o mesmo
 * do editor, sem campos nem ações de escrita, sem validação e sempre no modo Avançado.
 */
export interface LeituraDoTreino {
  /** O ⓘ do título: o que esta tela mostra. */
  descricao: string;
  /** O editor do item, só para quem tem o `*_ALTERAR`; nulo = sem "Editar". */
  editar: Href | null;
  /** Antes da Configuração do plano (o "Sobre o modelo" da visualização do modelo). */
  antes?: ReactNode;
}

const semEfeito = () => undefined;

/** Editor do plano de treino: a tela mais importante do treinador. Com `leitura`, a visualização (o mesmo layout, só para ler). */
export default function EditorDeTreino({ modelo = false, unica = false, receita, leitura }: { modelo?: boolean; unica?: boolean; receita?: Receita; leitura?: LeituraDoTreino }) {
  const { id, colar } = useLocalSearchParams<{ id: string; colar?: string }>();
  const { avisar } = useAviso();
  // "Trazer pronto" (22/12): a janela abre pelo botão ou, vinda do atalho da Importação, já na chegada e em "Colar texto"
  // (`?colar=1`, consumido ao abrir para o voltar não ter passo sobrando).
  const [trazendo, setTrazendo] = useState<AbaDaOrigem | null>(null);
  // As abas das sessões, onde um exercício arrastado também cai.
  const abasDasSessoes = useDestinosDeArraste();
  useEffect(() => {
    if (colar !== '1') return;
    let vivo = true;
    void Promise.resolve().then(() => { if (!vivo) return; setTrazendo('texto'); router.setParams({ colar: undefined }); });
    return () => { vivo = false; };
  }, [colar]);
  // O histórico do editor dá nome a cada alteração pela diferença (R1128-C08): "Desfazer: Tipo da série trocado".
  const editorBruto = usePlanoEditor<ConteudoTreino>('treino', id, normalizarTreino, modelo, rotuloDaMudancaNoTreino);
  // Em leitura a escrita para na raiz: nenhuma alteração chega ao rascunho (nem um handler esquecido), sem atalhos de desfazer.
  const editorDoPlano: typeof editorBruto = leitura ? { ...editorBruto, alterarConteudo: semEfeito, alterar: semEfeito, desfazer: semEfeito, refazer: semEfeito } : editorBruto;
  useAtalhosDeDesfazer(editorDoPlano.desfazer, editorDoPlano.refazer);
  const { pode, migracaoAssistidaHabilitada } = useSessao();
  // Treino por semanas (docs/planos/treino-semanas-14-12.md): a tela edita uma semana por vez. `editor` é a vista dela (o
  // conteúdo de uma semana só, que o resto da tela já sabe ler, gravado de volta por `comSemana`); `editorDoPlano` é o plano
  // inteiro (salvar, publicar, validar, PDF, pendências e as ações "em todas as sessões"). Sem semanas, os dois são o mesmo.
  const [semanaEscolhida, setSemanaEscolhida] = useEstadoDaAba('semana', 0);
  const conteudoDoPlano = editorBruto.estado?.conteudo ?? null;
  const semana = conteudoDoPlano && !unica ? semanaValida(conteudoDoPlano, semanaEscolhida) : 0;
  const vistaDaSemana = useMemo(() => (conteudoDoPlano ? daSemana(conteudoDoPlano, semana) : null), [conteudoDoPlano, semana]);
  const editor = editorNaSemana(editorDoPlano, vistaDaSemana, semana);
  // O plano na tela ou, enquanto ele chega, o resumo já conhecido (listas da pasta): o topo da moldura troca na hora.
  const resumoGuardado = useResumoNaSessao('treino', modelo ? undefined : id);
  const planoNaTela = editor.estado?.plano ?? resumoGuardado;
  const nomeDoAluno = useNomeDoAluno(modelo ? null : planoNaTela?.alunoId);
  const config = editor.estado?.conteudo.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  // Exercício escolhido na sessão aberta (`selecionadaUid` é o da sessão). Duas colunas: o do inspetor, nunca vazio com
  // exercício na sessão. Uma coluna: o único aberto; nulo = todos fechados. Uid que saiu da sessão vale como o primeiro.
  const [exercicioSelecionadoUid, setExercicioSelecionadoUid] = useEstadoDaAba<string | null>('exercicio', null);
  // Aba de séries aberta por exercício (D8): uid de uma série do grupo. Fica aqui para o "ir ao primeiro" e a receita abrirem a certa.
  // Nada abre por padrão (11/12): trocar de exercício ou de sessão esquece (`fecharSeries`); a pendência abre depois de escolher.
  const [grupoAbertoPorExercicio, setGrupoAbertoPorExercicio] = useState<Record<string, string | null>>({});
  const fecharSeries = () => setGrupoAbertoPorExercicio({});
  const abrirGrupo = (exercicioUid: string, serieUid: string | null) => setGrupoAbertoPorExercicio((a) => ({ ...a, [exercicioUid]: serieUid }));
  // Grupo de exercícios escolhido (superset, circuito...): a edição dele vai ao inspetor (duas colunas) ou abre embaixo da
  // linha do grupo (empilhado). Escolher um exercício limpa; uid que saiu da sessão vale como nenhum.
  const [grupoEscolhidoUid, setGrupoEscolhidoUid] = useEstadoDaAba<string | null>('grupo', null);
  // Depois de qual exercício o próximo entra: o que a pessoa escolheu ou o último dos que acabou de adicionar. O que a tela
  // escolhe sozinha (o primeiro no inspetor, o vizinho do excluído) não conta. Vale enquanto há exercício escolhido.
  const [ancoraUid, setAncoraUid] = useEstadoDaAba<string | null>('ancora', null);
  // Resultado do servidor (Validar, Publicar) com o conteúdo a que se refere: ao editar, as marcas dele saem e ficam só as da validação local.
  const [servidor, setServidor] = useState<{ resultado: ResultadoValidacao; para: ConteudoTreino } | null>(null);
  // Depois da primeira tentativa de salvar, validar ou publicar, `validarTreino` roda a cada edição: erros por campo e avisos, sem bloquear.
  const [verificando, setVerificando] = useState(false);
  // Bloco de cardio recém-criado não nasce vermelho; publicar, validar, salvar o modelo ou ir à pendência o faz mostrar o erro.
  const blocosNovos = useBlocosNovos();
  const [trocaPendente, setTrocaPendente] = useState<TrocaPendente | null>(null);
  const [trocaEmTodas, setTrocaEmTodas] = useState<TrocaEmTodas | null>(null);
  const [folha, setFolha] = useState<FolhaAberta | null>(null);
  // Uma sessão aparece por vez. Se o uid sumiu (desfazer, recarregar), vale a primeira.
  const [selecionadaUid, setSelecionadaUid] = useEstadoDaAba<string | null>('sessao', null);
  // Miniatura da demonstração: vem da biblioteca, pelo vínculo `exercicioId`. Sem permissão ou sem internet, fica sem miniatura.
  // No cache da sessão: a troca entre os editores não busca a biblioteca de novo (o seletor a pré-carrega).
  // Na visualização, só para quem pode ler a biblioteca (sem ela, sem grupo muscular nem miniatura).
  const biblioteca = useCarregarDaSessao(leitura && !pode('BIBLIOTECA_LER') ? null : CHAVE_DOS_EXERCICIOS, () => listarExercicios());
  const demonstracoes = new Map((biblioteca.dados ?? []).map((x) => [x.id, { imagens: x.imagens, imagemPropriaEm: x.imagemPropriaEm, videoProprio: x.videoProprio, grupoMuscular: x.grupoMuscular, equipamento: x.equipamento ?? null, medidasDeCardio: x.medidasDeCardio ?? null }]));
  // O grupo muscular da biblioteca, para o Resumo da sessão e o da semana (a mesma regra, `resumoDoTreino`).
  const grupoMuscularDe = (e: ExercicioPlano) => (e.exercicioId ? demonstracoes.get(e.exercicioId)?.grupoMuscular ?? null : null);

  const conteudoDaTela = conteudoDoPlano;
  // A validação local roda sempre para o estado das pendências ("Sem pendências" certo antes do 1º salvar); as marcas
  // nos campos só aparecem depois da primeira tentativa de salvar, validar, publicar ou de ir à pendência.
  const validacaoSempre = useMemo(() => (conteudoDaTela ? validarTreino(conteudoDaTela) : null), [conteudoDaTela]);
  const validacaoLocal = verificando ? validacaoSempre : null;
  // "Editar nome" do modelo; e a configuração remonta aberta (por `key`) quando a pendência é um campo dela.
  const [editandoNome, setEditandoNome] = useState(false);
  // Pendência num campo da Configuração do plano: remonta o cartão aberto (`vez`) e foca o campo do caminho.
  const [aberturaDaConfiguracao, setAberturaDaConfiguracao] = useState({ vez: 0, caminho: null as string | null });
  const abrirConfiguracao = (caminho: string | null) => setAberturaDaConfiguracao((a) => ({ vez: a.vez + 1, caminho }));
  // Simples · Avançado (docs/planos/modo-simples-do-editor.md): só a forma de ver; a URL guarda o modo, o conteúdo não muda.
  const { modo, mudar: mudarModo } = useModoDoEditor();
  const simples = !leitura && modo === 'SIMPLES';
  // Lista única do Simples (docs/planos/modo-simples-lista-unica.md): coluna da direita (resumo e prévia) a partir de 1440 px,
  // e o pedido de abrir a folha de um exercício ("Ir à pendência" de nome, vídeo, observação ou alternativa).
  const colunaDireitaDoSimples = useColunaDireitaDoSimples();
  const [pedidoDeFolha, setPedidoDeFolha] = useState<{ uid: string; qual: FolhaDoSimples } | null>(null);
  // O balão do ⓘ do seletor do modo aberto: a linha que o leva sobe de camada (as abas das sessões vêm depois no DOM).
  const [dicaDoModo, setDicaDoModo] = useState(false);
  // Plano do aluno e modelo na web com o menu lateral (10/12): trilha, título, ações e estado numa faixa só, que rola com a
  // página; no celular, o cabeçalho rola e a barra fica fixa. Plano aberto pela pasta volta a ela.
  const cabecalhoUnico = useCabecalhoUnico();
  const pasta = useVoltarParaAPasta(planoNaTela?.alunoId ?? '', modelo ? null : planoNaTela?.pastaId);
  // Plano do aluno (10/12): trilha pela pasta ("Pasta 08/12–22/12", nunca com travessão; sem período, "Pasta sem período"),
  // título e a frase "Este treino é só deste aluno…" no ⓘ do título; o nome do plano só quando diz algo além do título.
  const doAluno = cabecalhoDoPlanoDoAluno('treino', planoNaTela, nomeDoAluno, pasta);
  // A validação do topo (10/12, como na dieta): "Validar" simples até o primeiro resultado do servidor nesta abertura
  // (Validar, ou Publicar recusado); depois, o botão de estado das pendências. Salvar que falha não liga.
  const [validou, setValidou] = useState(false);
  // "Adicionar à biblioteca" só aparece a quem pode alterar a biblioteca (a folha cria o exercício por `POST /exercicios`).
  const podeAdicionar = !leitura && pode('BIBLIOTECA_ALTERAR');
  const unidade = useUnidadeDeCarga();

  const estado = editor.estado;
  if (!estado && leitura) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho {...(modelo ? { titulo: 'Modelo', voltar: '/treinador/planejamento' as const } : doAluno)} />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate(modelo ? '/treinador/planejamento' : '/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }
  if (!estado && !modelo) {
    return <EditorCarregando tipo="treino" plano={planoNaTela} cabecalho={doAluno} erro={editor.erroCarga} tentarDeNovo={editor.recarregar} tresDesde="larga" />;
  }
  if (!estado) {
    return (
      <Tela bordas={['top']} largura={LARGURA_EDITOR}>
        <Cabecalho titulo="Plano de treino" voltar="/treinador/alunos" />
        {editor.erroCarga ? <MensagemErro texto={textoDoErro(editor.erroCarga)} erro={editor.erroCarga} tentarDeNovo={editor.recarregar}
          acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : <Esqueleto />}
      </Tela>
    );
  }

  const c = estado.conteudo;
  const cheio = editorDoPlano.estado?.conteudo ?? c;
  // O resultado do servidor vale só para o conteúdo validado: editou, o cartão volta à validação local (não fica velho).
  const problemas = servidor && servidor.para === cheio ? servidor.resultado : null;
  const errosDoServidor = problemas?.erros ?? [];
  // A tela da semana lê os problemas dela com o caminho de uma semana só (`sessoes[i]…`); os das outras semanas ficam na aba.
  const errosVivos = naSemanaAberta(juntarProblemas(validacaoLocal?.erros ?? [], errosDoServidor), cheio, semana);
  // O botão da validação conta o plano inteiro (todas as semanas): "Pronto para publicar" só sem erro em nenhuma.
  const errosDoPlano = juntarProblemas(validacaoSempre?.erros ?? [], errosDoServidor);
  // Semanas com erro (o ícone na aba, sempre, como o botão): pelo caminho `semanas[w].…`, da validação local e do servidor.
  const semanasComErro = new Set(errosDoPlano.map((p) => semanaDoCaminho(p.caminho)).filter((w): w is number => w !== null));
  // A carga ainda vazia é pendência (selo âmbar "Falta a carga" no exercício), não borda vermelha nem ponto na sessão; o bloco de
  // cardio recém-criado que só espera a escolha, também não.
  const comErro = uidsComProblema(c, errosVivos.filter((p) => !cargaPendente(c, p.caminho) && !esperandoEscolha(c, p.caminho, blocosNovos.novos)).map((p) => p.caminho));
  // O "Validar", o "Salvar rascunho", o "Publicar" e o "Salvar modelo" ligam a validação local antes de agir; nenhum é travado por ela.
  const comVerificacao = {
    ...editorDoPlano,
    salvar: () => { setVerificando(true); if (modelo) blocosNovos.conferir(); return editorDoPlano.salvar(); },
    validar: () => { setVerificando(true); blocosNovos.conferir(); return editorDoPlano.validar(); },
    publicar: (...args: Parameters<typeof editorDoPlano.publicar>) => { setVerificando(true); blocosNovos.conferir(); return editorDoPlano.publicar(...args); },
  };
  const indiceSelecionado = Math.max(0, c.sessoes.findIndex((x) => x.uid === selecionadaUid));
  const sessaoAtual = c.sessoes[indiceSelecionado] ?? null;
  const uidsDaSessao = sessaoAtual?.exercicios.map((e) => e.uid) ?? [];
  /** O escolhido de verdade: em uma coluna, nulo continua nulo (tudo fechado); uid que saiu da sessão vira o primeiro. */
  const escolhidoEm = (duas: boolean) =>
    duas || exercicioSelecionadoUid !== null ? proximaSelecao(uidsDaSessao, uidsDaSessao, exercicioSelecionadoUid) : null;
  /** Uma coluna: tocar no aberto fecha; tocar em outro abre só ele (e fecha o grupo aberto). */
  const alternar = (uid: string) => { setGrupoEscolhidoUid(null); fecharSeries(); setAncoraUid(uid); setExercicioSelecionadoUid(escolhidoEm(false) === uid ? null : uid); };
  const escolherExercicio = (uid: string) => { setGrupoEscolhidoUid(null); if (uid !== escolhidoEm(true)) fecharSeries(); setAncoraUid(uid); setExercicioSelecionadoUid(uid); };
  const grupoEscolhido = sessaoAtual?.grupos.find((g) => g.uid === grupoEscolhidoUid && sessaoAtual.exercicios.some((e) => e.grupoUid === g.uid)) ?? null;
  /** Duas colunas: o grupo vai ao inspetor. Empilhado: tocar no aberto fecha; abrir o grupo fecha o exercício aberto. */
  const escolherGrupo = (uid: string, duas: boolean) => {
    if (duas) { setGrupoEscolhidoUid(uid); return; }
    setExercicioSelecionadoUid(null);
    setGrupoEscolhidoUid(grupoEscolhido?.uid === uid ? null : uid);
  };
  const sessoesComProblema = new Set(c.sessoes.filter((x) => comErro.has(x.uid) || x.exercicios.some((e) => comErro.has(e.uid))).map((x) => x.uid));
  /** Resultado da validação: com erro, abre a primeira sessão que precisa de correção. */
  const aoProblemas = (r: ResultadoValidacao | null) => {
    setServidor(r ? { resultado: r, para: cheio } : null);
    if (r?.erros.length) {
      const uids = uidsComProblema(cheio, r.erros.map((p) => p.caminho));
      // Sem erro na semana aberta, vai à primeira semana que tem.
      const daAberta = new Set(todasAsSessoes(c).flatMap((s) => [s.uid, ...s.exercicios.map((e) => e.uid)]));
      const outra = [...uids].some((u) => daAberta.has(u)) ? null : semanaDoUid(cheio, uids);
      if (outra !== null) setSemanaEscolhida(outra);
      setSelecionadaUid(sessaoSelecionadaDepois(daSemana(cheio, outra ?? semana).sessoes, sessaoAtual?.uid ?? null, { tipo: 'erros', uidsComErro: uids }));
    }
  };

  /** "Fechar" a lista de resultados desliga a validação ao vivo; qualquer outro resultado segue o fluxo do servidor. */
  const fecharVerificacao = (r: ResultadoValidacao | null) => {
    if (r === null) { setServidor(null); setVerificando(false); } else aoProblemas(r);
  };

  /**
   * "Ir ao primeiro" da lista de erros: seleciona a sessão dele, abre o exercício e, se o problema é de uma série, a aba
   * do grupo dela (D9). A rolagem é do `TopoPlano`.
   */
  const irAoPrimeiro = (uids: string[], caminho?: string) => {
    // Pendência de outra semana (a lista do topo é do plano inteiro): abre a semana dela primeiro.
    const outra = semanaDoUid(cheio, uids);
    if (outra !== null && outra !== semana) setSemanaEscolhida(outra);
    const sessao = daSemana(cheio, outra ?? semana).sessoes.find((x) => uids.includes(x.uid) || x.exercicios.some((e) => uids.includes(e.uid)) || (x.grupos ?? []).some((g) => uids.includes(g.uid)));
    if (sessao) setSelecionadaUid(sessao.uid);
    if (simples) {
      // Lista única: sem painel nem abas de série. Pendência só do grupo (tipo, voltas, descanso), que o Simples não mostra,
      // vai ao primeiro membro dele. Campo de folha abre a folha; o resto é da linha e leva o foco (na linha "Avançado", ao
      // "Editar no Avançado"). Em outra sessão a lista remonta e abre a folha ao montar (`abrirFolha`).
      const uid = sessao ? linhaDaPendencia(sessao.exercicios, uids) : null;
      const doSimples = sessao?.exercicios.find((e) => e.uid === uid);
      if (!doSimples) return;
      escolherExercicio(doSimples.uid);
      const relativo = (caminho ?? '').replace(/^(semanas\[\d+\]\.)?sessoes\[\d+\]\.exercicios\[\d+\]\./, '');
      const folhaDoCampo = folhaDaPendencia(relativo, doSimples, config);
      if (folhaDoCampo) setPedidoDeFolha({ uid: doSimples.uid, qual: folhaDoCampo });
      else if (Platform.OS === 'web') setTimeout(() => focarCampoDaLinha(doSimples.uid, campoDoProblema(relativo.replace(/^series\[\d+\]\./, '')) ?? undefined), ESPERA_DA_SELECAO);
      return;
    }
    const exercicio = sessao?.exercicios.find((e) => uids.includes(e.uid));
    if (!exercicio) {
      // Problema só do grupo de exercícios (tipo, voltas, descanso do grupo): abre a edição dele.
      const grupo = sessao?.grupos.find((g) => uids.includes(g.uid));
      if (grupo) { setExercicioSelecionadoUid(null); setGrupoEscolhidoUid(grupo.uid); }
      return;
    }
    escolherExercicio(exercicio.uid);
    const serie = caminho ? serieDoProblema(exercicio, caminho) : null;
    if (serie) abrirGrupo(exercicio.uid, serie);
  };

  /** "Ir à primeira pendência": campo da configuração abre o cartão dela; o resto segue o "ir ao primeiro". */
  const irAPendencia = (pendencia: PrimeiraPendencia, uids: string[]) => {
    setVerificando(true);
    blocosNovos.conferir();
    if (pendencia.sessaoUid === null) { abrirConfiguracao(pendencia.caminho); return; }
    if (pendencia.semana !== null) setSemanaEscolhida(pendencia.semana);
    irAoPrimeiro(uids, pendencia.caminho);
  };
  /**
   * Ponto para revisar ("Série 5 sem descanso", SERIE-ABERTA 0.6), do selo das Sessões e do resumo: abre sessão, exercício
   * e o bloco e, na web, foca o descanso do bloco aberto (vazio não tem `aria-invalid`, então o selo não o acharia).
   * shortcut: no celular nativo só seleciona (o selo rola até o exercício; o resumo não alcança a rolagem); trocar por ref se pedirem.
   */
  const irAoPonto = (p: PontoParaRevisar) => {
    irAoPrimeiro([p.exercicioUid], p.caminho);
    if (Platform.OS !== 'web') return;
    // Simples: o descanso está na própria linha (`focarCampoDaLinha` procura só dentro dela).
    if (simples) { setTimeout(() => focarCampoDaLinha(p.exercicioUid, 'descanso'), ESPERA_DA_SELECAO); return; }
    setTimeout(() => {
      const sessao = `[id="${idDaSessao(p.sessaoUid)}"]`;
      const campo = document.querySelector<HTMLElement>(`${sessao} [data-testid="bloco-aberto"] [aria-label^="Descanso:"]`)
        ?? document.querySelector<HTMLElement>(`${sessao} [aria-label^="Descanso:"]`);
      if (!campo) { mostrarAbaixoDaBarra(document.getElementById(ID_DO_INSPETOR) ? ID_DO_INSPETOR : idDoExercicio(p.exercicioUid)); return; }
      campo.focus({ preventScroll: true });
      campo.scrollIntoView({ block: 'center' });
    }, ESPERA_DA_SELECAO);
  };
  // O plano inteiro (conteúdo e erros do mesmo plano: o caminho `semanas[w].…` só se acha nele); os totais do cabeçalho
  // das Sessões continuam os da semana aberta (`conteudo={c}` no `ContadoresDoTreino`).
  const estadoDasPendencias = { conteudo: cheio, erros: errosDoPlano, modelo, aoIrAPendencia: irAPendencia, aoIrAoPonto: irAoPonto };
  // Erro num campo da própria sessão aberta (nome, tipo, vezes por semana): "Editar sessão" fica aberto.
  const prefixoDaSessao = `sessoes[${indiceSelecionado}].`;
  const erroNosDadosDaSessao = errosVivos.some((p) => p.caminho.startsWith(prefixoDaSessao) && !/^(exercicios|grupos)\b/.test(p.caminho.slice(prefixoDaSessao.length)));

  /** Mudança grande (receita, remoção) com o nome dela no "Desfazer: <rótulo>" da barra (o histórico do editor). */
  const comDesfazer = (rotulo: string, mudanca: (c: ConteudoTreino) => ConteudoTreino) => editor.alterarConteudo(mudanca, { rotulo });

  /**
   * Receita de séries ou semana aplicada (Gustavo, leva 2): também o "Desfazer" no aviso (toast). Ele só volta se a receita
   * ainda é a última alteração; depois disso vale o "Desfazer: <rótulo>" da barra, um passo de cada vez.
   */
  const comDesfazerNoAviso = (rotulo: string, mudanca: (c: ConteudoTreino) => ConteudoTreino) => {
    editor.alterarConteudo(mudanca, { rotulo });
    avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editor.desfazer(rotulo) });
  };

  /** O botão "Adicionar à biblioteca" de um conjunto de sessões: só com permissão e algum exercício fora dela. */
  const adicionarNaBiblioteca = (sessoes: readonly Sessao[]) => {
    const lista = exerciciosForaDaBiblioteca(sessoes);
    return podeAdicionar && lista.length > 0 ? () => setFolha({ tipo: 'adicionarBiblioteca', exercicios: lista }) : undefined;
  };
  /** Liga as ocorrências do nome ao exercício da biblioteca; o "Desfazer" do aviso desfaz só o vínculo. */
  const vincular: AoVincularNaBiblioteca = (nome, exercicio, criado) => {
    // Todas as ocorrências do plano, em todas as semanas.
    const { vinculados } = vincularNaBiblioteca(cheio, nome, exercicio);
    if (vinculados === 0) return;
    const rotulo = textoDoVinculo(vinculados, nome, criado);
    editorDoPlano.alterarConteudo((a) => vincularNaBiblioteca(a, nome, exercicio).conteudo, { rotulo });
    avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editorDoPlano.desfazer(rotulo) });
  };

  const mudarSessoes = (fn: (s: ConteudoTreino['sessoes']) => ConteudoTreino['sessoes']) =>
    editor.alterarConteudo((atual) => ({ ...atual, sessoes: fn(atual.sessoes) }));

  const mudarExercicios = (si: number, fn: (e: ConteudoTreino['sessoes'][number]['exercicios']) => ConteudoTreino['sessoes'][number]['exercicios']) =>
    mudarSessoes((sessoes) => substituir(sessoes, si, { ...sessoes[si], exercicios: fn(sessoes[si].exercicios) }));

  /** Operação sobre os exercícios e os grupos da sessão aberta (mover, tirar do grupo, criar, alterar...). */
  const mudarGrupos = (fn: (s: Sessao) => ExerciciosEGrupos) =>
    mudarSessoes((sessoes) => substituir(sessoes, indiceSelecionado, { ...sessoes[indiceSelecionado], ...fn(sessoes[indiceSelecionado]) }));

  /**
   * Exercícios novos logo depois do escolhido (`ancoraUid`) ou do grupo escolhido; sem escolha, no fim. O primeiro novo fica
   * escolhido (aberto) e, fora do fim, a página vai até ele: o "Adicionar" fica embaixo da lista. No Simples cada novo herda
   * do de cima (D9), a partir do lugar em que entrou. Uids mantidos.
   */
  const inserirNovos = (si: number, novos: ExercicioPlano[]) => {
    const ancora = grupoEscolhido?.uid ?? (exercicioSelecionadoUid === null ? null : ancoraUid);
    const inserir = (s: Sessao) => inserirExerciciosApos(s, ancora, novos);
    mudarSessoes((sessoes) => {
      const { exercicios, grupos } = inserir(sessoes[si]);
      if (simples) {
        const lugar = exercicios.indexOf(novos[0]);
        novos.forEach((n, i) => { exercicios[lugar + i] = herdarDoDeCima(deOndeHerdar(exercicios.slice(0, lugar + i), n, config), n, config); });
      }
      return substituir(sessoes, si, { ...sessoes[si], exercicios, grupos });
    });
    const { depoisDe } = inserir(c.sessoes[si]);
    if (depoisDe) {
      avisar(`Adicionado depois de “${depoisDe.nome || 'sem nome'}”.`);
      if (Platform.OS === 'web') setTimeout(() => mostrarAbaixoDaBarra(document.getElementById(ID_DO_INSPETOR) ? ID_DO_INSPETOR : idDoExercicio(novos[0].uid)), ESPERA_DA_SELECAO);
    }
    // Com um grupo escolhido, o inspetor ficaria no grupo: escolher o exercício tira o grupo da seleção.
    escolherExercicio(novos[0].uid);
    setAncoraUid(novos[novos.length - 1].uid);
  };

  /**
   * Soltar o chip de uma sessão arrastado (21/12). A aberta continua aberta (sem escolha guardada, a aberta é a primeira).
   * O Desfazer do aviso leva a sessão de volta, na semana em que foi movida.
   */
  const soltarSessao = (de: number, para: number) => {
    if (sessaoAtual) setSelecionadaUid(sessaoAtual.uid);
    mudarSessoes((lista) => moverPara(lista, de, para));
    return () => mudarSessoes((lista) => moverPara(lista, para, de));
  };

  /**
   * Soltar um exercício arrastado (arrastar, 18/11): a mesma regra da seta (`moverExercicio`), passo a passo até o destino;
   * o solto passa por cima do grupo vizinho inteiro, como na seta. O Desfazer do aviso volta ao conteúdo de antes.
   */
  const soltarExercicio = (de: number, para: number) => {
    const anterior = c;
    const uid = sessaoAtual?.exercicios[de]?.uid;
    mudarGrupos((s) => reordenarPorPassos<ExerciciosEGrupos>(s, para, (x) => x.exercicios.findIndex((e) => e.uid === uid), moverExercicio));
    return () => editor.alterarConteudo(() => anterior);
  };

  /** Troca um exercício pelo uid (a confirmação da troca de modalidade chega depois de o conteúdo poder ter mudado). */
  const trocarExercicioPorUid = (a: ConteudoTreino, sessaoUid: string, exercicioUid: string, novo: ExercicioPlano): ConteudoTreino => ({
    ...a,
    sessoes: a.sessoes.map((s) => (s.uid === sessaoUid ? { ...s, exercicios: s.exercicios.map((x) => (x.uid === exercicioUid ? novo : x)) } : s)),
  });

  const adicionarSessao = () => {
    const usados = new Set(c.sessoes.map((s) => s.diaSemana));
    const dia = [1, 2, 3, 4, 5, 6, 7].find((d) => !usados.has(d)) ?? null;
    const nova = novaSessao(dia);
    mudarSessoes((s) => [...s, nova]);
    setSelecionadaUid(nova.uid);
  };

  // O exercício novo só nasce quando se escolhe algo na folha: fechar a folha não deixa um "5." vazio nem rascunho pendente.
  // O cardio entra pela mesma folha, com os cardios da biblioteca, e nasce `CARDIO` (04/11: não há seletor de modalidade).
  const adicionarExercicio = (si: number, cardio = false, busca?: string) => setFolha({ tipo: 'biblioteca', alvo: { sessao: si, exercicio: null, cardio }, busca });

  /**
   * "Editar no Avançado" do exercício avançado no Simples: troca o modo, mantém o exercício escolhido e, na web, leva o foco
   * à primeira linha da tabela de séries dele (sem a tabela à vista, só rola até o exercício).
   */
  const editarNoAvancado = (uid: string) => {
    mudarModo('AVANCADO');
    escolherExercicio(uid);
    if (Platform.OS !== 'web') return;
    setTimeout(() => {
      const raiz = document.getElementById(ID_DO_INSPETOR) ?? document.getElementById(idDoExercicio(uid));
      const linha = raiz?.querySelector('[data-testid="cabecalho-das-series"]')?.parentElement?.querySelector<HTMLElement>('[aria-expanded]');
      if (linha) linha.focus();
      else mostrarAbaixoDaBarra(document.getElementById(ID_DO_INSPETOR) ? ID_DO_INSPETOR : idDoExercicio(uid));
    }, ESPERA_DA_SELECAO);
  };

  const blocos = sessaoAtual ? gruposDaSessao(sessaoAtual, config) : [];
  // A folha da alternativa lê o principal pelo uid (o índice pode mudar com a folha aberta); sumiu, a folha não abre.
  const alvoDaAlternativa = folha?.tipo === 'alternativa' ? folha : null;
  const principalDaAlternativa = alvoDaAlternativa ? c.sessoes[alvoDaAlternativa.sessao]?.exercicios.find((x) => x.uid === alvoDaAlternativa.exercicioUid) ?? null : null;

  // "Mover para outra sessão" (R1128-C11): a lista é a mesma para todos os exercícios da sessão aberta.
  const destinos = destinosDoMover(c.sessoes, indiceSelecionado);

  /** Props do exercício, as mesmas no cartão empilhado (uma coluna) e no inspetor (duas colunas). */
  const propsDoExercicio = (sessao: Sessao, e: ExercicioPlano, ei: number, noGrupo: boolean, descansoPorSerie: boolean): PropsDoInspetor => ({
    exercicio: e,
    posicao: ei,
    total: sessao.exercicios.length,
    comProblema: comErro.has(e.uid),
    config,
    erros: problemasDoExercicio(errosVivos, indiceSelecionado, ei),
    noGrupo,
    descansoPorSerie,
    demonstracao: e.exercicioId ? demonstracoes.get(e.exercicioId) ?? null : null,
    grupoMuscular: e.exercicioId ? demonstracoes.get(e.exercicioId)?.grupoMuscular ?? null : null,
    medidasDeCardio: e.exercicioId ? demonstracoes.get(e.exercicioId)?.medidasDeCardio ?? null : null,
    aoMudar: (novo) => mudarExercicios(indiceSelecionado, (lista) => substituir(lista, ei, novo)),
    aoMover: (d) => mudarGrupos((s) => moverExercicio(s, ei, d)),
    aoRemover: () => {
      // Apagar o escolhido passa ao vizinho (o que fica no mesmo lugar, ou o novo último).
      setAncoraUid((atual) => (atual === e.uid ? null : atual));
      setExercicioSelecionadoUid((atual) => (atual === e.uid ? proximaSelecao(uidsDaSessao, uidsDaSessao.filter((u) => u !== e.uid), atual) : atual));
      comDesfazer(`Exercício “${e.nome || ei + 1}” removido.`, (a) => ({
        ...a,
        sessoes: substituir(a.sessoes, indiceSelecionado, { ...a.sessoes[indiceSelecionado], ...removerExercicio(a.sessoes[indiceSelecionado], ei) }),
      }));
    },
    aoTirarDoGrupo: () => mudarGrupos((s) => tirarDoGrupo(s, ei)),
    destinos,
    // Pelo uid na hora de aplicar (o índice pode ter mudado); o aviso traz o Desfazer.
    aoMoverParaSessao: (para) => comDesfazerNoAviso(`“${e.nome || 'Exercício'}” movido para ${destinos[para]?.rotulo ?? 'outra sessão'}.`, (a) => ({
      ...a,
      sessoes: moverParaOutraSessao(a.sessoes, indiceSelecionado, a.sessoes[indiceSelecionado]?.exercicios.findIndex((x) => x.uid === e.uid) ?? -1, para),
    })),
    aoEscolherDaBiblioteca: () => setFolha({ tipo: 'biblioteca', alvo: { sessao: indiceSelecionado, exercicio: ei, cardio: e.modalidade === 'CARDIO' } }),
    aoUsarReceita: () => setFolha({ tipo: 'receitaSeries', alvo: { sessao: indiceSelecionado, exercicio: ei } }),
    aoSalvarReceita: () => setFolha({ tipo: 'salvarSeries', alvo: { sessao: indiceSelecionado, exercicio: ei } }),
    grupoAbertoUid: grupoAbertoPorExercicio[e.uid] ?? null,
    aoAbrirGrupo: (uid) => abrirGrupo(e.uid, uid),
    aoAdicionarAlternativa: () => setFolha({ tipo: 'alternativa', sessao: indiceSelecionado, exercicioUid: e.uid }),
    aoTrocarEmTodas: (nova) => {
      if (!e.exercicioId) return;
      // A prévia da contagem sai da própria regra; ao confirmar ela roda de novo sobre o conteúdo daquela hora.
      const { trocados } = trocarEmTodasAsSessoes(cheio, e.exercicioId, nova);
      const sessoes = todasAsSessoes(cheio).filter((s) => s.exercicios.some((x) => x.exercicioId === e.exercicioId)).length;
      const perdeOPerfil = todasAsSessoes(cheio).some((s) => s.exercicios.some((x) => x.exercicioId === e.exercicioId && semPerfilDoExercicio(x) !== x));
      setTrocaEmTodas({ principalId: e.exercicioId, principalNome: e.nome || 'o exercício', nova, trocados, sessoes, perdeOPerfil });
    },
    aoAdicionarNaBiblioteca: podeAdicionar && foraDaBiblioteca(e) ? () => setFolha({ tipo: 'adicionarBiblioteca', exercicios: [e] }) : undefined,
  });

  /** Arrastar o exercício até a aba de outra sessão: a mesma função (e o mesmo Desfazer) do "Mover para outra sessão…" do ⋯. */
  const paraOutraSessao = (sessao: Sessao): ForaDaLista | undefined => (leitura || destinos.length === 0 ? undefined : {
    nos: abasDasSessoes.nos,
    grupo: 'outra sessão',
    destinos: destinos.flatMap((d, i) => (d.atual ? [] : [{ chave: c.sessoes[i].uid, nome: d.rotulo }])),
    aoSoltar: (de, uid) => {
      const e = sessao.exercicios[de];
      propsDoExercicio(sessao, e, de, !!e.grupoUid, true).aoMoverParaSessao?.(c.sessoes.findIndex((s) => s.uid === uid));
    },
  });

  // Traz as sessões conferidas para o rascunho (`trazerParaOEditor`: vira o conteúdo do vazio ou entra no fim); o aviso traz o Desfazer.
  const trazerSessoes = (trazidas: Sessao[]) => {
    setTrazendo(null);
    const lidas = limparAquecimentoDasSessoes(trazidas, config);
    if (lidas.length === 0) return;
    comDesfazerNoAviso(`Treino trazido: ${textoDoResumo({ sessoes: lidas.length, exercicios: lidas.reduce((n, s) => n + s.exercicios.length, 0) })}.`, (a) => trazerParaOEditor(a, lidas, unica));
    setGrupoEscolhidoUid(null);
    setExercicioSelecionadoUid(null);
    // No dia de treino já montado os exercícios entram na sessão que está aberta.
    if (!unica || modoDeTrazer(c) === 'SUBSTITUIR') setSelecionadaUid(lidas[0].uid);
  };

  // Fica visível com o plano vazio e no dia de treino (sem cabeçalho de sessões). Neutro (25/11): o destaque da área fica só no
  // "Adicionar exercício". Sem nenhum exercício no plano, aparece também no centro, como mais um jeito de começar.
  const abrirTrazerPronto = () => setTrazendo('arquivo');
  const botaoTrazerPronto = <Botao rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={abrirTrazerPronto} style={{ alignSelf: 'center' }} />;
  const trazerNoVazio = modoDeTrazer(c) === 'SUBSTITUIR' ? abrirTrazerPronto : undefined;
  // Simples · Avançado (03/12, item 2.5): na linha "Sessões" (ou na do "Trazer pronto" no dia de treino), sem faixa própria.
  const seletorDoModo = <SegmentoDoModo modo={modo} aoMudar={mudarModo} conteudo={c} config={config} aoMudarDica={setDicaDoModo} />;

  const titulo = modelo ? tituloDoModelo(unica ? 'SESSAO_TREINO' : 'PLANO_TREINO') : tituloDoPlanoDoAluno('treino', nomeDoAluno);
  // No modelo o nome é o título (o tipo fica na trilha); sem nome, o título genérico e o campo aberto.
  const nomeDoModelo = modelo ? estado.titulo.trim() : '';
  // Modelo (10/12, o arranjo do plano do aluno): o lápis ao lado do título, o aviso do molde no subtítulo (o tipo já está na
  // trilha) e, na faixa do título, as ações com a validação, o salvamento e Desfazer/Refazer; no celular, na barra à parte.
  // "Ver como o aluno" do modelo (D7 de 01/12): a semana inteira, ou o Dia de treino já na sessão; o mesmo do plano do aluno.
  const previaDoModelo = (): PreviaDoPlano => ({ tipo: 'treino', estado, abrirEm: unica ? 'dia' : 'semana' });
  const topoDoAluno = (
    <TopoDoPlano tipo="treino" editor={comVerificacao} cabecalho={doAluno}
      aoProblemas={(r) => { if (r) setValidou(true); aoProblemas(r); }}
      validacao={(validar, validando, forma) => (validou ? <BotaoDaValidacao {...estadoDasPendencias} aoValidar={validar} validando={validando} forma={forma} /> : null)} />
  );
  const doModelo = {
    titulo: nomeDoModelo || titulo,
    subtitulo: subtituloVisivel(nomeDoModelo || titulo, SUBTITULO_DO_MODELO),
    descricao: 'O molde que você reaproveita: monte aqui e aplique a um aluno, que recebe uma cópia sem ligação com o modelo.',
    trilha: trilhaDoPlano(true, estado.plano.alunoId, titulo),
    voltar: '/treinador/planejamento',
    aoLadoDoTitulo: nomeDoModelo && !editandoNome ? <LapisDoNome aoTocar={() => setEditandoNome(true)} /> : undefined,
  } as const;
  // Modelo: nada se publica, então o botão só liga as marcas nos campos ("Sem pendências" / "N pendências") e leva à primeira.
  const topoDoModelo = (comCabecalho: boolean) => (
    <TopoDoModeloDoEditor editor={comVerificacao} receita={receita} previa={previaDoModelo} comDesfazer cabecalho={comCabecalho ? doModelo : undefined}
      validacao={<BotaoDaValidacao {...estadoDasPendencias} aoValidar={() => setVerificando(true)} validando={false} />} />
  );
  const cabecalho = cabecalhoUnico ? topoDoModelo(true) : <Cabecalho {...doModelo} />;

  const corpo = (
    <>
      {leitura ? null : <ProblemasDoPlano editor={editorDoPlano} problemas={problemas ?? validacaoLocal} aoProblemas={fecharVerificacao}
        // Campo da raiz (título, objetivo, orientações): mora na Configuração do plano, que abre e foca o campo.
        aoIrAoPrimeiro={(uids, caminho) => { blocosNovos.conferir(); return caminho && !/^(sessoes|semanas)/.test(caminho) ? abrirConfiguracao(caminho) : irAoPrimeiro(uids, caminho); }} />}
      {leitura ? null : <AvisoDoAquecimento series={todasAsSessoes(cheio).flatMap((s) => s.exercicios.flatMap((e) => e.series))} config={config}
        aoLimpar={() => {
          const rotulo = 'Aquecimentos ajustados.';
          editorDoPlano.alterarConteudo((a) => limparAquecimentoDoTreino(a, config), { rotulo });
          avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editorDoPlano.desfazer(rotulo) });
        }} />}
      {/* Contexto (de quem é o plano, o ciclo da aluna) junto; depois o plano; depois as sessões. */}
      {/* O aviso do modelo mora no subtítulo do cabeçalho (SERIE-ABERTA 0.1). */}
      {/* Sem invólucro: o aviso do plano comercial e o ciclo somem sem deixar caixa vazia (nem o vão de 24 dela). */}
      {modelo ? null : <FaixaDoPlanoDoAluno tipo="treino" alunoId={estado.plano.alunoId} semFrase />}
      {modelo ? null : <CartaoDasProximasSemanas alunoId={estado.plano.alunoId} />}
      <CuidadosNoAlto />
      {modelo && !leitura ? <SobreOModeloDoEditor editor={editor} aberto={editandoNome} aoConcluir={() => setEditandoNome(false)} /> : null}
      {leitura?.antes}
      <View nativeID={ID_DA_CONFIGURACAO}>
        <ConfiguracaoDoTreino key={`configuracao-${aberturaDaConfiguracao.vez}`} aberta={aberturaDaConfiguracao.vez > 0} focar={aberturaDaConfiguracao.caminho} editor={editor} modelo={modelo} simples={simples}
          aoTrocarMetodologia={() => setFolha({ tipo: 'metodologia' })} leitura={!!leitura} />
      </View>
      {/* Semanas (14/12): abas "① Semana 1 · 19 séries" e "+ Nova semana", sempre (também com uma); tudo abaixo é da semana aberta. */}
      {unica ? null : (
        <AbasDeSemanaDoTreino leitura={!!leitura} quantas={quantasSemanas(cheio)} aberta={semana} comErro={semanasComErro}
          series={Array.from({ length: quantasSemanas(cheio) }, (_, w) => resumoDoTreino(daSemana(cheio, w).sessoes, config, grupoMuscularDe, 'volume').series)}
          aoAbrir={(w) => { fecharSeries(); setSemanaEscolhida(w); }}
          aoAdicionar={leitura ? undefined : () => {
            if (quantasSemanas(cheio) >= MAXIMO_DE_SEMANAS) return;
            // Forma funcional (clique duplo antes do render não copia duas vezes a mesma base); a nova é a última, e
            // `semanaValida` prende o índice nela.
            editorDoPlano.alterarConteudo((a) => adicionarSemana(a, semana), { rotulo: 'Semana adicionada' });
            fecharSeries();
            setSemanaEscolhida(MAXIMO_DE_SEMANAS);
          }}
          aoRemover={leitura ? undefined : (w) => {
            editorDoPlano.alterarConteudo((a) => removerSemana(a, w), { rotulo: `${rotuloDaSemana(w)} removida` });
            fecharSeries();
            setSemanaEscolhida(Math.max(0, w - 1));
          }} />
      )}
      {/* Resumo da semana (11/12): todas as sessões, cada uma uma vez; recalculado a cada render, então acompanha a edição. */}
      {unica || c.sessoes.length === 0 ? null : (
        <ResumoDaSemana resumo={resumoDoTreino(c.sessoes, config, grupoMuscularDe, 'volume')} config={config} semTipos={simples}
          semTrabalho={simples && c.sessoes.every((s) => sessaoTodaSimples(s, config))} aoAdicionarNaBiblioteca={adicionarNaBiblioteca(c.sessoes)} />
      )}
      {unica ? null : (
        <View style={[estilos.grupo, dicaDoModo ? estilos.porCima : null]}>
          {/* As pendências moram no botão da validação do topo (plano do aluno e modelo, 10/12). */}
          <ContadoresDoTreino {...estadoDasPendencias} conteudo={c} semPendencias antes={leitura ? undefined : seletorDoModo} porCima={dicaDoModo} acao={leitura ? undefined : botaoTrazerPronto} />
          <SeletorDeSessoes
            sessoes={c.sessoes}
            selecionada={sessaoAtual?.uid ?? null}
            comProblema={sessoesComProblema}
            aoSelecionar={(uid) => { fecharSeries(); setSelecionadaUid(uid); }}
            aoAdicionar={leitura ? undefined : adicionarSessao}
            aoMover={leitura ? undefined : soltarSessao}
            destinosDeArraste={leitura ? undefined : abasDasSessoes}
          />
        </View>
      )}
      {unica && !leitura ? <LinhaDeAcoes style={dicaDoModo ? estilos.porCima : undefined}>{seletorDoModo}{botaoTrazerPronto}</LinhaDeAcoes> : null}
      {/* Plano novo (11/12, editor vazio até a base): o bloco tracejado que cresce até a base da janela, o mesmo da
          mobilidade e da "Monte esta sessão", com o texto e a ação de antes; a sessão se adiciona no "+ Sessão" acima. */}
      {c.sessoes.length === 0 && leitura ? <Vazio titulo="Sem sessões" texto="Este treino ainda não tem sessões." /> : null}
      {c.sessoes.length === 0 && !leitura ? (
        <BlocoAdicionar titulo="O plano ainda não tem sessões" descricao="Adicione uma, comece de uma semana de treino pronta ou traga de um arquivo ou texto." crescer={{}}>
          <BotaoDoBloco rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={abrirTrazerPronto} />
          {unica ? null : <BotaoDoBloco rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={() => setFolha({ tipo: 'modelos' })} />}
        </BlocoAdicionar>
      ) : null}
      {sessaoAtual ? <ComColunas>{(duas, tres) => <ListaArrastavel total={sessaoAtual.exercicios.length} aoSoltar={soltarExercicio} fora={paraOutraSessao(sessaoAtual)}>{(arraste) => {
        // Com um grupo de exercícios escolhido, nenhum exercício fica realçado e o inspetor mostra o grupo.
        const escolhido = grupoEscolhido ? null : escolhidoEm(duas);
        let noInspetor: PropsDoInspetor | null = null;
        let grupoNoInspetor: ReactNode = null;
        const paraPosicao = (ei: number) => ({ aoMoverPara: (para: number) => arraste.moverPara(ei, para), nomes: sessaoAtual.exercicios.map((e) => e.nome) });
        // Simples: a `ListaSimples` monta as linhas; sem cartões nem inspetor (e sem o realce de grupo do Avançado).
        const itens = simples ? [] : blocos.map((g, bi) => {
          const descansoPorSerie = !(g.grupo && descansoSoDoGrupo(g.grupo));
          // Uma coluna: o cartão de hoje, com o corpo aberto só no escolhido. Duas: o item da lista, e o escolhido vai ao inspetor.
          const cartoes = g.exercicios.map((e, i) => {
            const ei = g.inicio + i;
            const alca = leitura ? undefined : <AlcaDeArraste arraste={arraste} indice={ei} />;
            if (!duas) {
              return <ItemArrastavel key={e.uid} arraste={arraste} indice={ei}>
                <CartaoExercicio {...propsDoExercicio(sessaoAtual, e, ei, g.grupo !== null, descansoPorSerie)} {...paraPosicao(ei)} aberto={e.uid === escolhido} aoAbrir={() => alternar(e.uid)} alca={alca} leitura={!!leitura} />
              </ItemArrastavel>;
            }
            if (e.uid === escolhido) noInspetor = { ...propsDoExercicio(sessaoAtual, e, ei, g.grupo !== null, descansoPorSerie), ...paraPosicao(ei), leitura: !!leitura };
            return <ItemArrastavel key={e.uid} arraste={arraste} indice={ei}>
              <ItemDaListaDeExercicios exercicio={e} posicao={ei} total={sessaoAtual.exercicios.length} config={config} alca={alca} descansoPorSerie={descansoPorSerie}
                escolhido={e.uid === escolhido} comProblema={comErro.has(e.uid)} semPendencias={!!leitura} aoEscolher={() => { escolherExercicio(e.uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />
            </ItemArrastavel>;
          });
          const grupo = g.grupo;
          if (!grupo) return <Fragment key={g.exercicios[0].uid}>{cartoes}</Fragment>;
          const indiceDoGrupo = sessaoAtual.grupos.findIndex((x) => x.uid === grupo.uid);
          const erros = problemasDoGrupo(errosVivos, indiceSelecionado, indiceDoGrupo);
          const aberto = !leitura && grupoEscolhido?.uid === grupo.uid;
          const edicao = aberto ? (
            <EditorDoGrupo
              grupo={grupo}
              config={config}
              tamanho={g.exercicios.length}
              primeiro={bi === 0}
              ultimo={bi === blocos.length - 1}
              erros={erros}
              vizinhos={vizinhosQuePodemEntrar(sessaoAtual, grupo.uid)}
              dica={dicaDoGrupo(sessaoAtual, grupo.uid, grupo.tecnica)}
              aoMudar={(m: MudancaDoGrupo) => mudarGrupos((s) => alterarGrupoDaSessao(s, grupo.uid, m))}
              aoMover={(d) => mudarGrupos((s) => moverGrupoDeExercicios(s, grupo.uid, d))}
              aoIncluir={(indice) => mudarGrupos((s) => juntarAoGrupo(s, indice, grupo.uid))}
              aoDesfazer={() => {
                // Os exercícios ficam soltos: a escolha passa ao primeiro deles.
                escolherExercicio(g.exercicios[0].uid);
                comDesfazer(`${nomeDaCombinacao(config, grupo.tecnica)} desfeito.`, (a) => ({
                  ...a,
                  sessoes: substituir(a.sessoes, indiceSelecionado, { ...a.sessoes[indiceSelecionado], ...desfazerGrupo(a.sessoes[indiceSelecionado], grupo.uid) }),
                }));
              }}
            />
          ) : null;
          if (duas && aberto) grupoNoInspetor = edicao;
          return (
            <GrupoNaLista key={`grupo-${g.exercicios[0].uid}`} grupo={grupo} config={config} tamanho={g.exercicios.length}
              comErro={Object.keys(erros).length > 0} escolhido={aberto} duas={duas} aoEscolher={leitura ? undefined : () => { escolherGrupo(grupo.uid, duas); if (duas) mostrarAbaixoDaBarra(ID_DO_INSPETOR); }}
              edicao={duas ? null : edicao}>
              {cartoes}
            </GrupoNaLista>
          );
        });
        const adicionar = {
          aoNovoExercicio: () => adicionarExercicio(indiceSelecionado),
          aoNovoCardio: () => adicionarExercicio(indiceSelecionado, true),
          aoAbrirModelos: unica ? undefined : () => setFolha({ tipo: 'modelos' }),
          aoCriarGrupo: () => setFolha({ tipo: 'grupo' }),
          motivoSemGrupo: motivoSemGrupo(sessaoAtual, config),
        };
        const vazia = estadoDaSessao(sessaoAtual);
        const resumo = resumoDoTreino([sessaoAtual], config, grupoMuscularDe);
        // A leitura não tem pontos para revisar nem "Adicionar à biblioteca": isso é do editor, onde se corrige.
        const pontos = leitura ? [] : pontosDaSessao(sessaoAtual, indiceSelecionado);
        // Simples sem exercício avançado na sessão: toda série é de trabalho, o "de trabalho" sai (03/12, item 2.4).
        const semTrabalho = simples && sessaoTodaSimples(sessaoAtual, config);
        const adicionarDaSessao = adicionarNaBiblioteca([sessaoAtual]);
        const aoAbrirPonto = leitura ? undefined : irAoPonto;
        return (
          <CartaoSessao
            key={sessaoAtual.uid}
            // Totais no cabeçalho da sessão (SERIE-ABERTA 0.4); sessão sem exercício fica só com dia e tipo, sem zeros.
            totais={resumo.exercicios > 0 ? resumo : undefined}
            semTrabalho={semTrabalho}
            config={config}
            // Abaixo de 1600 px, a faixa compacta (0.5): totais e pontos à vista, o detalhe por tipo e grupo recolhido.
            resumo={(simples ? colunaDireitaDoSimples : tres) ? undefined : <ResumoDaSessao compacto config={config} semTipos={simples} semTrabalho={semTrabalho} resumo={resumo} pontos={pontos} aoAbrirPonto={aoAbrirPonto} aoAdicionarNaBiblioteca={adicionarDaSessao} />}
            comErroNosDados={erroNosDadosDaSessao}
            sessao={sessaoAtual}
            posicao={indiceSelecionado}
            total={c.sessoes.length}
            comProblema={sessoesComProblema.has(sessaoAtual.uid)}
            aoMudar={(nova) => mudarSessoes((lista) => substituir(lista, indiceSelecionado, nova))}
            aoMover={(d) => mudarSessoes((lista) => mover(lista, indiceSelecionado, d))}
            aoMoverPara={(para) => avisar('Ordem alterada.', 'neutro', { rotulo: 'Desfazer', aoTocar: soltarSessao(indiceSelecionado, para) })}
            nomes={c.sessoes.map((s, i) => s.nome || `Sessão ${i + 1}`)}
            removivel={!unica}
            aoRemover={() => {
              const removida = sessaoAtual;
              setSelecionadaUid(sessaoSelecionadaDepois(c.sessoes, removida.uid, { tipo: 'remover', uid: removida.uid }));
              comDesfazer(`Sessão “${removida.nome || indiceSelecionado + 1}” removida.`, (a) => ({ ...a, sessoes: a.sessoes.filter((x) => x.uid !== removida.uid) }));
            }}
            aoSalvarModelo={() => setFolha({ tipo: 'salvarSessao', indice: indiceSelecionado })}
            {...adicionar}
            adicionarNoFim={!duas && !simples}
            leitura={!!leitura}>
            {vazia === 'vazia' && simples ? (
              // Simples: a busca à vista e os atalhos de dia pronto e cópia; o descanso segue a frase da `SessaoVazia`.
              <SimplesSessaoVazia
                aoBuscar={(termo) => adicionarExercicio(indiceSelecionado, false, termo || undefined)}
                aoNovoExercicio={adicionar.aoNovoExercicio}
                aoNovoCardio={adicionar.aoNovoCardio}
                aoTrazerPronto={trazerNoVazio}
                aoUsarDiaPronto={() => setFolha({ tipo: 'diaNaSessao', indice: indiceSelecionado })}
                aoCopiarDia={c.sessoes.some((x, i) => i !== indiceSelecionado && x.exercicios.length > 0) ? () => setFolha({ tipo: 'copiarDia', indice: indiceSelecionado }) : undefined}
              />
            ) : vazia !== 'preenchida' && leitura ? (
              <Texto variante="suave">{sessaoAtual.tipo === 'DESCANSO' ? 'Dia de descanso, sem exercícios.' : 'Nenhum exercício nesta sessão.'}</Texto>
            ) : vazia !== 'preenchida' ? (
              // Sem exercício: o convite (ou a frase do descanso) no lugar da lista e do editor vazios.
              <SessaoVazia estado={vazia} aoNovoExercicio={adicionar.aoNovoExercicio} aoNovoCardio={adicionar.aoNovoCardio} aoAbrirModelos={adicionar.aoAbrirModelos} aoTrazerPronto={trazerNoVazio} />
            ) : simples ? (
              <ListaSimples
                sessao={sessaoAtual}
                paraOutraSessao={paraOutraSessao(sessaoAtual)}
                config={config}
                propsDe={(e, ei) => {
                  const q = propsDoExercicio(sessaoAtual, e, ei, !!e.grupoUid, true);
                  return {
                    aoMudar: q.aoMudar, aoMover: q.aoMover, aoRemover: q.aoRemover, destinos: q.destinos, aoMoverParaSessao: q.aoMoverParaSessao,
                    aoEscolherDaBiblioteca: q.aoEscolherDaBiblioteca, aoAdicionarAlternativa: q.aoAdicionarAlternativa, aoTrocarEmTodas: q.aoTrocarEmTodas,
                    erros: q.erros, comProblema: q.comProblema, grupoMuscular: q.grupoMuscular, aoAdicionarNaBiblioteca: q.aoAdicionarNaBiblioteca,
                    equipamento: e.exercicioId ? demonstracoes.get(e.exercicioId)?.equipamento ?? null : null,
                  };
                }}
                selecionadoUid={grupoEscolhido ? null : escolhidoEm(true)}
                aoSelecionar={escolherExercicio}
                // Como `mudarExercicios`, mas lista igual (arraste que já não vale) não grava alteração vazia no histórico.
                aoMudarExercicios={(fn) => editor.alterarConteudo((a) => {
                  const s = a.sessoes[indiceSelecionado];
                  const novos = fn(s.exercicios);
                  return novos === s.exercicios ? a : { ...a, sessoes: substituir(a.sessoes, indiceSelecionado, { ...s, exercicios: novos }) };
                })}
                aoEditarNoAvancado={editarNoAvancado}
                aoNovoExercicio={adicionar.aoNovoExercicio}
                aoNovoCardio={adicionar.aoNovoCardio}
                aoAbrirModelos={adicionar.aoAbrirModelos}
                abrirFolha={pedidoDeFolha}
                aoConsumirPedido={() => setPedidoDeFolha(null)}
                resumo={resumo} semTrabalho={semTrabalho} pontos={pontos} aoAbrirPonto={aoAbrirPonto} aoAdicionarNaBiblioteca={adicionarDaSessao}
              />
            ) : duas && ehDesktop() ? (
              <PaineisRedimensionaveis
                chavePersistencia="editor-treino"
                rotuloEsquerdo="Exercícios"
                rotuloDireito="Resumo da sessão"
                esquerdo={
                  <ListaDeExercicios adicionar={adicionar} total={sessaoAtual.exercicios.length} leitura={!!leitura}>
                    {itens}
                  </ListaDeExercicios>
                }
                principal={<InspetorDoExercicio props={noInspetor} grupo={grupoNoInspetor} />}
                direito={
                  tres ? (
                    <ResumoDaSessao resumo={resumo} config={config} pontos={pontos} aoAbrirPonto={aoAbrirPonto} aoAdicionarNaBiblioteca={adicionarDaSessao} />
                  ) : undefined
                }
              />
            ) : duas ? (
              // Lista (mestre) com largura fixa à esquerda; o inspetor (detalhe) do escolhido no meio; a partir de 1600 px, o resumo fixo ao lado.
              <View style={estilos.colunas}>
                <ListaDeExercicios adicionar={adicionar} total={sessaoAtual.exercicios.length} recolhivel leitura={!!leitura}
                  numeros={sessaoAtual.exercicios.map((e, ei) => ({
                    chave: e.uid, numero: ei + 1, rotulo: `Exercício ${ei + 1} de ${sessaoAtual.exercicios.length}: ${e.nome || 'sem nome'}`,
                    escolhido: e.uid === escolhido, comProblema: comErro.has(e.uid),
                    aoEscolher: () => { escolherExercicio(e.uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); },
                  }))}>
                  {itens}
                </ListaDeExercicios>
                <InspetorDoExercicio props={noInspetor} grupo={grupoNoInspetor} />
                {tres ? (
                  <ColunaDoResumo recolhivel>
                    <ResumoDaSessao resumo={resumo} config={config} pontos={pontos} aoAbrirPonto={aoAbrirPonto} aoAdicionarNaBiblioteca={adicionarDaSessao} />
                  </ColunaDoResumo>
                ) : null}
              </View>
            ) : (
              <>
                {sessaoAtual.exercicios.length >= 3 ? <EscolhaDoExercicio sessao={sessaoAtual} config={config} escolhido={escolhido} aoEscolher={escolherExercicio} /> : null}
                {itens}
              </>
            )}
          </CartaoSessao>
        );
      }}</ListaArrastavel>}</ComColunas> : null}

      {leitura ? null : <>
      <FolhasDoTreino folha={folha} abrir={setFolha} fechar={() => setFolha(null)} conteudo={c} config={config} modelo={modelo} unica={unica}
        planoId={id} salvar={editor.salvar} comDesfazer={comDesfazer} comDesfazerNoAviso={comDesfazerNoAviso} abrirGrupo={abrirGrupo}
        medidasDoCardio={(exercicioId) => (exercicioId ? demonstracoes.get(exercicioId)?.medidasDeCardio ?? null : null)} />
      {trazendo ? (
        <FolhaTrazerTreino
          conteudo={c}
          config={config}
          biblioteca={biblioteca.dados ?? []}
          bibliotecaCarregando={biblioteca.carregando && !biblioteca.dados}
          bibliotecaIndisponivel={!!biblioteca.erro && !biblioteca.dados}
          unica={unica}
          // A mesma permissão de `/leituras`: quem edita treino ou modelo.
          comArquivo={migracaoAssistidaHabilitada && (pode('TREINO_ALTERAR') || pode('MODELO_ALTERAR'))}
          alunoId={modelo ? null : estado.plano.alunoId}
          chaveDaLeitura={`treino:${id}`}
          comecarPeloTexto={trazendo === 'texto'}
          aoFechar={() => setTrazendo(null)}
          aoTrazer={trazerSessoes}
        />
      ) : null}
      <FolhaBiblioteca criarNaMontagem
        visivel={folha?.tipo === 'biblioteca'}
        multiplo={folha?.tipo === 'biblioteca' && folha.alvo.exercicio === null && !folha.alvo.cardio}
        cardio={folha?.tipo === 'biblioteca' && !!folha.alvo.cardio}
        buscaInicial={folha?.tipo === 'biblioteca' ? folha.busca : undefined}
        atual={folha?.tipo === 'biblioteca' && folha.alvo.exercicio !== null ? c.sessoes[folha.alvo.sessao]?.exercicios[folha.alvo.exercicio] : undefined}
        aoFechar={() => setFolha(null)}
        aoEscolher={(escolhidos) => {
          if (folha?.tipo !== 'biblioteca' || escolhidos.length === 0) return;
          const { sessao: si, exercicio: ei, cardio } = folha.alvo;
          setFolha(null);
          // Na folha do cardio tudo vira `CARDIO`, também o nome digitado; na outra vale a modalidade da biblioteca.
          const daBiblioteca = (escolhido: (typeof escolhidos)[number]) =>
            'id' in escolhido
              ? { campos: { exercicioId: escolhido.id, nome: escolhido.nome, videoUrl: escolhido.videoUrl }, modalidade: cardio ? 'CARDIO' : escolhido.modalidade as string | null }
              : { campos: { exercicioId: null, nome: escolhido.nome, ...(escolhido.videoUrl !== undefined ? { videoUrl: escolhido.videoUrl } : {}) }, modalidade: cardio ? 'CARDIO' : escolhido.modalidade ?? null };
          const observacaoDaMontagem = (escolhido: (typeof escolhidos)[number]) =>
            ('id' in escolhido && !escolhido.criadoNaMontagem ? null : escolhido.observacoes) ?? null;
          if (ei === null) {
            inserirNovos(si, escolhidos.map((e) => {
              const d = daBiblioteca(e);
              const observacao = observacaoDaMontagem(e);
              return comModalidade({ ...novoExercicio(), ...d.campos, observacao }, d.modalidade);
            }));
            return;
          }
          const sessao = c.sessoes[si];
          const atual = sessao?.exercicios[ei];
          if (!sessao || !atual) return;
          const d = daBiblioteca(escolhidos[0]);
          const base = { ...atual, ...d.campos, observacao: atual.observacao || observacaoDaMontagem(escolhidos[0]) };
          // A alternativa igual ao novo principal sai; de ou para cardio saem todas (outro tipo; a API recusaria).
          const novo = alternativasDepoisDaTroca(d.modalidade === atual.modalidade ? base : comModalidade(base, d.modalidade), atual.modalidade);
          // A troca tira o perfil de resistência: avisa na hora, com "Desfazer".
          const perdeOPerfil = semPerfilDoExercicio(atual) !== atual;
          // De ou para cardio as séries não servem mais: pergunta antes de apagar.
          if (trocaApagaSeries(atual, d.modalidade)) {
            setTrocaPendente({ sessaoUid: sessao.uid, exercicioUid: atual.uid, novo, apagadas: atual.series.length, alternativasApagadas: atual.alternativas?.length ?? 0, perdeOPerfil });
            return;
          }
          if (perdeOPerfil) comDesfazerNoAviso(`Exercício trocado por “${novo.nome || 'sem nome'}”; o perfil de resistência saiu.`, (a) => trocarExercicioPorUid(a, sessao.uid, atual.uid, novo));
          else mudarExercicios(si, (lista) => substituir(lista, ei, novo));
        }}
      />
      {trocaPendente ? (
        <PainelConfirmacao
          visivel
          titulo="Trocar o exercício apaga as séries?"
          mensagem={`O novo exercício ${trocaPendente.novo.modalidade === 'CARDIO' ? 'é de cardio' : 'não é de cardio'}, e a prescrição de cardio é outra. ${trocaPendente.apagadas === 1 ? 'A série atual será apagada' : `As ${trocaPendente.apagadas} séries atuais serão apagadas`}${trocaPendente.alternativasApagadas ? `, e ${trocaPendente.alternativasApagadas === 1 ? 'a alternativa de troca também' : `as ${trocaPendente.alternativasApagadas} alternativas de troca também`}` : ''}.${trocaPendente.perdeOPerfil ? ' O perfil de resistência também sai.' : ''} Dá para desfazer logo depois.`}
          rotuloConfirmar="Apagar séries e trocar"
          perigo
          aoCancelar={() => setTrocaPendente(null)}
          aoConfirmar={() => {
            const t = trocaPendente;
            setTrocaPendente(null);
            const aplicar = (a: ConteudoTreino) => trocarExercicioPorUid(a, t.sessaoUid, t.exercicioUid, t.novo);
            const rotulo = `Exercício trocado por “${t.novo.nome || 'sem nome'}”; séries apagadas`;
            if (t.perdeOPerfil) comDesfazerNoAviso(`${rotulo} e o perfil de resistência saiu.`, aplicar);
            else comDesfazer(`${rotulo}.`, aplicar);
          }}
        />
      ) : null}
      {alvoDaAlternativa && principalDaAlternativa ? (
        <FolhaBiblioteca criarNaMontagem
          visivel
          alternativaDe={principalDaAlternativa}
          cardio={principalDaAlternativa.modalidade === 'CARDIO'}
          aoFechar={() => setFolha(null)}
          aoEscolher={(escolhidos) => {
            const escolhido = escolhidos[0];
            if (!escolhido || !('id' in escolhido)) return;
            setFolha(null);
            mudarExercicios(alvoDaAlternativa.sessao, (lista) => lista.map((x) => (x.uid === alvoDaAlternativa.exercicioUid ? adicionarAlternativa(x, escolhido) : x)));
          }}
        />
      ) : null}
      {trocaEmTodas ? (
        <PainelConfirmacao
          visivel
          titulo={`Trocar em todas as sessões ${modelo ? 'deste modelo' : 'deste plano'}?`}
          mensagem={`“${trocaEmTodas.principalNome}” vira “${trocaEmTodas.nova.nome}” em ${contar(trocaEmTodas.trocados, 'exercício', 'exercícios')} (${contar(trocaEmTodas.sessoes, 'sessão', 'sessões')}). Onde “${trocaEmTodas.nova.nome}” era alternativa, “${trocaEmTodas.principalNome}” fica no lugar dela. As séries não mudam. ${trocaEmTodas.perdeOPerfil ? 'O perfil de resistência desses exercícios sai. ' : ''}${modelo ? '' : 'Muda só o rascunho: o aluno vê depois de publicar. '}Dá para desfazer logo depois.`}
          rotuloConfirmar="Trocar em todas as sessões"
          aoCancelar={() => setTrocaEmTodas(null)}
          aoConfirmar={() => {
            const t = trocaEmTodas;
            setTrocaEmTodas(null);
            // Em todas as semanas: direto no plano inteiro, fora da vista da semana.
            const rotulo = `“${t.principalNome}” trocado por “${t.nova.nome}” em todas as sessões${t.perdeOPerfil ? '; o perfil de resistência saiu' : ''}.`;
            editorDoPlano.alterarConteudo((a) => trocarEmTodasAsSessoes(a, t.principalId, t.nova).conteudo, { rotulo });
            if (t.perdeOPerfil) avisar(rotulo, 'neutro', { rotulo: 'Desfazer', aoTocar: () => editorDoPlano.desfazer(rotulo) });
          }}
        />
      ) : null}
      {folha?.tipo === 'adicionarBiblioteca' ? (
        <FolhaAdicionarNaBiblioteca exercicios={folha.exercicios} aoVincular={vincular} aoFechar={() => setFolha(null)} />
      ) : null}
      {folha?.tipo === 'grupo' && sessaoAtual ? (
        <FolhaCriarGrupo
          sessao={sessaoAtual}
          config={config}
          aoFechar={() => setFolha(null)}
          aoCriar={(indices, tecnica, voltas) => {
            setFolha(null);
            // O grupo novo fica escolhido (como o exercício novo): a edição dele abre na hora.
            const uid = novoUid();
            mudarGrupos((s) => criarGrupoPronto(s, indices, tecnica, voltas, uid));
            setExercicioSelecionadoUid(null);
            setGrupoEscolhidoUid(uid);
          }}
        />
      ) : null}
      </>}
    </>
  );
  if (leitura) {
    const p = estado.plano;
    return (
      <TelaDaVisualizacao
        colunas
        cabecalho={{ ...(modelo ? { ...doModelo, aoLadoDoTitulo: undefined } : doAluno), descricao: leitura.descricao }}
        visibilidade={modelo ? undefined : visibilidadeDoEstado(estado)}
        previa={modelo ? previaDoModelo : () => ({ tipo: 'treino', estado: { ...estado, conteudo: cheio } })}
        pdf={modelo ? undefined : { versao: p.versaoPublicada, gerar: async () => { await gerarPdfDoPlano('treino', p, cheio, undefined, unidade); } }}
        editar={leitura.editar}>
        <ComCuidadosDoAluno alunoId={modelo ? null : p.alunoId}>{corpo}</ComCuidadosDoAluno>
      </TelaDaVisualizacao>
    );
  }
  // Modelo: a tela própria (10/12: o cabeçalho com as ações rola com a página; só as colunas grudam). Plano do aluno: a área
  // de conteúdo da moldura (11/12), que tem o cabeçalho, o seletor da pasta e o cartão da atualização e não desmonta na troca.
  return (
    <ContextoDosBlocosNovos value={blocosNovos}>
      <ComCuidadosDoAluno alunoId={modelo ? null : estado.plano.alunoId}>
        {modelo
          ? <TelaDoEditor colunas tresDesde="larga" cabecalhoRola cabecalho={cabecalho} barra={cabecalhoUnico ? null : topoDoModelo(false)}>{corpo}</TelaDoEditor>
          : <ConteudoDaMoldura colunas tresDesde="larga">{topoDoAluno}{corpo}</ConteudoDaMoldura>}
      </ComCuidadosDoAluno>
    </ContextoDosBlocosNovos>
  );
}

type EditorDoTreino = ReturnType<typeof usePlanoEditor<ConteudoTreino>>;

/**
 * A vista de uma semana do editor: o estado com o conteúdo da semana e o `alterarConteudo` que grava de volta nela (o
 * histórico, o salvar e o publicar continuam os do plano inteiro). Sem semanas, o próprio editor.
 */
function editorNaSemana(e: EditorDoTreino, vista: ConteudoTreino | null, semana: number): EditorDoTreino {
  if (!e.estado || !vista || vista === e.estado.conteudo) return e;
  return {
    ...e,
    estado: { ...e.estado, conteudo: vista },
    alterarConteudo: (mudanca, opcoes) => e.alterarConteudo((a) => comSemana(a, semana, mudanca(daSemana(a, semana))), opcoes),
  };
}

/**
 * Problemas na forma da semana aberta: o caminho `semanas[w].sessoes[i]…` da semana aberta perde o prefixo, o das outras
 * semanas sai (fica no ícone da aba) e o resto (raiz, configuração) fica como está.
 */
function naSemanaAberta<P extends { caminho: string }>(lista: P[], conteudo: ConteudoTreino, semana: number): P[] {
  if (!conteudo.semanas?.length) return lista;
  const prefixo = `semanas[${semana}].`;
  return lista.flatMap((p) => {
    const w = semanaDoCaminho(p.caminho);
    if (w === null) return [p];
    return w === semana ? [{ ...p, caminho: p.caminho.slice(prefixo.length) }] : [];
  });
}

/**
 * O lápis "Editar nome e descrição" ao lado do título: o alvo de 44 centrado na primeira linha do título (32 × tamanho do texto) com
 * margens negativas, como o ⓘ (`AjudaDoCabecalho`). Sem isso ele descia 6 px e alongava a linha do título.
 */
function LapisDoNome({ aoTocar }: { aoTocar: () => void }) {
  const { fatorTexto } = useTema();
  return (
    <View style={{ marginVertical: (escalar(LINHA_DO_TITULO, fatorTexto) - ALVO_TOQUE) / 2 }}>
      <IconeBotao moldura Icone={Pencil} rotulo="Editar nome e descrição" aoTocar={aoTocar} />
    </View>
  );
}

/** Altura da primeira linha do título do `Cabecalho` (a do `AjudaDoCabecalho`). */
const LINHA_DO_TITULO = 32;

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  // Partes que andam juntas ficam mais perto entre si que dos outros blocos da tela (24).
  grupo: { gap: espaco(1.5) },
  porCima: { zIndex: 10 },
});

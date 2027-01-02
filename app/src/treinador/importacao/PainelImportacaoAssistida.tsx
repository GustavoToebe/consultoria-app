import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FilePlus2, FileSearch, FileUp, Files, ListChecks, RotateCcw, ScanSearch, Unlink } from 'lucide-react-native';
import { useRouter, type Href } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { plural } from '../../dominio/formatos';
import { erroForaDoTeste } from '../../dominio/recursoForaDoTeste';
import {
  AVISO_DA_ESPERA_LONGA,
  AVISO_DA_LEITURA_POR_IMAGEM,
  AVISO_LEITURA_NAO_TERMINOU,
  AVISO_TERMO_NAO_CONFERIDO,
  campoDoErroDoTexto,
  DICA_DE_TREINO_DESMONTADO,
  DICA_DO_ACEITAR_TODAS,
  ehImagem,
  IMAGENS_POR_LOTE,
  precisaConverter,
  rotuloDoAceitarSeguras,
  duvidasComSugestaoSegura,
  duvidasVisiveis,
  ETAPAS_DA_IMPORTACAO,
  FALHAS_ATE_AVISAR,
  focoAoEntrar,
  gerarChaveIdempotencia,
  gruposSelecionaveis,
  grupoResumido,
  idsComErro,
  idsSelecionaveisProntos,
  lidoSemIa,
  MENSAGEM_SEM_CAMERA,
  motivoParaNaoConfirmar,
  motivosAntesDeEnviar,
  partesParaJuntar,
  pedidoDoDestino,
  PODE_SAIR_DURANTE_A_LEITURA,
  recarregarDepoisDoErro,
  resumoDaBarraDeGravacao,
  resumoDaGravacao,
  resumoDaLeitura,
  resumoDoModoProcessamento,
  resumoDoResultado,
  resumoDosArquivosEmChips,
  rotuloDoLer,
  sessaoAceitaArquivos,
  sessaoPodeCancelar,
  sessaoPodeLer,
  situacaoDasEtapas,
  tetoDaEsperaMs,
  textoDaLeitura,
  textoDoErroDaImportacao,
  textoDosTravados,
  type CadastroEditavel,
  type FocoAoEntrar,
  type NumeroDaEtapa,
  type ResultadoDoEnvio,
  type SituacaoDaEtapa,
  type ValorDoDestino,
} from '../../dominio/importacaoAssistida';
import {
  comPartes,
  mapeamentoParaGravar,
  PARTES,
  partesIniciais,
  perguntasDosDocumentos,
  restaurarRevisao,
  revisaoParaSalvar,
  semLigacaoNaGravacao,
  gruposQueGanharamPagina,
} from '../../dominio/importacaoDaFicha';
import {
  aceitarSugestoes,
  adicionarArquivo,
  adicionarTexto,
  atualizarGrupo,
  cancelarSessao,
  confirmarSessao,
  criarSessao,
  excluirArquivo,
  girarArquivo,
  juntarGrupos,
  obterSessao,
  processarSessao,
  responderDuvida,
  revogarDecisao,
  salvarRevisao,
  separarPaginas,
  type ArquivoResumo,
  type ParteDaImportacao,
  type ConfirmacaoResultado,
  type DecisaoImportacao,
  type DuvidaImportacao,
  type GrupoImportavel,
  type SessaoDetalhe,
  type SugestaoDuvida,
} from '../../servicos/importacaoAssistida';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { AvisoForaDoTeste } from '../../ui/AvisoForaDoTeste';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { LinkTexto } from '../../ui/LinkTexto';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { useFaixaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { AlunoParaConferir, LinhaResumida } from './AlunoParaConferir';
import { AnamneseDaImportacao, SEM_LIGACAO, type LigacaoDaAnamnese } from './AnamneseDaImportacao';
import { ArquivosDaImportacao, ChipsDosArquivos } from './ArquivosDaImportacao';
import { EnvioDeArquivos, ResultadosDoEnvio } from './EnvioDeArquivos';
import { LinhaDasEtapas } from './EtapasDaImportacao';
import { escolherDocumentos } from './escolherDocumentos';
import { formulario, pegarEntrada, type ArquivoEscolhido } from './formularioDaImportacao';
import { converterParaJpg, descartarImagens, escolherDaGaleria, tirarFoto } from './imagensDoLote';
import { LoteDeImagens, type ArquivoDoLote } from './LoteDeImagens';
import { ImportacoesAssistidasEmAberto } from './ImportacoesAssistidasEmAberto';
import { OrigemDoArquivo, type Origem } from './OrigemDoArquivo';
import { ResultadoDaGravacao } from './ResultadoDaGravacao';
import { chaveDaEtapa, SecaoDaEtapa } from './SecaoDaEtapa';
import { TermosParaConferir } from './TermosParaConferir';
import { useFocoAoEntrar, type Focavel } from './useFocoAoEntrar';

/** O mesmo destino de `FolhaNovaImportacao`: cria o modelo de Semana de Treino já com a Folha de colar aberta. */
const COLAR_TREINO: Href = { pathname: '/treinador/planejamento', params: { aba: 'treino', tipo: 'plano_treino', novo: '1', colar: '1' } };

/** Qual ação está em andamento: uma por vez (2.7); cada botão mostra o próprio carregando. */
type Acao = 'arquivos' | 'texto' | 'processar' | 'responder' | 'aceitar' | 'revogar' | 'destino' | 'cadastro' | 'juntar' | 'arquivo' | 'confirmar' | 'cancelar' | 'retomar';
/**
 * Onde o erro aparece: perto do botão que o causou, não no topo da página (no celular ficaria fora da vista). `ler`, na
 * etapa 2; `gravar`, junto da barra da gravação; `grupo:<id>`, no aluno.
 */
type Onde = 'entrada' | 'duvidas' | 'ler' | 'gravar' | `grupo:${string}`;

const ACOMPANHAR_A_CADA_MS = 2000;

/** O que explicam as etapas 1 e 3, uma ideia por item (14/12, lista com ícones; antes, a `descricao` da seção). */
const SOBRE_OS_ARQUIVOS: readonly ItemComIcone[] = [
  { icone: Files, texto: 'PDFs de treino, DOCX de dieta, planilhas e mensagens num lote só.' },
  { icone: ListChecks, texto: 'Você confere os termos e escolhe o que gravar antes de confirmar.' },
];
const SOBRE_OS_TERMOS: readonly ItemComIcone[] = [
  { icone: ScanSearch, texto: 'Abreviações e nomes de exercícios ou alimentos que não foram reconhecidos com certeza.' },
  { icone: Unlink, texto: AVISO_TERMO_NAO_CONFERIDO },
];

/**
 * Importação assistida: enviar arquivos ou texto, ler, conferir termos e alunos, escolher o que gravar e gravar em
 * rascunho. Desde 10/12 cada etapa é uma seção numerada (`SecaoDaEtapa`) ligada à trilha do topo, com o estado e as
 * pendências (`situacaoDasEtapas`); a concluída recolhe numa linha. A sessão fica no endereço (`?sessaoId=`, 2.6): sair e voltar retoma. Uma ação por vez (2.7): a resposta de
 * uma ação nunca briga com a de outra, e o acompanhamento da leitura não sobrescreve uma ação em andamento.
 */
export function PainelImportacaoAssistida({ sessaoIdInicial, trazer, colarTexto = false }: {
  sessaoIdInicial?: string;
  /** "O que trazer" da entrada (3A): `alunos`, `treinos` ou `avaliacoes`. */
  trazer?: string;
  /** A entrada pediu "Colar texto". */
  colarTexto?: boolean;
} = {}) {
  const { pode, importacaoPorImagemHabilitada, emTeste } = useSessao();
  // Teste grátis: a importação inteira fica para depois da assinatura (o `/eu` avisa antes; o 403 da API também).
  const [recusadaNoTeste, setRecusadaNoTeste] = useState(false);
  const foraDoTeste = emTeste || recusadaNoTeste;
  const faixa = useFaixaDaTela();
  const router = useRouter();
  const { cores } = useTema();
  const { rolarAte } = useRolagem();

  const [sessao, setSessao] = useState<SessaoDetalhe | null>(null);
  const [acao, setAcaoNoEstado] = useState<Acao | null>(null);
  const acaoAtual = useRef<Acao | null>(null);
  const [erro, setErro] = useState<{ texto: string; tom: 'perigo' | 'atencao'; onde: Onde; causa: unknown } | null>(null);
  const [descartar, setDescartar] = useState(false);
  const [recarregarAbertas, setRecarregarAbertas] = useState(0);

  // Envio (2.1): o resultado por arquivo do último envio; o erro do texto colado vai no campo.
  const [envios, setEnvios] = useState<ResultadoDoEnvio[]>([]);
  // Imagens escolhidas à espera da ordem: só na memória até o "Enviar".
  const [lote, setLote] = useState<ArquivoDoLote[]>([]);
  // "Adicionar arquivos" com a etapa 1 recolhida: a área de envio aberta de novo.
  const [adicionando, setAdicionando] = useState(false);
  // "Ligar agora" (etapa 4) com a etapa 3 recolhida: os termos abertos de novo.
  const [ligando, setLigando] = useState(false);
  const [erroDoTexto, setErroDoTexto] = useState<{ campo: 'titulo' | 'conteudo'; texto: string } | null>(null);

  // Termo em edição e as respostas de um toque.
  const [duvidaAtiva, setDuvidaAtiva] = useState<DuvidaImportacao | null>(null);
  const [respostaEscolhida, setRespostaEscolhida] = useState('');
  const [referenciaEscolhida, setReferenciaEscolhida] = useState<string | null>(null);
  const [salvarDicionario, setSalvarDicionario] = useState(true);
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [revogando, setRevogando] = useState<string | null>(null);
  // Aluno em que a ação corre (destino, cadastro) e o parceiro do "Juntar com…".
  const [grupoEmAcao, setGrupoEmAcao] = useState<string | null>(null);
  const [juntando, setJuntando] = useState<string | null>(null);

  // Seleção: `null` = a pessoa ainda não mexeu e valem os prontos (2.7: a seleção já nasce com eles marcados).
  const [selecionados, setSelecionados] = useState<Set<string> | null>(null);
  const chaveIdempotenciaRef = useRef<{ assinatura: string; chave: string } | null>(null);

  // Alunos em que o treinador já disse se o aluno parecido é a mesma pessoa (só nesta tela; a API não guarda).
  const [conferidos, setConferidos] = useState<ReadonlySet<string>>(new Set());
  const [resultado, setResultado] = useState<ConfirmacaoResultado | null>(null);

  // 3A: o que gravar junto do cadastro, a ligação da anamnese, a origem aberta e o arquivo a excluir.
  const [oQueGravar, setOQueGravar] = useState<ParteDaImportacao[]>(() => partesIniciais(trazer));
  const [anamnese, setAnamnese] = useState<LigacaoDaAnamnese>(SEM_LIGACAO);
  const [origem, setOrigem] = useState<Origem | null>(null);
  const [excluindo, setExcluindo] = useState<ArquivoResumo | null>(null);
  // Onde o treinador parou (guardado na sessão): aplicado uma vez por sessão que chega, seja do endereço ou da lista.
  const [revisaoDe, setRevisaoDe] = useState<string>();
  if (sessao && sessao.id !== revisaoDe) {
    setRevisaoDe(sessao.id);
    const salva = restaurarRevisao(sessao.revisaoSalva, sessao.grupos);
    setConferidos(salva.conferidos);
    setSelecionados(salva.selecionados);
    setOQueGravar(salva.partes ?? partesIniciais(trazer));
    setAnamnese(salva.anamnese
      ? { questionarioId: salva.anamnese.questionarioId, ligacao: salva.anamnese.perguntas, conferida: true }
      : SEM_LIGACAO);
  }
  const [gruposVistos, setGruposVistos] = useState<{ sessaoId: string; grupos: GrupoImportavel[] }>();
  if (sessao && sessao.grupos !== gruposVistos?.grupos) {
    setGruposVistos({ sessaoId: sessao.id, grupos: sessao.grupos });
    const mudaram = gruposVistos?.sessaoId === sessao.id ? gruposQueGanharamPagina(gruposVistos.grupos, sessao.grupos) : [];
    if (mudaram.length) {
      setConferidos((atual) => new Set([...atual].filter((id) => !mudaram.includes(id))));
      setSelecionados((atual) => atual && new Set([...atual].filter((id) => !mudaram.includes(id))));
    }
  }
  const [gravando, setGravando] = useState<'pendentes' | 'erros'>('pendentes');

  // Espera da leitura (2.6): 5 falhas seguidas do acompanhamento, ou passar do teto, param e perguntam.
  const [esperaLonga, setEsperaLonga] = useState(false);
  const falhas = useRef(0);
  const inicioDaEspera = useRef<number | null>(null);
  const consultandoRef = useRef(false);

  const [focoInicial, setFocoInicial] = useState<FocoAoEntrar | null>(() => (sessaoIdInicial ? null : { tipo: 'titulo' }));
  const refRaiz = useRef<View>(null);
  const refLer = useRef<View>(null);
  const refTermo = useRef<View>(null);
  const refAluno = useRef<Focavel | null>(null);
  useFocoAoEntrar(focoInicial, refRaiz, refLer, refTermo, refAluno);

  const sessaoId = sessao?.id;
  const sessaoEstado = sessao?.estado;
  const totalDeArquivos = sessao?.arquivos.length ?? 0;

  // A sessão do endereço (retomar, voltar à tela). Quando é a que já está aberta (o próprio `setParams`), não lê de novo.
  const sessaoNaTela = useRef<string | undefined>(undefined);
  useEffect(() => { sessaoNaTela.current = sessaoId; }, [sessaoId]);
  useEffect(() => {
    // Sem sessão no endereço o foco já nasce no título (estado inicial).
    if (!sessaoIdInicial || sessaoIdInicial === sessaoNaTela.current) return undefined;
    let ativo = true;
    obterSessao(sessaoIdInicial).then(
      (s) => {
        if (!ativo) return;
        setSessao(s);
        setFocoInicial((atual) => atual ?? focoAoEntrar(s));
      },
      // Sessão do endereço que não abre (expirou, outra conta): fica o começo, com as importações em aberto.
      () => { if (ativo) setFocoInicial((atual) => atual ?? { tipo: 'titulo' }); },
    );
    return () => { ativo = false; };
  }, [sessaoIdInicial]);

  // Sessão aberta no endereço (2.6): sair e voltar retoma; fechar a sessão tira o parâmetro.
  const noEndereco = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (noEndereco.current === sessaoId) return;
    noEndereco.current = sessaoId;
    router.setParams({ sessaoId });
  }, [sessaoId, router]);

  useEffect(() => {
    if (!sessaoId || sessaoEstado !== 'PROCESSANDO') {
      inicioDaEspera.current = null;
      return undefined;
    }
    if (esperaLonga) return undefined;
    inicioDaEspera.current ??= Date.now();
    let ativo = true;
    const timer = setInterval(() => {
      if (Date.now() - (inicioDaEspera.current ?? Date.now()) > tetoDaEsperaMs(totalDeArquivos)) {
        setEsperaLonga(true);
        return;
      }
      // Uma consulta por vez: na troca de versão da API o pedido repete por até 2 min e o intervalo de 2 s empilharia outras.
      if (consultandoRef.current) return;
      consultandoRef.current = true;
      obterSessao(sessaoId).then(
        (atual) => {
          if (!ativo) return;
          falhas.current = 0;
          // Na fila a leitura ainda não começou: o teto da espera conta a partir da vaga, como o corte do servidor.
          if (atual.leitura?.aguardando) inicioDaEspera.current = Date.now();
          // Uma ação em andamento traz a sessão dela: o acompanhamento não a sobrescreve com uma mais velha.
          if (!acaoAtual.current) setSessao(atual);
        },
        () => {
          if (!ativo) return;
          falhas.current += 1;
          if (falhas.current >= FALHAS_ATE_AVISAR) setEsperaLonga(true);
        },
      ).finally(() => { consultandoRef.current = false; });
    }, ACOMPANHAR_A_CADA_MS);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [sessaoId, sessaoEstado, esperaLonga, totalDeArquivos]);

  // Gravou: leva ao resultado, na etapa 5 (o botão tocado fica lá em cima da barra; o resultado, abaixo dela).
  useEffect(() => {
    if (resultado) rolarAte([chaveDaEtapa(5)]);
  }, [resultado, rolarAte]);

  const continuarEsperando = () => {
    falhas.current = 0;
    inicioDaEspera.current = Date.now();
    setEsperaLonga(false);
  };

  const definirAcao = (qual: Acao | null) => {
    acaoAtual.current = qual;
    setAcaoNoEstado(qual);
  };

  /**
   * Roda uma ação com o carregando dela; com outra em andamento, não roda (2.7). Erro de sessão que mudou no servidor
   * busca a sessão de novo e avisa em âmbar; `noCampo` deixa o erro ir para um campo em vez do alerta. `true` = deu certo.
   */
  const executar = async (qual: Acao, onde: Onde, passo: () => Promise<void>, noCampo?: (e: unknown) => boolean): Promise<boolean> => {
    if (acaoAtual.current) return false;
    definirAcao(qual);
    setErro(null);
    setErroDoTexto(null);
    try {
      await passo();
      return true;
    } catch (e: unknown) {
      if (erroForaDoTeste(e)) {
        setRecusadaNoTeste(true);
        return false;
      }
      if (noCampo?.(e)) return false;
      const recarregar = recarregarDepoisDoErro(e) && sessao;
      if (recarregar) setSessao(await obterSessao(sessao.id).catch(() => sessao));
      setErro({ texto: textoDoErroDaImportacao(e, qual === 'confirmar' ? 'confirmar' : undefined), tom: recarregar ? 'atencao' : 'perigo', onde, causa: e });
      return false;
    } finally {
      definirAcao(null);
    }
  };

  // Sessão criada cujo primeiro envio falhou: a próxima tentativa a reaproveita, para não abrir outra (conta no limite de sessões).
  const sessaoReservada = useRef<string | null>(null);

  /** A tela passa à sessão quando ela tem algum arquivo, mesmo se outro do lote falhar (os aceitos não se perdem). */
  const comSessaoNova = async (enviar: (id: string) => Promise<void>) => {
    const id = sessao?.id ?? sessaoReservada.current ?? (await criarSessao()).id;
    sessaoReservada.current = id;
    try {
      await enviar(id);
    } finally {
      const atual = await obterSessao(id).catch(() => null);
      if (atual && atual.arquivos.length > 0) {
        setSessao(atual);
        sessaoReservada.current = null;
      }
    }
  };

  const jaNaSessao = () => ({ quantos: sessao?.arquivos.length ?? 0, bytes: (sessao?.arquivos ?? []).reduce((t, a) => t + (a.tamanhoBytes ?? 0), 0) });

  /**
   * Sobe os arquivos um a um (2.1): o que o app já sabe que a API recusaria nem sobe, e um recusado não para os outros.
   * O resultado de cada um fica na lista do envio.
   */
  const subir = async (lista: readonly ArquivoEscolhido[], antes: readonly ResultadoDoEnvio[] = []) => {
    const motivos = motivosAntesDeEnviar(lista, jaNaSessao(), importacaoPorImagemHabilitada);
    const resultados: ResultadoDoEnvio[] = lista.map((a, i) => ({ nome: a.nome, motivo: motivos[i] }));
    if (motivos.some((m) => m === null)) {
      await comSessaoNova(async (id) => {
        for (const [i, arquivo] of lista.entries()) {
          if (motivos[i]) continue;
          try {
            await adicionarArquivo(id, await formulario(arquivo));
          } catch (e: unknown) {
            if (erroForaDoTeste(e)) throw e;
            resultados[i] = { nome: arquivo.nome, motivo: textoDoErroDaImportacao(e) };
          }
        }
      });
    }
    setEnvios([...antes, ...resultados]);
    void descartarImagens(lista);
    // Algum arquivo entrou: a área de envio fecha (a lista e o resultado continuam à vista na etapa 1).
    if (resultados.some((r) => !r.motivo)) setAdicionando(false);
  };

  /**
   * O que foi escolhido ou solto: converte no aparelho o que precisa e, com duas ou mais imagens (ou um lote já aberto),
   * espera a ordem antes de subir. Cada recusa fica no arquivo dela.
   */
  const receber = async (escolhidos: readonly ArquivoEscolhido[], daGaleria = false, emLote = false) => {
    const novos: (ArquivoEscolhido & { falha?: string; chave?: string })[] = [];
    // Um a um: a conversão de várias imagens ao mesmo tempo estoura a memória do aparelho.
    for (const a of escolhidos) novos.push(importacaoPorImagemHabilitada && precisaConverter(a, daGaleria) ? await converterParaJpg(a) : a);
    const lista = [...lote, ...novos];
    const motivos = motivosAntesDeEnviar(lista, jaNaSessao(), importacaoPorImagemHabilitada);
    const aptos = lista.filter((_, i) => !motivos[i]);
    if (!emLote && lote.length === 0 && aptos.filter((a) => ehImagem(a.nome)).length < 2) {
      await subir(lista);
      return;
    }
    setLote(aptos.map((a) => ({ ...a, chave: a.chave ?? gerarChaveIdempotencia() })));
    setEnvios(lista.flatMap((a, i) => (motivos[i] ? [{ nome: a.nome, motivo: motivos[i] }] : [])));
    void descartarImagens(lista.filter((_, i) => motivos[i]));
  };

  const enviarLote = () => void executar('arquivos', 'entrada', async () => {
    await subir(lote, envios);
    setLote([]);
  });

  const esvaziarLote = () => {
    void descartarImagens(lote);
    setLote([]);
  };

  const escolherFotosDaGaleria = () => executar('arquivos', 'entrada', async () => {
    const vagas = Math.max(1, IMAGENS_POR_LOTE - lote.filter((a) => ehImagem(a.nome)).length);
    const escolhidas = await escolherDaGaleria(vagas);
    if (escolhidas.length) await receber(escolhidas, true);
  });

  const escolherArquivos = () => executar('arquivos', 'entrada', async () => {
    const escolhidos = await escolherDocumentos();
    if (escolhidos.length) await receber(escolhidos);
  });

  /** A foto espera no lote: dá para fotografar as outras páginas, ordenar e girar antes de enviar. */
  const fotografar = () => executar('arquivos', 'entrada', async () => {
    const fotos = await tirarFoto();
    if (!fotos) setErro({ texto: MENSAGEM_SEM_CAMERA, tom: 'atencao', onde: 'entrada', causa: null });
    else if (fotos.length) await receber(fotos, true, true);
  });

  const girarNoLote = (chave: string) => void executar('arquivos', 'entrada', async () => {
    const alvo = lote.find((a) => a.chave === chave);
    if (!alvo) return;
    const girada = await converterParaJpg(alvo, 90);
    if (girada.falha) setErro({ texto: girada.falha, tom: 'atencao', onde: 'entrada', causa: null });
    else setLote((atual) => atual.map((a) => (a.chave === chave ? { ...girada, chave } : a)));
  });

  // O que veio da entrada (lista de importações) entra uma vez, ao abrir. Fora do corpo do efeito: o envio muda o estado.
  const receberAgora = useRef(receber);
  useEffect(() => { receberAgora.current = receber; });
  const executarAgora = useRef<typeof executar | null>(null);
  useEffect(() => { executarAgora.current = executar; });
  useEffect(() => {
    if (sessaoIdInicial) return;
    const levada = pegarEntrada();
    if (!levada) return;
    void Promise.resolve().then(() => executarAgora.current?.('arquivos', 'entrada', () => receberAgora.current(levada.arquivos, levada.daGaleria, levada.emLote)));
  }, [sessaoIdInicial]);

  /** Só a página com problema (3A): gira, exclui ou troca, sem refazer as outras. */
  const noArquivo = (passo: (id: string) => Promise<void>) => {
    if (!sessao) return;
    void executar('arquivo', 'entrada', async () => {
      await passo(sessao.id);
      setEnvios([]);
    });
  };

  const girar = (arquivo: ArquivoResumo) => noArquivo(async (id) => setSessao(await girarArquivo(id, arquivo.id)));

  const excluir = () => {
    const alvo = excluindo;
    setExcluindo(null);
    if (alvo) noArquivo(async (id) => setSessao(await excluirArquivo(id, alvo.id)));
  };

  /** O novo sobe antes: se for recusado, o antigo continua lá. */
  const trocar = (arquivo: ArquivoResumo) => noArquivo(async (id) => {
    const [escolhido] = await escolherDocumentos();
    if (!escolhido) return;
    const novo: ArquivoEscolhido & { falha?: string } = importacaoPorImagemHabilitada && precisaConverter(escolhido, false)
      ? await converterParaJpg(escolhido) : escolhido;
    const atuais = jaNaSessao();
    const [motivo] = motivosAntesDeEnviar([novo], { quantos: atuais.quantos - 1, bytes: atuais.bytes - arquivo.tamanhoBytes }, importacaoPorImagemHabilitada);
    if (motivo) {
      setErro({ texto: `${novo.nome}: ${motivo}`, tom: 'atencao', onde: 'entrada', causa: null });
      return;
    }
    await adicionarArquivo(id, await formulario(novo));
    void descartarImagens([novo]);
    setSessao(await excluirArquivo(id, arquivo.id));
  });

  const soltarArquivos = (arquivos: File[]) =>
    void executar('arquivos', 'entrada', () => receber(arquivos.map((f) => ({ parte: f, nome: f.name, tamanho: f.size }))));

  const enviarTextoLivre = (titulo: string, conteudo: string) => executar('texto', 'entrada', async () => {
    await comSessaoNova((id) => adicionarTexto(id, titulo, conteudo).then(() => undefined));
    setEnvios([]);
    setAdicionando(false);
  }, (e) => {
    const campo = campoDoErroDoTexto(e);
    if (campo) setErroDoTexto({ campo, texto: textoDoErroDaImportacao(e) });
    return !!campo;
  });

  const processar = () => {
    if (!sessao) return;
    void executar('processar', 'ler', async () => {
      setSessao(await processarSessao(sessao.id));
      setEnvios([]);
    });
  };

  /** Responde um termo: pela edição (`d` é a dúvida ativa) ou direto da linha ("Usar…", "Manter como está"). */
  const responder = (d: DuvidaImportacao, resposta: string, referenciaId: string | null, salvar: boolean, daLinha: boolean) => {
    // Com outra ação em andamento nada roda: o carregando da linha é o da ação que está rodando (2.7).
    if (!sessao || !resposta.trim() || acaoAtual.current) return;
    if (daLinha) setRespondendo(d.id);
    void executar('responder', 'duvidas', async () => {
      setSessao(await responderDuvida(sessao.id, d.id, resposta.trim(), salvar, d.tipo, d.termoOriginal, referenciaId, d.ocorrenciaIds ?? null));
      if (!daLinha) {
        setDuvidaAtiva(null);
        setRespostaEscolhida('');
        setReferenciaEscolhida(null);
      }
    }).finally(() => setRespondendo(null));
  };

  const responderDaLinha = (d: DuvidaImportacao, sugestao: SugestaoDuvida | null) =>
    sugestao
      // Sugestão ligada à biblioteca (ou ao catálogo) entra no dicionário (09/12): na próxima importação o termo já
      // chega ligado. O apelido errado se apaga na tela do dicionário. Sugestão sem vínculo não é lembrada.
      ? responder(d, sugestao.termo, sugestao.referenciaId ?? null, !!sugestao.referenciaId && d.termoOriginal.trim().length <= 160 && sugestao.termo.trim().length <= 160, true)
      // "Manter como está": fica o nome do documento, sem vínculo, e nada vai ao dicionário.
      : responder(d, d.termoOriginal, null, false, true);

  const aceitarTodas = () => {
    if (!sessao) return;
    void executar('aceitar', 'duvidas', async () => {
      setSessao(await aceitarSugestoes(sessao.id, sessao.revisao));
      setDuvidaAtiva(null);
      setReferenciaEscolhida(null);
    });
  };

  const revogar = (decisao: DecisaoImportacao) => {
    if (!sessao || acaoAtual.current) return;
    setRevogando(decisao.decisaoId);
    void executar('revogar', 'duvidas', async () => {
      setSessao(await revogarDecisao(sessao.id, decisao.decisaoId, sessao.revisao));
    }).finally(() => setRevogando(null));
  };

  const limparEstadoLocalDaSessao = () => {
    setResultado(null);
    setErro(null);
    setErroDoTexto(null);
    setEnvios([]);
    esvaziarLote();
    setAdicionando(false);
    setDuvidaAtiva(null);
    setRespostaEscolhida('');
    setReferenciaEscolhida(null);
    setDescartar(false);
    setConferidos(new Set());
    setSelecionados(null);
    setOQueGravar(partesIniciais(trazer));
    setAnamnese(SEM_LIGACAO);
    setOrigem(null);
    setExcluindo(null);
    setRevisaoDe(undefined);
    setEsperaLonga(false);
    falhas.current = 0;
    chaveIdempotenciaRef.current = null;
  };

  const retomar = async (id: string) => {
    let falha: unknown = null;
    await executar('retomar', 'entrada', async () => {
      try {
        const s = await obterSessao(id);
        limparEstadoLocalDaSessao();
        setSessao(s);
      } catch (e: unknown) {
        falha = e;
      }
    });
    // O erro fica no cartão das importações em aberto, junto da linha tocada.
    if (falha) throw falha;
  };

  const conferir = (grupoId: string) => setConferidos((atual) => new Set(atual).add(grupoId));

  /** Ação num aluno: o carregando e o erro ficam nele. */
  const noGrupo = (qual: 'destino' | 'cadastro' | 'juntar', grupo: GrupoImportavel, passo: () => Promise<void>) => {
    if (acaoAtual.current) return Promise.resolve(false);
    setGrupoEmAcao(grupo.id);
    return executar(qual, `grupo:${grupo.id}`, passo).finally(() => setGrupoEmAcao(null));
  };

  const alterarDestinoDoGrupo = (grupo: GrupoImportavel, valor: ValorDoDestino | null) => {
    if (!sessao || valor === null) return;
    // "Criar aluno novo" já é o destino: só registra que o treinador respondeu, sem ir à API.
    if (valor === 'NOVO' && grupo.destino === 'CRIAR_ALUNO') return conferir(grupo.id);
    void noGrupo('destino', grupo, async () => {
      setSessao(await atualizarGrupo(sessao.id, grupo.id, pedidoDoDestino(valor)));
      conferir(grupo.id);
    });
  };

  const salvarCadastro = (grupo: GrupoImportavel, mudancas: Partial<CadastroEditavel>) => {
    if (!sessao) return Promise.resolve(false);
    return noGrupo('cadastro', grupo, async () => setSessao(await atualizarGrupo(sessao.id, grupo.id, mudancas)));
  };

  /** O cartão mudou de composição: a conferência e a marca dele deixam de valer. */
  const esquecer = (grupoId: string) => {
    setConferidos((atual) => new Set([...atual].filter((id) => id !== grupoId)));
    setSelecionados((atual) => atual && new Set([...atual].filter((id) => id !== grupoId)));
  };

  /** "Juntar as N partes": um pedido só; nunca sozinho, só no toque. */
  const juntarPartes = (grupo: GrupoImportavel, outras: string[]) => {
    if (!sessao || acaoAtual.current) return;
    setJuntando(grupo.id);
    void noGrupo('juntar', grupo, async () => {
      setSessao(await juntarGrupos(sessao.id, grupo.id, outras));
      esquecer(grupo.id);
    }).finally(() => setJuntando(null));
  };

  /** `mesmaFicha` = páginas de uma ficha só (o treinador confirmou): treino e dieta se somam. */
  const juntar = (grupo: GrupoImportavel, comGrupoId: string, mesmaFicha = false) => {
    if (!sessao || acaoAtual.current) return;
    setJuntando(comGrupoId);
    void noGrupo('juntar', grupo, async () => {
      setSessao(await juntarGrupos(sessao.id, grupo.id, comGrupoId, mesmaFicha));
      esquecer(grupo.id);
    }).finally(() => setJuntando(null));
  };

  const separar = (grupo: GrupoImportavel) => {
    if (!sessao) return;
    void noGrupo('juntar', grupo, async () => {
      setSessao(await separarPaginas(sessao.id, grupo.id));
      esquecer(grupo.id);
    });
  };

  const chaveParaTentativa = (ids: string[]): string => {
    if (!sessao) return gerarChaveIdempotencia();
    const assinatura = `${sessao.id}:${sessao.revisao}:${[...ids].sort().join(',')}:${sessao.hashPrevia ?? ''}:${oQueGravar.join(',')}:${JSON.stringify(anamneseParaGravar)}`;
    if (chaveIdempotenciaRef.current?.assinatura === assinatura) return chaveIdempotenciaRef.current.chave;
    const chave = gerarChaveIdempotencia();
    chaveIdempotenciaRef.current = { assinatura, chave };
    return chave;
  };

  /**
   * Grava os alunos dados e busca a sessão de novo: com erro ela volta à revisão, com os gravados já resumidos. Se a
   * busca falhar, a sessão que a tela tem fica (2.7): nada some, e o resultado aparece junto dos botões.
   */
  const gravar = (ids: string[], quais: 'pendentes' | 'erros') => {
    if (!sessao || ids.length === 0 || !sessao.hashPrevia || acaoAtual.current) return;
    setGravando(quais);
    const chave = chaveParaTentativa(ids);
    const hashPrevia = sessao.hashPrevia;
    void executar('confirmar', 'gravar', async () => {
      // Tudo marcado é o padrão da API: nada a mandar.
      const partesEnviadas = oQueGravar.length === PARTES.length ? null : oQueGravar;
      setResultado(await confirmarSessao(sessao.id, ids, sessao.revisao, hashPrevia, chave, partesEnviadas, anamneseParaGravar));
      const atual = await obterSessao(sessao.id).catch(() => null);
      if (atual) setSessao(atual.estado !== 'CONCLUIDA' ? atual : null);
      setRecarregarAbertas((n) => n + 1);
    });
  };

  const resetar = () => {
    setSessao(null);
    limparEstadoLocalDaSessao();
    sessaoReservada.current = null;
    setRecarregarAbertas((n) => n + 1);
  };

  const confirmarCancelamento = () => {
    if (!sessao) {
      resetar();
      return;
    }
    setDescartar(false);
    void executar('cancelar', 'entrada', async () => {
      await cancelarSessao(sessao.id);
      resetar();
    });
  };

  const documento = perguntasDosDocumentos((sessao?.grupos ?? []).filter((g) => !grupoResumido(g) && g.destino !== 'IGNORAR' && g.destino !== 'MODELO_BIBLIOTECA'));
  const podeAnamnese = pode('ANAMNESE_LER') && pode('ANAMNESE_ALTERAR') && pode('ALUNO_SENSIVEL_LER') && pode('ALUNO_SENSIVEL_ALTERAR');
  const anamneseParaGravar = podeAnamnese
    ? mapeamentoParaGravar(anamnese.questionarioId, anamnese.ligacao, documento, anamnese.conferida)
    : null;

  // Guarda onde o treinador parou, para retomar em outro aparelho. Nada mexido = nada a guardar.
  const mexeu = conferidos.size > 0 || selecionados !== null || oQueGravar.length !== PARTES.length || !!anamneseParaGravar || !!sessao?.revisaoSalva;
  const aSalvar = mexeu ? JSON.stringify(revisaoParaSalvar(conferidos, selecionados, oQueGravar, anamneseParaGravar)) : null;
  useEffect(() => {
    if (!sessaoId || sessaoEstado === 'PROCESSANDO' || sessaoEstado === 'CONCLUIDA' || !aSalvar) return undefined;
    // Sem aviso no erro: a revisão continua na tela, e a próxima mudança tenta de novo.
    const espera = setTimeout(() => { salvarRevisao(sessaoId, JSON.parse(aSalvar)).catch(() => undefined); }, 800);
    return () => clearTimeout(espera);
  }, [sessaoId, sessaoEstado, aSalvar]);

  const erroEm = (onde: Onde) => {
    if (erro?.onde !== onde) return null;
    return erro.tom === 'atencao' ? <Alerta tom="atencao" texto={erro.texto} /> : <MensagemErro texto={erro.texto} erro={erro.causa} />;
  };

  // O que se vê na conferência é o que entra: a parte desmarcada sai dos cartões, das pendências e da gravação.
  const grupos = (sessao?.grupos ?? []).map((g) => comPartes(g, oQueGravar));
  const situacoes = resultado && !sessao ? TODAS_CONCLUIDAS : situacaoDasEtapas(sessao && { ...sessao, grupos }, pode, conferidos);
  const irParaEtapa = (n: NumeroDaEtapa) => rolarAte([chaveDaEtapa(n)]);
  // Cabeçalho da página (10/12): o título e, com a sessão aberta, "Cancelar importação" (perigo secundário, com a confirmação).
  const cabecalho = (
    <Cabecalho
      titulo="Importação assistida"
      descricao="PDFs, DOCX, planilhas e texto colado num lote só. Você confere tudo antes de gravar."
      acoes={sessao && sessaoPodeCancelar(sessao.estado) ? (
        <Botao rotulo="Cancelar importação" tipo="perigo" carregando={acao === 'cancelar'} aoTocar={() => setDescartar(true)} />
      ) : undefined}
    />
  );
  const trilha = <LinhaDasEtapas situacoes={situacoes} compacta={faixa === 'compacta'} aoEscolher={irParaEtapa} />;

  // Teste grátis: o aviso e a área de envio desabilitada, sem sessão, importações em aberto nem as outras etapas.
  if (foraDoTeste) {
    return (
      <View ref={refRaiz} style={estilos.blocos}>
        <Cabecalho titulo="Importação assistida" descricao="PDFs, DOCX, planilhas e texto colado num lote só. Você confere tudo antes de gravar." />
        <AvisoForaDoTeste base="superficie" />
        <SecaoDaEtapa numero={1} situacao={situacaoDasEtapas(null, pode, conferidos)[0]}>
          <ListaComIcones itens={SOBRE_OS_ARQUIVOS} />
          <EnvioDeArquivos aoEscolher={() => undefined} aoSoltar={() => undefined} aoEnviarTexto={() => Promise.resolve(false)}
            enviando={null} ocupado erroDoTexto={null} resultados={[]} erro={null} comImagem={importacaoPorImagemHabilitada} bloqueado />
        </SecaoDaEtapa>
      </View>
    );
  }

  if (resultado && !sessao) {
    const resumo = resumoDoResultado(resultado);
    return (
      <View ref={refRaiz} style={estilos.blocos}>
        {cabecalho}
        {trilha}
        <SecaoDaEtapa numero={5} situacao={situacoes[4]} descricao={resumo.descricao ?? undefined}>
          <Texto variante="bloco" nivel={3}>{resumo.titulo}</Texto>
          <ResultadoDaGravacao resultado={resultado} titulo={false} />
          <LinhaDeAcoes>
            <Botao rotulo="Fazer outra importação" tipo="primario" aoTocar={resetar} Icone={FileUp} />
          </LinhaDeAcoes>
        </SecaoDaEtapa>
      </View>
    );
  }

  const selecionaveis = gruposSelecionaveis(grupos);
  const idsSelecionaveis = new Set(selecionaveis.map((g) => g.id));
  const prontosIds = sessao ? idsSelecionaveisProntos(grupos, pode, conferidos) : [];
  const marcados = new Set([...(selecionados ?? prontosIds)].filter((id) => idsSelecionaveis.has(id)));
  const gravaveisSelecionados = [...marcados];
  const partes = sessao ? partesParaJuntar(sessao) : new Map<string, string[]>();
  const travados = textoDosTravados(grupos);
  const comErro = idsComErro(grupos);
  const temPendentes = selecionaveis.length > 0;
  const motivoConfirmar = sessao ? motivoParaNaoConfirmar(grupos, pode, conferidos, marcados, sessao.hashPrevia) : null;
  const fraseDaGravacao = motivoConfirmar ? null : resumoDaGravacao(grupos, marcados);
  const lida = !!sessao && (sessao.estado === 'REVISANDO' || sessao.estado === 'CONCLUIDA');
  // O modo só depois de ler: antes, "Lido sem IA" seria uma afirmação sobre o que ainda não aconteceu.
  const modo = lida ? resumoDoModoProcessamento(sessao.modoProcessamento) : null;
  const decisoesAtivasPorDuvida = new Map<string, DecisaoImportacao>();
  for (const dec of sessao?.decisoes ?? []) {
    if (dec.ativa) decisoesAtivasPorDuvida.set(dec.duvidaId, dec);
  }

  const alternarSelecao = (grupoId: string, marcado: boolean) => {
    const proximo = new Set(marcados);
    if (marcado) proximo.add(grupoId);
    else proximo.delete(grupoId);
    setSelecionados(proximo);
  };

  const duvidas = duvidasVisiveis(sessao?.duvidas);
  const sugestoesUnicas = duvidasComSugestaoSegura(duvidas, pode).length;
  const semLigacao = pode('TREINO_LER') ? semLigacaoNaGravacao(grupos, marcados, duvidas, sessao?.decisoes) : null;
  const lendo = acao === 'processar' || sessao?.estado === 'PROCESSANDO';
  const podeLer = !!sessao && sessaoPodeLer(sessao.estado, sessao.arquivos);
  const aceitaArquivos = !!sessao && sessaoAceitaArquivos(sessao.estado) && !lendo;

  const loteNaTela = lote.length > 0 ? (
    <LoteDeImagens arquivos={lote} ocupado={acao !== null} enviando={acao === 'arquivos'} aoOrdenar={setLote} aoGirar={girarNoLote}
      aoTirar={(chave) => { void descartarImagens(lote.filter((a) => a.chave === chave)); setLote(lote.filter((a) => a.chave !== chave)); }}
      aoEnviar={enviarLote} aoDescartar={esvaziarLote} />
  ) : null;

  const envio = (
    <EnvioDeArquivos
      aoGaleria={Platform.OS !== 'web' && importacaoPorImagemHabilitada ? () => void escolherFotosDaGaleria() : undefined}
      aoCamera={Platform.OS !== 'web' && importacaoPorImagemHabilitada ? () => void fotografar() : undefined}
      colarAberto={colarTexto && !sessao}
      lote={sessao ? null : loteNaTela}
      aoEscolher={() => void escolherArquivos()}
      aoSoltar={soltarArquivos}
      aoEnviarTexto={enviarTextoLivre}
      enviando={acao === 'arquivos' || acao === 'texto' ? acao : null}
      ocupado={acao !== null}
      erroDoTexto={erroDoTexto}
      // Com a sessão aberta o resultado do envio fica à vista mesmo com a etapa recolhida (`sempre`).
      resultados={sessao ? [] : envios}
      erro={sessao ? null : erroEm('entrada')}
      comImagem={importacaoPorImagemHabilitada}
    />
  );

  // Etapa 1 · Arquivos: antes do envio, a área de soltar; depois, a linha do que foi enviado, "Ver" (a lista) e
  // "Adicionar arquivos" (a área de novo, 2.1), com o aviso de privacidade no ⓘ ao lado.
  const etapa1 = !sessao ? (
    <SecaoDaEtapa numero={1} situacao={situacoes[0]}>
      <ListaComIcones itens={SOBRE_OS_ARQUIVOS} />
      {envio}
    </SecaoDaEtapa>
  ) : (
    <SecaoDaEtapa
      numero={1}
      situacao={situacoes[0]}
      resumo={<ChipsDosArquivos chips={resumoDosArquivosEmChips(sessao.arquivos)} rotulo="Resumo dos arquivos" />}
      forcarAberta={adicionando && aceitaArquivos}
      acoes={aceitaArquivos ? (
        <View style={estilos.emLinha}>
          <Botao rotulo={adicionando ? 'Fechar o envio' : 'Adicionar arquivos'} tipo="secundario" Icone={adicionando ? undefined : FilePlus2}
            aoTocar={() => setAdicionando(!adicionando)} />
          {importacaoPorImagemHabilitada ? <DicaDeTexto rotulo="Aviso de privacidade" texto={AVISO_DA_LEITURA_POR_IMAGEM} /> : null}
        </View>
      ) : undefined}
      // Um fragmento vazio ainda abriria o corpo do cartão: sem nada a mostrar, nada.
      sempre={erro?.onde === 'entrada' || loteNaTela || envios.length > 0
        ? <>{erroEm('entrada')}{loteNaTela}<ResultadosDoEnvio resultados={envios} /></>
        : null}
    >
      <ArquivosDaImportacao arquivos={sessao.arquivos} acoes={aceitaArquivos ? {
        ocupado: acao !== null,
        aoVer: (arquivo) => setOrigem({ arquivo }),
        aoGirar: girar,
        aoTrocar: trocar,
        aoExcluir: setExcluindo,
      } : undefined} />
      {adicionando && aceitaArquivos ? envio : null}
    </SecaoDaEtapa>
  );

  // Etapa 2 · Leitura: o botão de ler (o principal da tela antes de ler), a espera da leitura, o "nada encontrado" ou,
  // lida, a linha do resultado.
  const nadaEncontrado = !!sessao && sessao.estado === 'REVISANDO' && grupos.length === 0 && !podeLer;
  const todosIlegiveis = !!sessao && sessao.arquivos.length > 0 && sessao.arquivos.every((a) => !!a.erroCodigo);
  const dicaSemIa = modo && sessao && lidoSemIa(sessao.modoProcessamento) ? (
    <View style={estilos.lista}>
      <Texto variante="suave">{DICA_DE_TREINO_DESMONTADO}</Texto>
      {pode('MODELO_LER') && pode('MODELO_ALTERAR') ? <LinkTexto href={COLAR_TREINO} texto="Colar treino de PDF / Docs" /> : null}
    </View>
  ) : null;
  // Lendo: só com a sessão em leitura (com o "Ler" tocado, o botão fica com o carregando até a API responder).
  const etapa2 = !sessao ? <SecaoDaEtapa numero={2} situacao={situacoes[1]} apagada /> : sessao.estado === 'PROCESSANDO' ? (
    <SecaoDaEtapa numero={2} situacao={situacoes[1]} descricao={textoDaLeitura(sessao.leitura) ?? 'Acompanhando a leitura.'}>
      <Texto>{PODE_SAIR_DURANTE_A_LEITURA}</Texto>
      {esperaLonga ? (
        <View style={estilos.lista}>
          <Alerta tom="atencao" texto={AVISO_DA_ESPERA_LONGA} />
          <LinhaDeAcoes>
            <Botao rotulo="Continuar esperando" tipo="secundario" aoTocar={continuarEsperando} />
            <Botao rotulo="Cancelar importação" tipo="perigoTexto" aoTocar={() => setDescartar(true)} />
          </LinhaDeAcoes>
        </View>
      ) : <Esqueleto />}
    </SecaoDaEtapa>
  ) : podeLer ? (
    <SecaoDaEtapa numero={2} situacao={situacoes[1]} descricao="Os arquivos são lidos e separados por aluno: cadastro, peso, treino e dieta.">
      {sessao.estado === 'ERRO' ? <Alerta tom="atencao" texto={AVISO_LEITURA_NAO_TERMINOU} /> : null}
      {erroEm('ler')}
      <LinhaDeAcoes>
        <Botao ref={refLer} rotulo={rotuloDoLer(sessao.estado)} tipo="primario" Icone={sessao.estado === 'ERRO' ? RotateCcw : FileSearch}
          carregando={acao === 'processar'} desabilitado={(!!acao && acao !== 'processar') || lote.length > 0}
          motivo={lote.length > 0 ? 'Envie ou descarte o lote de imagens antes de ler.' : 'Aguarde a ação em andamento terminar.'} aoTocar={processar} />
      </LinhaDeAcoes>
    </SecaoDaEtapa>
  ) : nadaEncontrado ? (
    <SecaoDaEtapa numero={2} situacao={situacoes[1]} sempre={modo?.alertaFallback ? <Alerta tom="atencao" texto={modo.alertaFallback} /> : null}>
      <Texto variante="bloco" nivel={3}>Nenhum aluno ou plano encontrado</Texto>
      <Alerta
        tom={todosIlegiveis ? 'perigo' : 'atencao'}
        texto={
          sessao.arquivos.some((a) => a.cobertura?.status === 'SEM_TEXTO')
            ? 'O arquivo enviado não tem texto selecionável (como um PDF escaneado). Envie um arquivo com texto selecionável ou cole o texto.'
            : todosIlegiveis
              ? 'Não foi possível ler nenhum dos arquivos enviados. Confira o motivo em cada arquivo, em "1 · Arquivos".'
              : 'Não foi possível identificar alunos, treinos ou dietas nos arquivos enviados.'
        }
      />
      <LinhaDeAcoes>
        <Botao rotulo="Cancelar e começar outra" tipo="secundario" aoTocar={() => setDescartar(true)} />
      </LinhaDeAcoes>
    </SecaoDaEtapa>
  ) : (
    <SecaoDaEtapa numero={2} situacao={situacoes[1]} resumo={resumoDaLeitura(sessao, pode)}
      sempre={modo?.alertaFallback ? <Alerta tom="atencao" texto={modo.alertaFallback} /> : null}>
      {dicaSemIa}
    </SecaoDaEtapa>
  );

  // Etapa 3 · Termos: a tabela, "N pendentes" e "Aceitar N sugestões seguras" com o ⓘ do que ele conta; tudo
  // resolvido, recolhe sozinha ("2 termos conferidos") e "Editar" reabre (para desfazer).
  const etapa3 = !lida ? <SecaoDaEtapa numero={3} situacao={situacoes[2]} apagada /> : duvidas.length === 0 ? (
    <SecaoDaEtapa numero={3} situacao={situacoes[2]} resumo="Nenhum termo para conferir" />
  ) : (
    <SecaoDaEtapa
      numero={3}
      situacao={situacoes[2]}
      rotuloDasPendencias={(n) => plural(n, 'pendente', 'pendentes')}
      resumo={plural(duvidas.length, 'termo conferido', 'termos conferidos')}
      rotuloDoVer="Editar"
      forcarAberta={ligando}
      acoes={sugestoesUnicas > 0 ? (
        <View style={estilos.emLinha}>
          <Botao rotulo={rotuloDoAceitarSeguras(sugestoesUnicas)} tipo="secundario" carregando={acao === 'aceitar'}
            desabilitado={!!acao} motivo="Aguarde a ação em andamento." aoTocar={aceitarTodas} />
          <DicaDeTexto rotulo="O que o Aceitar sugestões seguras conta" texto={DICA_DO_ACEITAR_TODAS} />
        </View>
      ) : undefined}
    >
      <ListaComIcones itens={SOBRE_OS_TERMOS} />
      {erroEm('duvidas')}
      <TermosParaConferir
        duvidas={duvidas}
        decisoes={decisoesAtivasPorDuvida}
        edicao={duvidaAtiva ? { id: duvidaAtiva.id, resposta: respostaEscolhida, salvarDicionario } : null}
        salvando={acao === 'responder' && !respondendo}
        respondendo={respondendo}
        revogando={revogando}
        buscaNaBiblioteca={pode('BIBLIOTECA_LER')}
        pendente={focoInicial?.tipo === 'termo' ? { id: focoInicial.duvidaId, ref: refTermo } : undefined}
        aoEditar={(d, resposta, referenciaId) => {
          setDuvidaAtiva(d);
          setRespostaEscolhida(resposta);
          setReferenciaEscolhida(referenciaId);
        }}
        aoMudarResposta={(texto) => {
          setRespostaEscolhida(texto);
          setReferenciaEscolhida(null);
        }}
        aoMudarDicionario={setSalvarDicionario}
        aoSalvar={() => { if (duvidaAtiva) responder(duvidaAtiva, respostaEscolhida, referenciaEscolhida, salvarDicionario, false); }}
        aoCancelar={() => {
          setDuvidaAtiva(null);
          setReferenciaEscolhida(null);
        }}
        aoResponder={responderDaLinha}
        aoResponderSituacao={(d, situacao) => responder(d, situacao, null, false, true)}
        aoRevogar={revogar}
        abrirOrigem={(d) => {
          const arquivo = sessao.arquivos.find((a) => a.nomeOriginal === d.arquivoOrigem?.trim());
          return arquivo ? () => setOrigem({ arquivo, trecho: d.trechoOriginal, termo: d.termoOriginal }) : null;
        }}
      />
    </SecaoDaEtapa>
  );

  // Etapa 4 · Escolher o que gravar: "Selecionar prontos (N)" e "Limpar seleção" no cabeçalho (motivo na dica a partir de
  // 768 px), os cartões dos alunos e, no fim, a barra: o que vai e "Gravar selecionados" com o motivo quando não dá.
  const motivoDosProntos = prontosIds.length === 0 ? 'Nenhum aluno está pronto: veja o que falta em cada um.' : undefined;
  const motivoDoLimpar = marcados.size === 0 ? 'Nenhum aluno selecionado.' : undefined;
  const acoesDaSelecao = temPendentes ? (
    <>
      <DicaDoBotao rotulo={`Selecionar prontos (${prontosIds.length})`} motivo={motivoDosProntos}>
        {(motivo) => <Botao rotulo={`Selecionar prontos (${prontosIds.length})`} tipo="secundario" desabilitado={!!motivoDosProntos} motivo={motivo}
          aoTocar={() => setSelecionados(new Set(prontosIds))} />}
      </DicaDoBotao>
      <DicaDoBotao rotulo={`Limpar seleção (${marcados.size})`} motivo={motivoDoLimpar}>
        {(motivo) => <Botao rotulo={`Limpar seleção (${marcados.size})`} tipo="secundario" desabilitado={!!motivoDoLimpar} motivo={motivo}
          aoTocar={() => setSelecionados(new Set())} />}
      </DicaDoBotao>
    </>
  ) : undefined;
  const barraDeGravar = temPendentes || comErro.length > 0 ? (
    <View style={[estilos.barra, { borderTopColor: cores.divisor }]}>
      <View style={estilos.textoDaBarra}>
        {temPendentes ? <Texto variante="bloco" numerico>{resumoDaBarraDeGravacao(grupos, marcados, pode)}</Texto> : null}
        {temPendentes && fraseDaGravacao ? <Texto variante="suave">{fraseDaGravacao}</Texto> : null}
        {temPendentes && travados ? <Texto variante="suave">{travados}</Texto> : null}
      </View>
      <LinhaDeAcoes alinhar="fim">
        {comErro.length > 0 ? (
          <Botao
            rotulo="Tentar de novo os que deram erro"
            tipo={temPendentes ? 'secundario' : 'primario'}
            Icone={RotateCcw}
            carregando={acao === 'confirmar' && gravando === 'erros'}
            desabilitado={!sessao?.hashPrevia || (!!acao && !(acao === 'confirmar' && gravando === 'erros'))}
            motivo={!sessao?.hashPrevia ? 'Atualize a sessão antes de tentar de novo.' : 'Aguarde a ação em andamento terminar.'}
            aoTocar={() => gravar(comErro, 'erros')}
          />
        ) : null}
        {temPendentes ? (
          <Botao
            rotulo={gravaveisSelecionados.length > 0 ? `Gravar selecionados (${gravaveisSelecionados.length})` : 'Gravar selecionados'}
            tipo="primario"
            Icone={CheckCircle2}
            carregando={acao === 'confirmar' && gravando === 'pendentes'}
            desabilitado={!!motivoConfirmar || (!!acao && !(acao === 'confirmar' && gravando === 'pendentes'))}
            motivo={motivoConfirmar ?? 'Aguarde a ação em andamento terminar.'}
            aoTocar={() => gravar(gravaveisSelecionados, 'pendentes')}
          />
        ) : null}
      </LinhaDeAcoes>
    </View>
  ) : null;
  const etapa4 = !lida || grupos.length === 0 ? <SecaoDaEtapa numero={4} situacao={situacoes[3]} apagada /> : (
    <SecaoDaEtapa
      numero={4}
      situacao={situacoes[3]}
      resumo={plural(grupos.length, 'aluno conferido', 'alunos conferidos')}
      rotuloDasPendencias={(n) => plural(n, 'aluno com pendência', 'alunos com pendência')}
      descricao="Confira cada aluno, escolha o destino e marque quem entra na gravação."
      acoes={acoesDaSelecao}
    >
      <View style={estilos.lista}>
        <ChipsMultiplos<ParteDaImportacao> rotulo="O que gravar junto do cadastro" opcoes={PARTES} marcados={oQueGravar} aoMudar={setOQueGravar} />
        {oQueGravar.length === 0 ? <Texto variante="suave">Só o cadastro será gravado.</Texto> : null}
      </View>
      {grupos.map((g, i) => (grupoResumido(g) ? <LinhaResumida key={g.id} grupo={g} /> : (
        <AlunoParaConferir
          key={g.id}
          grupo={g}
          grupos={grupos}
          duvidas={duvidas}
          decisoes={sessao.decisoes}
          numero={i + 1}
          pode={pode}
          conferidos={conferidos}
          selecionado={marcados.has(g.id)}
          aoSelecionar={idsSelecionaveis.has(g.id) ? (m) => alternarSelecao(g.id, m) : undefined}
          aoMudarDestino={(v) => alterarDestinoDoGrupo(g, v)}
          aoSalvarCadastro={(m) => salvarCadastro(g, m)}
          aoJuntar={(com) => juntar(g, com)}
          aoSeparar={() => separar(g)}
          aoReunir={(com) => juntar(g, com, true)}
          partes={partes.get(g.id)}
          aoJuntarPartes={() => juntarPartes(g, partes.get(g.id) ?? [])}
          juntandoPartes={grupoEmAcao === g.id && juntando === g.id}
          ocupado={acao !== null}
          salvando={acao === 'cadastro' && grupoEmAcao === g.id}
          juntando={grupoEmAcao === g.id ? juntando : null}
          erro={erroEm(`grupo:${g.id}`)}
          refDoDestino={focoInicial?.tipo === 'aluno' && focoInicial.grupoId === g.id ? refAluno : undefined}
        />
      )))}
      {documento.length > 0 && podeAnamnese ? (
        <AnamneseDaImportacao documento={documento} valor={anamnese} aoMudar={setAnamnese} ocupado={acao !== null} />
      ) : null}
      {semLigacao ? (
        <Alerta tom="atencao" titulo={semLigacao.titulo} texto={semLigacao.texto}>
          {semLigacao.podeLigarAgora ? <Botao rotulo="Ligar agora" tipo="secundario" aoTocar={() => { setLigando(true); irParaEtapa(3); }} style={{ alignSelf: 'flex-start' }} /> : null}
        </Alerta>
      ) : null}
      {erroEm('gravar')}
      {barraDeGravar}
    </SecaoDaEtapa>
  );

  // Etapa 5 · Confirmar: o resultado da última gravação (parcial: a sessão continua) ou a linha do que ela faz.
  const etapa5 = resultado ? (
    <SecaoDaEtapa numero={5} situacao={situacoes[4]}>
      <ResultadoDaGravacao resultado={resultado} />
    </SecaoDaEtapa>
  ) : <SecaoDaEtapa numero={5} situacao={situacoes[4]} apagada />;

  return (
    <View ref={refRaiz} style={estilos.blocos}>
      {cabecalho}
      {trilha}
      {etapa1}
      {!sessao ? <ImportacoesAssistidasEmAberto aoRetomar={retomar} recarregar={recarregarAbertas} /> : null}
      {etapa2}
      {etapa3}
      {etapa4}
      {etapa5}

      <PainelConfirmacao
        visivel={descartar}
        titulo="Cancelar a importação?"
        mensagem="A sessão será cancelada e os arquivos temporários serão descartados. O que já foi gravado permanece."
        rotuloConfirmar="Cancelar importação"
        perigo
        aoConfirmar={confirmarCancelamento}
        aoCancelar={() => setDescartar(false)}
      />
      <PainelConfirmacao
        visivel={!!excluindo}
        titulo="Excluir o arquivo?"
        mensagem={excluindo ? `${excluindo.nomeOriginal} sai da importação, com o que só ele trouxe. O que já foi gravado permanece.` : ''}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={excluir}
        aoCancelar={() => setExcluindo(null)}
      />
      {origem && sessao ? <OrigemDoArquivo sessaoId={sessao.id} origem={origem} aoFechar={() => setOrigem(null)} /> : null}
    </View>
  );
}

/** A tela final (tudo gravado): a trilha com as cinco etapas concluídas. */
const TODAS_CONCLUIDAS: readonly SituacaoDaEtapa[] = ETAPAS_DA_IMPORTACAO.map(() => ({ estado: 'concluida', pendencias: 0 }));

const estilos = StyleSheet.create({
  // 24 px entre blocos; 8 px dentro de um grupo de texto e ações.
  blocos: { gap: espaco(3) },
  lista: { gap: espaco(1) },
  emLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  // A barra da gravação fecha a etapa 4: o que vai à esquerda, as ações à direita; quebra no celular.
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(2), borderTopWidth: 1, paddingTop: espaco(2) },
  textoDaBarra: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, gap: espaco(0.5), paddingTop: espaco(1) },
});

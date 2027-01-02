import { useSessao } from '../../../sessao/SessaoProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, FileText, UserCheck, UserMinus } from 'lucide-react-native';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';

import { aluno as buscarAluno, alterarSituacaoAluno, consultoria as buscarConsultoria } from '../../../api/rotas';
import { comMotivoVisivel } from '../../../dominio/acessoAoApp';
import { partesDeLiberar } from '../../../dominio/liberarAluno';
import { cicloDoAluno } from '../../../dominio/periodo';
import { acompanhamentoEmDuasPilhas, evolucaoEmDuasPilhas } from '../../../dominio/colunasDaFicha';
import { ABAS_DA_FICHA, abaDaUrl, abaParaEditar, abaParaPasta, abasVisiveis, blocosDaAba, mostraMobilidade, type AbaDaFicha, type BlocoDaFicha } from '../../../dominio/fichaDoAluno';
import type { AlunoDetalhe } from '../../../api/tipos';
import type { ContratacaoResponse } from '../../../api/financeiroTipos';
import { CODIGO_CONTRATO_FECHADO_VIGENTE, travaDoInativar } from '../../../dominio/saidaDoPlano';
import { espaco, LARGURA_LISTA } from '../../../tema/tokens';
import { CabecalhoDaFicha } from '../../../treinador/CabecalhoDaFicha';
import { CartaoAcesso } from '../../../treinador/CartaoAcesso';
import { CartaoPrazoDeAcesso } from '../../../treinador/CartaoPrazoDeAcesso';
import { CartaoExames } from '../../../treinador/CartaoExames';
import { CartaoEvolucaoRespostas } from '../../../treinador/CartaoEvolucaoRespostas';
import { CartaoFrequencia, useAcompanhamentoDoAluno } from '../../../treinador/CartaoFrequencia';
import { CartaoAgua } from '../../../treinador/CartaoAgua';
import { CartaoCardio } from '../../../treinador/CartaoCardio';
import { CartaoAdesaoDaDieta } from '../../../treinador/CartaoAdesaoDaDieta';
import { CartaoRecordesDaSemana } from '../../../treinador/CartaoRecordesDaSemana';
import { AvisoDoInativar, useResumoDoInativar } from '../../../treinador/financeiro/AvisoDoInativar';
import { FolhaDeEncerrar } from '../../../treinador/financeiro/FolhaDeEncerrar';
import { CartaoTreinosConcluidos } from '../../../treinador/CartaoTreinosConcluidos';
import { CartaoTrocasDeExercicio } from '../../../treinador/CartaoTrocasDeExercicio';
import { FolhaDeAcoes } from '../../../treinador/FolhaDeAcoes';
import { FolhaLiberarAluno } from '../../../treinador/FolhaLiberarAluno';
import { FotoDePerfilEditavel } from '../../../treinador/FotoDePerfilEditavel';
import { EditorDaAgenda } from '../../../treinador/agenda/EditorDaAgenda';
import { FolhaDaTarefa } from '../../../treinador/tarefas/FolhaDaTarefa';
import { ehDesktop } from '../../../plataforma/ambiente';
import { SetasDeAluno } from '../../../treinador/SetasDeAluno';
import { ResumoDoAluno } from '../../../treinador/ResumoDoAluno';
import { CartaoPeso } from '../../../treinador/CartaoPeso';
import { CartaoAvaliacaoFisica } from '../../../treinador/CartaoAvaliacaoFisica';
import { CartaoFotos } from '../../../fotos/CartaoFotos';
import { ProgressoPorExercicio } from '../../../treinador/evolucao/ProgressoPorExercicio';
import { periodoInicial, SeletorDePeriodo } from '../../../treinador/evolucao/SeletorDePeriodo';
import { CartaoEsforcoEDuracao } from '../../../treinador/treinoConcluido/CartaoEsforcoEDuracao';
import { CartaoPastas, useRenovarPasta } from '../../../treinador/CartaoPastas';
import { CartaoAnamnese } from '../../../treinador/anamnese/CartaoAnamnese';
import { CartaoCuidados } from '../../../treinador/CartaoCuidados';
import { BlocosDaFicha, type ColunaDaFicha } from '../../../treinador/BlocosDaFicha';
import { CartaoPlanoContratado } from '../../../treinador/financeiro/CartaoPlanoContratado';
import { CartaoContratos } from '../../../treinador/contratos/CartaoContratos';
import { DadosDoAluno } from '../../../treinador/DadosDoAluno';
import { AcoesDePrivacidade } from '../../../treinador/privacidade/AcoesDePrivacidade';
import { Abas } from '../../../ui/Abas';
import { esquecerAluno, lembrarAluno } from '../../../ui/alunosRecentes';
import { useAviso } from '../../../ui/Aviso';
import { Botao } from '../../../ui/Botao';
import { useSaidaGuardada } from '../../../ui/GuardaDeSaida';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { depoisDeFecharAsFolhas, usePassoNoHistorico } from '../../../ui/historicoDasFolhas';
import { useAvisoDoPlano } from '../../../ui/useAvisoDoPlano';
import { usePercursoDoAluno } from '../../../ui/percursoDaLista';
import { PainelConfirmacao } from '../../../ui/PainelConfirmacao';
import { ColunasMedidas } from '../../../aluno/inicio/ColunasMedidas';
import { Tela } from '../../../ui/Tela';
import { useRolagem } from '../../../ui/RolagemComTopo';
import { esquecerDaSessao } from '../../../ui/cacheDaSessao';
import { envelhecerFichaAoChegar, useCarregarDaFicha } from '../../../treinador/cacheDaFicha';
import { ORDEM_DO_PRE_CARREGAMENTO, preCarregarBlocosDaFicha } from '../../../treinador/preCarregarDaFicha';
import { chaveDoAluno } from '../../../treinador/plano/cacheDosPlanos';
import { useFaixaDeLargura } from '../../../ui/useFaixaDeLargura';

/**
 * Ficha do aluno em cinco abas (`?aba=resumo|planos|acompanhamento|evolucao|ficha`; regra pura em `dominio/fichaDoAluno`):
 * o cabeçalho é o da ficha (`CabecalhoDaFicha`, 18/11: foto, nome, datas, situação e ⋯); o Resumo (`ResumoDoAluno`) traz só o que decide a
 * próxima ação, numa coluna; os blocos das outras abas e a condição de cada um vêm de `blocosDaAba`, e aba sem bloco
 * permitido não aparece. Cada bloco busca e trata o próprio erro, então um que falha não derruba os outros.
 * `?secao=acesso` (o "Abrir acesso ao app" do Resumo) rola até o bloco Acesso ao app da aba Ficha e sai do endereço;
 * `?secao=trocas` (as trocas do Início) faz o mesmo com o cartão das trocas, na aba Acompanhamento.
 * Ações raras (inativar, exportar, anonimizar) ficam no menu ⋯ do cabeçalho, fora das abas.
 */
/** Quanto a aba aberta espera antes de pré-carregar as outras (a dela vai primeiro na rede). */
const ESPERA_DO_PRE_CARREGAMENTO = 800;

/** Outro aluno é outra ficha: as setas trocam o id sem sair da rota, e nada do aluno de antes (período, pasta pedida, edição) pode ficar. */
export default function RotaDaFicha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FichaAluno key={id} />;
}

function FichaAluno() {
  const { id, pastaId, editar, aba: abaPedida, secao, gerarContrato, contratacaoId, contrato: contratoPedido, liberar } = useLocalSearchParams<{
    id: string; pastaId?: string; editar?: string; aba?: string; secao?: string; gerarContrato?: string; contratacaoId?: string; contrato?: string; liberar?: string;
  }>();
  const { pode, pagamentosHabilitados, retornoHabilitado, contratosHabilitados, suporte } = useSessao();
  const { confirmar } = useSaidaGuardada();
  const { avisar } = useAviso();
  const contexto = { pode, pagamentosHabilitados, retornoHabilitado, contratosHabilitados };
  const visiveis = abasVisiveis(contexto);
  // `?editar=1` e `?pastaId=` mandam na aba até saírem do endereço (quem os consome grava a aba junto, para não voltar ao Resumo).
  const aba: AbaDaFicha = abaParaEditar(editar) ?? abaParaPasta(pastaId) ?? abaDaUrl(abaPedida, visiveis);
  // O aluno pelo cache da ficha (texto D, 15/12; a mesma chave dos editores do plano): voltar à ficha mostra na hora.
  const { dados: alunoDaApi, erro, carregando, recarregar, definir: definirNoCache } = useCarregarDaFicha(id ? chaveDoAluno(id) : null, () => buscarAluno(id!));
  // A meta do peso vai em cada registro da lista de pesos: salvar outra meta faz o cartão (remontado pela `key`) buscar de
  // novo em vez de ler o guardado com as cores de antes.
  const definir = (novo: AlunoDetalhe) => {
    if (id && (novo.metaDoPeso !== alunoDaApi?.metaDoPeso || novo.metaDoPesoKg !== alunoDaApi?.metaDoPesoKg)) esquecerDaSessao(`peso:${id}`);
    definirNoCache(novo);
  };
  // Sem `FINANCEIRO_LER` o atraso não aparece: o `ATRASO` vira `MANUAL` aqui, antes de qualquer cartão, selo ou ação.
  const veFinanceiro = pode('FINANCEIRO_LER');
  const aluno = useMemo(() => (alunoDaApi ? comMotivoVisivel(alunoDaApi, veFinanceiro) : alunoDaApi), [alunoDaApi, veFinanceiro]);
  // Ciclo padrão da consultoria (V009). Quem não pode ler a consultoria fica só com o do aluno.
  // A meta do peso padrão vem na mesma resposta: os Dados do aluno dizem qual é o "Padrão da consultoria" (texto B, 14/12).
  const daConsultoria = useCarregarDaFicha('consultoria-ciclo', () => buscarConsultoria().then((c) => ({ dias: c.diasAtualizacaoPadrao ?? null, meta: c.metaDoPeso ?? null }), () => null)).dados ?? null;
  const padrao = daConsultoria?.dias ?? null;
  // Finalizar uma pasta ou aplicar uma alteração da anamnese pode gravar peso: o cartão de peso é remontado para buscar de novo.
  const [geracaoPeso, setGeracaoPesoNoEstado] = useState(0);
  // O peso novo vale também para o guardado da ficha: sem esquecer, o cartão remontado leria o de antes (cache, 15/12).
  const setGeracaoPeso = (mudar: (g: number) => number) => {
    if (id) esquecerDaSessao(`peso:${id}`);
    setGeracaoPesoNoEstado(mudar);
  };
  // Mudou alguma pasta (aqui ou pelo resumo): resumo, frequência e lista de pastas buscam de novo.
  const [geracaoPastas, setGeracaoPastas] = useState(0);
  const mudouPastas = () => {
    // O Resumo não pode voltar dizendo "Sem próxima atualização" logo depois de ela ser criada.
    if (id) esquecerDaSessao(`resumo-atualizacao:${id}`);
    setGeracaoPastas((g) => g + 1);
  };
  // Encerrar o contrato ou inativar pelo painel do menu ⋯ muda as cobranças: o cartão Plano contratado é remontado.
  const [geracaoFinanceiro, setGeracaoFinanceiro] = useState(0);
  const acompanhamento = useAcompanhamentoDoAluno(id ?? '', geracaoPastas);
  // O período único da Evolução (22/12) mora aqui para sobreviver à troca de aba; `mexeu` diz se a pessoa já escolheu um.
  const [periodoDaAba, setPeriodoDaAba] = useState(() => ({ ...periodoInicial(), mexeu: false }));
  const verTudo = periodoDaAba.escolha === 'TUDO' ? undefined : () => setPeriodoDaAba({ ...periodoInicial('TUDO'), mexeu: true });
  const naEvolucao = { periodo: periodoDaAba.periodo, aoVerTudo: verTudo };
  const renovacao = useRenovarPasta(aluno ? cicloDoAluno(aluno.diasAtualizacao, padrao) : null, mudouPastas);
  // Os últimos alunos abertos da busca global (31/12); o anonimizado sai da lista.
  const nomeParaLembrar = aluno && !aluno.anonimizado ? aluno.nome : null;
  const chegouId = aluno?.id;
  useEffect(() => {
    if (!chegouId) return;
    if (nomeParaLembrar === null) esquecerAluno(chegouId);
    else lembrarAluno({ id: chegouId, nome: nomeParaLembrar });
  }, [chegouId, nomeParaLembrar]);
  const [marcando, setMarcando] = useState(false);
  const [criandoTarefa, setCriandoTarefa] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirmarSituacao, setConfirmarSituacao] = useState(false);
  // `?pastaId=` ("Voltar à pasta", "Abrir pasta" da atualização, a atividade recente) abre a Folha da pasta na aba Planos e
  // sai do endereço na hora, como o `?editar=1`: recarregar a ficha não reabre a Folha e o voltar do navegador não tem
  // passo sobrando (C22). O pedido guarda o id e uma contagem: a Folha abre de novo quando outro pedido chega com a ficha
  // já na tela (o "Voltar à pasta" volta a esta ficha pela pilha em vez de empilhar outra).
  const [pedidoDePasta, setPedidoDePasta] = useState<{ id?: string; vez: number }>({ id: pastaId, vez: 0 });
  const pastaVista = useRef(pastaId);
  useEffect(() => {
    if (!pastaId) { pastaVista.current = undefined; return; }
    const novo = pastaVista.current !== pastaId;
    pastaVista.current = pastaId;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      if (novo) setPedidoDePasta((p) => ({ id: pastaId, vez: p.vez + 1 }));
      router.setParams({ pastaId: undefined, aba: 'planos' });
    });
    return () => { vivo = false; };
  }, [pastaId]);
  // Edição dos Dados do aluno (D3, 18/11): é um passo do histórico, como uma Folha (`usePassoNoHistorico`, só na web). O
  // voltar do navegador, a seta e o voltar do Android saem dela para a leitura, na mesma aba; com alteração pendente, o
  // `confirmar` pergunta "Sair sem salvar?" e, se a pessoa ficar, a entrada volta a ser empilhada.
  const [edicaoPedida, setEditando] = useState(false);
  const podeEditar = !!aluno && !aluno.anonimizado && pode('ALUNO_ALTERAR');
  // Derivado: anonimizado (pelo ⋯) ou sem a permissão, a edição fecha sozinha.
  const editando = edicaoPedida && podeEditar;
  const sairDaEdicao = () => confirmar(() => setEditando(false));
  usePassoNoHistorico(editando, sairDaEdicao);
  useEffect(() => {
    if (!editando || Platform.OS === 'web') return;
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => { sairDaEdicao(); return true; });
    return () => assinatura.remove();
  });
  // `?editar=1` (o lápis da lista de alunos) abre já editando, para quem pode, e sai do endereço antes de a edição entrar no
  // histórico: a entrada de baixo fica sem o `editar` e o voltar cai na leitura, não reabre a edição.
  const alunoChegou = !!aluno;
  useEffect(() => {
    if (editar !== '1' || !alunoChegou) return;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      router.setParams({ editar: undefined, aba: 'ficha' });
      // Fora do `vivo`: o `setParams` tira o `editar` e o efeito roda de novo antes deste passo.
      if (podeEditar) setTimeout(() => setEditando(true), 0);
    });
    return () => { vivo = false; };
  }, [editar, alunoChegou, podeEditar]);
  // `?liberar=1` (o "Salvar aluno" do cadastro) abre a folha de enviar acesso, usar pacote e contratar plano, e sai do endereço antes
  // de ela entrar no histórico, como o `?editar=1`.
  const [liberando, setLiberando] = useState(false);
  const partes = aluno?.ativo && !aluno.anonimizado ? partesDeLiberar({ pode, pagamentosHabilitados }) : null;
  useEffect(() => {
    if (liberar !== '1' || !alunoChegou) return;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      router.setParams({ liberar: undefined });
      setTimeout(() => setLiberando(true), 0);
    });
    return () => { vivo = false; };
  }, [liberar, alunoChegou]);
  // `setParams` e não `push`: o push remonta a ficha (busca tudo de novo). Com o cadastro aberto e alterado, a troca pergunta
  // antes. Sair de Planos esquece a pasta pedida, senão a Folha reabriria ao voltar. Saindo da edição, o endereço só muda
  // depois de a entrada dela sair do histórico (senão a volta desfaria a troca de aba); vale também logo depois do Salvar,
  // que fecha a edição com essa volta ainda a caminho. Sem volta pendente, `depoisDeFecharAsFolhas` troca na hora.
  const setAba = (valor: AbaDaFicha) => {
    if (valor === aba) return;
    confirmar(() => {
      if (aba === 'planos') setPedidoDePasta((p) => ({ id: undefined, vez: p.vez }));
      setEditando(false);
      depoisDeFecharAsFolhas(() => router.setParams({ aba: valor }));
    });
  };
  // Texto D (15/12): 800 ms depois de o aluno chegar, as outras abas vêm para o cache da ficha (Planos e Acompanhamento
  // primeiro); a troca mostra na hora. Uma vez por aluno (trocar de aba rápido não adia); a aba e a permissão de agora ficam
  // numa ref.
  // Antes de os cartões lerem o cache (o inicializador roda no primeiro desenho, antes dos filhos): chegar à ficha revalida.
  useState(() => { if (id) envelhecerFichaAoChegar(id); return null; });
  const paraPreCarregar = useRef({ visiveis, contexto, pode, aba });
  useEffect(() => { paraPreCarregar.current = { visiveis, contexto, pode, aba }; });
  const alunoCarregado = aluno?.id ?? null;
  useEffect(() => {
    if (!alunoCarregado) return;
    const relogio = setTimeout(() => {
      const { visiveis: abas, contexto: ctx, pode: podeAgora, aba: aberta } = paraPreCarregar.current;
      for (const t of ORDEM_DO_PRE_CARREGAMENTO) if (t !== aberta && abas.includes(t)) preCarregarBlocosDaFicha(blocosDaAba(t, ctx), alunoCarregado, podeAgora);
    }, ESPERA_DO_PRE_CARREGAMENTO);
    return () => clearTimeout(relogio);
  }, [alunoCarregado]);
  // `?gerarContrato=1` (ex.: vindo de Nova Contratação) abre a geração na aba Contratos e limpa o param do endereço.
  const [pedidoDeContrato, setPedidoDeContrato] = useState<{ vez: number; contratacaoId: string | null }>({ vez: 0, contratacaoId: null });
  useEffect(() => {
    if (gerarContrato !== '1' || aba !== 'contratos') return;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      setPedidoDeContrato((p) => ({ vez: p.vez + 1, contratacaoId: contratacaoId ?? null }));
      router.setParams({ gerarContrato: undefined, contratacaoId: undefined });
    });
    return () => { vivo = false; };
  }, [gerarContrato, contratacaoId, aba]);

  const percurso = usePercursoDoAluno(id);
  const irParaOAluno = (outro: string) => {
    setEditando(false);
    depoisDeFecharAsFolhas(() => router.replace({ pathname: '/treinador/alunos/[id]', params: { id: outro, aba } }));
  };

  const [folhaDaFoto, setFolhaDaFoto] = useState(false);
  // Largura da área da ficha, medida no cabeçalho (que existe antes de o aluno chegar): as pilhas do Acompanhamento e da
  // Evolução e as três colunas do Resumo já nascem no arranjo certo, sem montar numa coluna e remontar em duas (o que
  // buscaria tudo de novo).
  const { largura, aoMedir } = useFaixaDeLargura();
  // Medida uma vez, fica medida: a largura volta a 0 com o cabeçalho escondido (mídia de impressão), e a aba não pode desmontar (o bloco do PDF mora nela).
  const [mediu, setMediu] = useState(false);
  if (largura > 0 && !mediu) setMediu(true);
  const voltar = () => (editando ? sairDaEdicao()
    : confirmar(() => (router.canGoBack() ? router.back() : router.replace('/treinador/alunos'))));
  // "Abrir acesso ao app" do Resumo: a aba Ficha abre já no bloco do acesso (só leva até lá; nada é enviado).
  const acessoRef = useRef<View>(null);
  // O bloco só monta depois de a aba medir a largura (`BlocosDaFicha`): a rolagem espera ele aparecer.
  const [acessoMedido, setAcessoMedido] = useState(0);
  // As colunas ainda podem trocar peças de lugar depois da primeira rolagem: rola de novo quando assentam, e só então tira o `?secao`.
  const [colunasAssentadas, setColunasAssentadas] = useState(false);
  useEffect(() => {
    if (secao !== 'acesso' || aba !== 'ficha' || !alunoChegou || !acessoRef.current) return;
    // shortcut: só a web rola até o bloco; no celular a aba abre no topo, rolar exige o ScrollView da Tela.
    if (Platform.OS === 'web') (acessoRef.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'start' });
    if (colunasAssentadas) router.setParams({ secao: undefined });
  }, [secao, aba, alunoChegou, acessoMedido, colunasAssentadas]);
  const temMenu = !!aluno &&((pode('ALUNO_ALTERAR') && !aluno.anonimizado) || pode('ALUNO_EXPORTAR') || (pode('ALUNO_ANONIMIZAR') && !aluno.ativo && !aluno.anonimizado));

  // `esticar`: o último cartão de uma coluna dos Dados ou de uma pilha do Acompanhamento ou da Evolução cresce até a base da linha (09/12; 11/12 Treinos e Recordes);
  // sem ele (a linha das contagens), Frequência e Água esticam até a altura da linha, como antes.
  const bloco = (b: BlocoDaFicha, a: AlunoDetalhe, colunas?: ColunaDaFicha[], esticar?: boolean): ReactNode => {
    switch (b) {
      case 'pastas':
        return <CartaoPastas key={`${a.id}:${pedidoDePasta.vez}`} pastaInicialId={pedidoDePasta.id} alunoId={a.id} alunoNome={a.nome} diasAtualizacao={cicloDoAluno(a.diasAtualizacao, padrao)}
          geracao={geracaoPastas} aoMudar={mudouPastas} aoGravarPeso={() => setGeracaoPeso((g) => g + 1)} acompanhamento={acompanhamento} />;
      case 'frequencia': return <CartaoFrequencia alunoId={a.id} acompanhamento={acompanhamento} comMobilidade={mostraMobilidade(contexto)} esticar={esticar ?? true} />;
      case 'agua': return <CartaoAgua alunoId={a.id} comDieta={pode('DIETA_LER')} esticar={esticar ?? true} />;
      // Retorno ao aluno (Engajamento 0.5): treinos concluídos com o "Visto" e os recordes da semana.
      case 'treinosConcluidos': return <CartaoTreinosConcluidos alunoId={a.id} esticar={esticar} />;
      case 'cardio': return <CartaoCardio alunoId={a.id} esticar={esticar} />;
      case 'recordesDaSemana': return <CartaoRecordesDaSemana alunoId={a.id} esticar={esticar} />;
      // `?secao=trocas` (a Folha "Trocas para ver" do Início): o cartão rola até ele quando a lista chega e sai do endereço.
      case 'trocasDeExercicio':
        return <CartaoTrocasDeExercicio alunoId={a.id} rolarAte={secao === 'trocas'} aoRolar={() => router.setParams({ secao: undefined })} esticar={esticar} />;
      case 'evolucaoDasRespostas': return <CartaoEvolucaoRespostas alunoId={a.id} esticar={esticar} />;
      // Esforço e duração por treino (30/11) moram no bloco do progresso, sem bloco novo na regra das abas: vêm das sessões
      // concluídas, que só existem com a chave do retorno.
      case 'progresso':
        return retornoHabilitado ? (
          <View style={[estilos.blocoDoProgresso, esticar ? estilos.esticar : null]}>
            <ProgressoPorExercicio alunoId={a.id} pastas={acompanhamento.dados?.pastas ?? []} {...naEvolucao} />
            <CartaoEsforcoEDuracao alunoId={a.id} esticar={esticar} {...naEvolucao} />
          </View>
        ) : <ProgressoPorExercicio alunoId={a.id} pastas={acompanhamento.dados?.pastas ?? []} esticar={esticar} {...naEvolucao} />;
      // A meta na chave: salvar outra meta na ficha busca o peso de novo, e as cores vêm da meta de cada item.
      case 'peso': return <CartaoPeso key={`${geracaoPeso}:${a.metaDoPeso ?? ''}:${a.metaDoPesoKg ?? ''}`} alunoId={a.id} metaDoPesoKg={a.metaDoPesoKg} style={esticar ? estilos.esticar : undefined} {...naEvolucao} />;
      // Geração e meta como props (não na `key`): o registrar peso da folha sobe a geração e remontar fecharia a folha.
      case 'avaliacaoFisica': return <CartaoAvaliacaoFisica alunoId={a.id} alunoNome={a.nome} anonimizado={a.anonimizado} geracaoPeso={geracaoPeso} metaDoPeso={a.metaDoPeso ?? null}
        aoRegistrarPeso={() => setGeracaoPeso((g) => g + 1)} esticar={esticar} {...naEvolucao} />;
      case 'exames': return <CartaoExames alunoId={a.id} anonimizado={a.anonimizado} esticar={esticar} />;
      case 'fotos': return <CartaoFotos alunoId={a.id} autorizadoEm={a.usoDeImagemAutorizadoEm} aoRecarregar={recarregar} style={esticar ? estilos.esticar : undefined}
        // Só depois de a pessoa escolher um período: as fotos antigas são de antes dos 12 meses de partida e sumiriam sem aviso.
        periodo={periodoDaAba.mexeu ? periodoDaAba.periodo : undefined}
        podeAdicionarAntigas={pode('FOTO_HISTORICA_ALTERAR') && !a.anonimizado}
        aoMudarPeso={pode('ALUNO_SENSIVEL_ALTERAR') && !a.anonimizado ? () => setGeracaoPeso((g) => g + 1) : undefined} />;
      // Sem cartão em volta: as quatro seções são os cartões (dentro de um cartão vai divisor, não outro contorno). Em duas
      // colunas (24/11), os blocos de cada uma seguem as seções dela (`colunas`, do `BlocosDaFicha`).
      case 'dadosDoAluno': return <DadosDoAluno aluno={a} padrao={padrao} metaPadrao={daConsultoria?.meta ?? null} aoAlterar={definir} editando={editando} aoEditar={setEditando} colunas={colunas} />;
      // Bloco próprio (guia de 11/11, pág. 34; compacto desde 23/11): situação, conta vinculada e as formas de dar o acesso.
      case 'acessoAoApp':
        return <View ref={acessoRef} nativeID="acesso-ao-app" onLayout={() => setAcessoMedido((n) => n + 1)} style={esticar ? estilos.esticar : undefined}><CartaoAcesso aluno={a} aoAlterar={definir} esticar={esticar} /></View>;
      case 'prazoDeAcesso': return <CartaoPrazoDeAcesso aluno={a} />;
      case 'planoContratado':
        return <CartaoPlanoContratado key={geracaoFinanceiro} alunoId={a.id} ativo={a.ativo} anonimizado={a.anonimizado} alunoNome={a.nome} telefoneAluno={a.telefone}
          dataNascimento={a.dataNascimento} alunoAcessoMotivo={a.acessoDesativadoMotivo} aoAlterarAluno={definir} esticar={esticar}
          aoGerarContrato={(cId) => router.setParams({ aba: 'contratos', gerarContrato: '1', contratacaoId: cId })} />;
      // Contrato digital (aba Contratos): modelos e PDFs gerados para o aluno assinar.
      case 'contratos':
        return <CartaoContratos alunoId={a.id} alunoNome={a.nome} dataNascimento={a.dataNascimento} ativo={a.ativo} anonimizado={a.anonimizado}
          pedidoDeGeracao={pedidoDeContrato} contratoInicialId={contratoPedido ?? null} />;
      case 'anamnese':
        return <CartaoAnamnese alunoId={a.id} aluno={{ nome: a.nome, telefone: a.telefone }} anonimizado={a.anonimizado} aoMudarCadastro={() => { recarregar(); setGeracaoPeso((g) => g + 1); }} esticar={esticar} />;
      case 'cuidados':
        return <CartaoCuidados alunoId={a.id} anonimizado={a.anonimizado} esticar={esticar} />;
    }
  };

  const conteudoDaAba = (a: AlunoDetalhe): ReactNode => {
    if (aba === 'resumo') {
      return (
        <ResumoDoAluno aluno={a} largura={largura} acompanhamento={acompanhamento} abas={visiveis} aoRenovar={renovacao.pedir} aoAbrirAba={setAba}
          aoAbrirAcesso={() => confirmar(() => router.setParams({ aba: 'ficha', secao: 'acesso' }))}
          aoAbrirPasta={(p) => router.setParams({ pastaId: p })} />
      );
    }
    const lista = blocosDaAba(aba, contexto);
    // Ficha › Dados (24/11): as colunas independentes (duas, ou três pela largura medida) e a ordem no celular moram no `BlocosDaFicha`.
    if (aba === 'ficha') return <BlocosDaFicha alunoId={a.id} blocos={lista} largura={largura} editando={editando} aoAssentar={setColunasAssentadas} bloco={(b, colunas, esticar) => bloco(b, a, colunas, esticar)} />;
    const seletor = aba === 'evolucao' ? (
      <View style={estilos.topoDaEvolucao}>
        <View style={estilos.periodo}><SeletorDePeriodo valor={periodoDaAba} aoMudar={(p) => setPeriodoDaAba({ ...p, mexeu: true })} /></View>
        {pode('REGISTRO_LER') ? (
          <Botao rotulo="Relatório" rotuloAcessivel="Abrir o relatório do aluno" tipo="secundario" Icone={FileText}
            aoTocar={() => router.navigate({ pathname: '/treinador/alunos/[id]/relatorio', params: { id: a.id } })} />
        ) : null}
      </View>
    ) : null;
    // Tela larga (24/11): Acompanhamento e Evolução em duas pilhas quando cada uma tem 1000 px (2560 em diante), equilibradas
    // pela altura medida (Evolução 28/11; Acompanhamento 11/12).
    const pilhas = aba === 'evolucao' ? (evolucaoEmDuasPilhas(lista, largura, espaco(3)) ? lista : null)
      : aba === 'acompanhamento' ? acompanhamentoEmDuasPilhas(lista, largura, espaco(3)) : null;
    // Texto B (14/12): alvenaria pela altura medida (`ColunasMedidas`): a distribuição é a que deixa as duas colunas terminarem
    // mais perto, congelada por largura; só o cartão sozinho numa coluna estica (`ateABase`) e, com dois ou mais, a diferença fica
    // no fim da coluna (15/12). O 1º bloco abre a pilha da esquerda (Frequência no topo, 11/12) e a Avaliação física, a da direita. Mudar de coluna
    // não remonta o cartão (posição absoluta, a ordem do DOM é a da lista).
    if (pilhas) {
      return <>{seletor}<ColunasMedidas key={`${aba}:${a.id}`} colunas={() => 2} vao={espaco(3)} congelar assentar ateABase idDasPecas={`ficha-${aba}`}
        pecas={[
          ...pilhas.map((b, i) => ({ chave: b, coluna: i === 0 ? 0 : b === 'avaliacaoFisica' ? 1 : undefined, conteudo: (esticar: boolean) => bloco(b, a, undefined, esticar) })),
          // Adesão da dieta (18/12): peça própria no fim, para não mudar a ordem nem o equilíbrio dos cartões que já estavam.
          ...(aba === 'acompanhamento' && pilhas.includes('agua') && pode('DIETA_LER')
            ? [{ chave: 'adesaoDaDieta', coluna: undefined, conteudo: (esticar: boolean) => <CartaoAdesaoDaDieta alunoId={a.id} esticar={esticar} /> }]
            : []),
        ]} /></>;
    }
    const contagens = lista.filter((b) => CONTAGENS.includes(b));
    return (
      <>
        {seletor}
        {/* Frequência e mobilidade (um cartão) e Água são o mesmo tipo de contagem: lado a lado no PC, com a mesma altura
            (a linha estica e cada cartão cresce até ela), uma embaixo da outra no celular. */}
        {contagens.length > 0 ? (
          <View style={[estilos.contagens, { alignItems: 'stretch' }]}>
            {contagens.map((b) => {
              const el = bloco(b, a);
              return el ? <View key={b} style={estilos.contagem}>{el}</View> : null;
            })}
          </View>
        ) : null}
        {contagens.includes('agua') && pode('DIETA_LER') ? <CartaoAdesaoDaDieta alunoId={a.id} esticar={false} /> : null}
        {lista.filter((b) => !CONTAGENS.includes(b)).map((b) => <Fragment key={b}>{bloco(b, a)}</Fragment>)}
      </>
    );
  };

  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <RolagemPorAba aba={aba} paraUmaSecao={!!secao} />
      {/* zIndex 1: o balão do ⓘ do cabeçalho passa por cima dos cartões, que vêm depois (cada `View` da web é um contexto de empilhamento). */}
      <View onLayout={aoMedir} style={{ zIndex: 1 }}>
      <CabecalhoDaFicha aluno={aluno ?? null} aoVoltar={voltar} aoAbrirMenu={temMenu ? () => setMenu(true) : undefined}
        aoMarcarCompromisso={aluno?.ativo && !aluno.anonimizado && pode('AGENDA_ALTERAR') ? () => setMarcando(true) : undefined}
        aoCriarTarefa={ehDesktop() && !suporte && aluno && !aluno.anonimizado ? () => setCriandoTarefa(true) : undefined}
        aoAbrirPlanos={visiveis.includes('planos') ? () => setAba('planos') : undefined}
        setas={percurso ? (comTexto) => <SetasDeAluno percurso={percurso} comTexto={comTexto} guardar={confirmar} aoIr={irParaOAluno} /> : undefined}
        foto={aluno ? (
          <FotoDePerfilEditavel alunoId={aluno.id} alunoNome={aluno.nome} anonimizado={aluno.anonimizado} aoAnonimizado={recarregar}
            folhaAberta={folhaDaFoto} aoMudarFolha={setFolhaDaFoto} />
        ) : undefined}
        abas={aluno ? <Abas abas={ABAS_DA_FICHA.filter((a) => visiveis.includes(a.valor))} ativa={aba} aoMudar={setAba} ativacao="manual"
          aoApontar={(t) => { if (t !== aba) preCarregarBlocosDaFicha(blocosDaAba(t, contexto), aluno.id, pode); }} /> : undefined} />
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar}
        acao={{ rotulo: 'Voltar à lista', aoTocar: () => router.navigate('/treinador/alunos') }} /> : null}
      {/* No formato da aba que vai abrir: um bloco por cartão dela (texto D2). */}
      {!aluno && carregando ? <Esqueleto cartoes={Math.max(1, blocosDaAba(aba, contexto).length)} /> : null}
      {aluno ? (
        <>
          {/* Só depois de medir: o aluno pode chegar antes do `onLayout` (largura 0), e a aba montaria numa coluna para
              remontar no arranjo certo (busca tudo de novo). Um quadro sem conteúdo, nunca um salto. */}
          {mediu ? conteudoDaAba(aluno) : null}
          {renovacao.painel}
          {marcando ? (
            <EditorDaAgenda visivel aoFechar={() => setMarcando(false)} inicial={{ aluno: { id: aluno.id, nome: aluno.nome } }}
              aoSalvar={() => { setMarcando(false); avisar('Compromisso marcado na agenda.', 'sucesso'); }} />
          ) : null}
          {criandoTarefa ? (
            <FolhaDaTarefa inicial={{ pessoa: { tipo: 'ALUNO', id: aluno.id, nome: aluno.nome } }} aoFechar={() => setCriandoTarefa(false)}
              aoSalvar={() => { setCriandoTarefa(false); avisar('Tarefa criada.', 'sucesso', { rotulo: 'Ver tarefas', aoTocar: () => confirmar(() => router.navigate('/treinador/tarefas')) }); }} />
          ) : null}
          {liberando && partes ? (
            <FolhaLiberarAluno aluno={aluno} partes={partes} aoFechar={() => setLiberando(false)} aoMudarPastas={mudouPastas}
              // Grava no que já está na tela: buscar de novo e falhar desmontaria a folha, e o link só aparece uma vez.
              aoMudarAcesso={(conviteExpiraEm) => alunoDaApi && definir({ ...alunoDaApi, conviteExpiraEm })}
              aoGerarContrato={(cId) => { setLiberando(false); depoisDeFecharAsFolhas(() => router.setParams({ aba: 'contratos', gerarContrato: '1', contratacaoId: cId })); }}
              aoMudarFinanceiro={() => setGeracaoFinanceiro((g) => g + 1)} />
          ) : null}
          {menu ? (
            <FolhaDeAcoes titulo={aluno.nome} aoFechar={() => setMenu(false)} acoes={[
              // A mesma Folha do círculo da foto (D4): quem usa o toque também acha a troca aqui.
              podeEditar ? {
                rotulo: 'Trocar foto', Icone: Camera,
                aoTocar: () => (Platform.OS === 'web' ? setFolhaDaFoto(true) : setTimeout(() => setFolhaDaFoto(true), 350)),
              } : null,
              pode('ALUNO_ALTERAR') && !aluno.anonimizado ? {
                rotulo: aluno.ativo ? 'Inativar aluno' : 'Reativar aluno',
                detalhe: aluno.ativo ? 'Sai do app na hora; planos e registros ficam guardados.' : 'Volta para a lista de ativos e pode entrar no app.',
                Icone: aluno.ativo ? UserMinus : UserCheck, perigo: aluno.ativo, aoTocar: () => setConfirmarSituacao(true),
              } : null,
            ]}>
              {/* Exportar e anonimizar têm as próprias confirmações, abertas dentro desta folha. */}
              <AcoesDePrivacidade aluno={aluno} aoAnonimizar={(a) => { setMenu(false); definir(a); }} />
            </FolhaDeAcoes>
          ) : null}
          <ConfirmarSituacao aluno={aluno} visivel={confirmarSituacao} aoFechar={() => setConfirmarSituacao(false)} aoAlterar={definir}
            aoMudarFinanceiro={() => setGeracaoFinanceiro((g) => g + 1)} />
        </>
      ) : null}
    </Tela>
  );
}

/** Contagens da aba Acompanhamento que dividem uma linha. */
const CONTAGENS: readonly BlocoDaFicha[] = ['frequencia', 'agua'];

/**
 * Inativar ou reativar (do menu ⋯ da ficha). Inativar encerra o acesso na hora; nada é apagado. Com contrato fechado vigente
 * (resumo da saída ou o 409 `CONTRATO_FECHADO_VIGENTE` da API) o "Inativar" fica desabilitado com o motivo, e o "Encerrar
 * contrato" do aviso troca o painel pela `FolhaDeEncerrar` (um diálogo por vez); ao fechar a folha o painel volta com o
 * resumo de novo. `aoMudarFinanceiro` recarrega o cartão Plano contratado da ficha.
 */
function ConfirmarSituacao({ aluno, visivel, aoFechar, aoAlterar, aoMudarFinanceiro }: {
  aluno: AlunoDetalhe; visivel: boolean; aoFechar: () => void; aoAlterar: (a: AlunoDetalhe) => void; aoMudarFinanceiro: () => void;
}) {
  const { avisar } = useAviso();
  const avisarDoPlano = useAvisoDoPlano();
  const [mudando, setMudando] = useState(false);
  const [encerrando, setEncerrando] = useState<ContratacaoResponse | null>(null);
  // A mensagem do 409 do inativar: trava o botão quando o resumo não diz (sem `FINANCEIRO_LER` ou o resumo falhou).
  const [recusaDaApi, setRecusaDaApi] = useState<string | null>(null);
  const inativando = visivel && aluno.ativo;
  const resumo = useResumoDoInativar(aluno.id, inativando && !encerrando);
  const trava = inativando ? travaDoInativar(resumo.dados, recusaDaApi) : null;
  const fechar = () => { setRecusaDaApi(null); aoFechar(); };
  const mudarSituacao = () => {
    setMudando(true);
    alterarSituacaoAluno(aluno.id, !aluno.ativo).then(
      (a) => {
        setMudando(false);
        fechar();
        aoAlterar(a);
        // Inativar cancela as cobranças a vencer: o cartão Plano contratado busca de novo.
        if (!a.ativo) aoMudarFinanceiro();
        avisar(a.ativo ? 'Aluno reativado.' : 'Aluno inativado. O acesso ao app foi encerrado.', 'sucesso');
      },
      (e: unknown) => {
        setMudando(false);
        // Contrato fechado vigente: o painel fica aberto, com o aviso no lugar das linhas e o botão travado.
        if (codigoApi(e) === CODIGO_CONTRATO_FECHADO_VIGENTE) {
          setRecusaDaApi(textoDoErro(e));
          resumo.recarregar();
          return;
        }
        fechar();
        if (!avisarDoPlano(e)) avisar(textoDoErro(e), 'perigo');
      },
    );
  };
  return (
    <>
      <PainelConfirmacao
        visivel={visivel && !encerrando}
        titulo={aluno.ativo ? `Inativar ${aluno.nome}?` : `Reativar ${aluno.nome}?`}
        mensagem={
          aluno.ativo
            ? 'O aluno sai do app na hora e não entra mais. Planos e registros ficam guardados; dá para reativar depois.'
            : 'O aluno volta para a lista de ativos e pode entrar no app de novo.'
        }
        rotuloConfirmar={aluno.ativo ? 'Inativar' : 'Reativar'}
        perigo={aluno.ativo}
        carregando={mudando}
        desabilitado={!!trava}
        motivo={trava?.motivo}
        aoConfirmar={mudarSituacao}
        // Esconder o painel para abrir a folha não é cancelar: o painel volta quando a folha fecha.
        aoCancelar={() => { if (!encerrando) fechar(); }}>
        {inativando ? <AvisoDoInativar alunoId={aluno.id} resumo={resumo} trava={trava} aoEncerrar={setEncerrando} /> : null}
      </PainelConfirmacao>
      {encerrando ? (
        <FolhaDeEncerrar contratacao={encerrando}
          aoFechar={() => { setEncerrando(null); setRecusaDaApi(null); }}
          aoMudar={() => { resumo.recarregar(); aoMudarFinanceiro(); }} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // No PC as contagens alinham pelo topo (cada uma com a própria altura, sem esticar o vazio); no celular, uma sequência.
  contagens: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3), alignItems: 'flex-start' },
  contagem: { flexGrow: 1, flexShrink: 1, flexBasis: 420, minWidth: 0 },
  // O período à esquerda e o relatório à direita; no celular, um embaixo do outro.
  topoDaEvolucao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1.5) },
  // Sem o teto, as opções não quebram linha no celular e saem da tela.
  periodo: { flexShrink: 1, maxWidth: '100%' },
  blocoDoProgresso: { gap: espaco(3) },
  esticar: { flexGrow: 1 },
});

/**
 * Cada aba volta onde estava (texto D, 15/12): ao trocar, guarda a rolagem da que sai e leva a que entra à posição dela (a
 * que nunca foi aberta fica como está). Fica dentro da `Tela`, onde a rolagem existe; não desenha nada. `paraUmaSecao` (o
 * `?secao=` do "Abrir acesso ao app" e das trocas): quem abriu a aba rola até o bloco, e voltar à posição guardada
 * desfaria essa rolagem.
 */
function RolagemPorAba({ aba, paraUmaSecao }: { aba: AbaDaFicha; paraUmaSecao: boolean }) {
  const { posicao, rolarPara } = useRolagem();
  const posicoes = useRef(new Map<AbaDaFicha, number>());
  const anterior = useRef(aba);
  // Antes de pintar: a rolagem guardada ainda é a da aba que saiu (o evento de rolagem da troca vem depois).
  useLayoutEffect(() => {
    if (anterior.current === aba) return;
    posicoes.current.set(anterior.current, posicao());
    anterior.current = aba;
    if (paraUmaSecao) return;
    const y = posicoes.current.get(aba);
    // Aba ainda não aberta: a rolagem fica como era antes do D (quem a abriu pode estar levando a um bloco, como o "Abrir
    // acesso ao app" do Resumo; voltar ao topo aqui brigaria com ele).
    if (y === undefined) return;
    // A aba nova ainda assenta as colunas depois do primeiro desenho (a altura cresce): tenta de novo até chegar à posição,
    // por no máximo 1 s, e para assim que chega (depois disso a rolagem é de quem usa).
    let tentativas = 0;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const tentar = () => {
      rolarPara(y);
      tentativas += 1;
      if (Math.abs(posicao() - y) > 2 && tentativas < 20) relogio = setTimeout(tentar, 50);
    };
    const quadro = requestAnimationFrame(tentar);
    const soltar = () => { cancelAnimationFrame(quadro); clearTimeout(relogio); };
    // Ao primeiro toque, clique, roda ou tecla a rolagem passa a ser da pessoa: insistir desfazia o "rolar até o aviso de erro".
    const gestos = Platform.OS === 'web' ? (['pointerdown', 'wheel', 'keydown'] as const) : [];
    gestos.forEach((g) => window.addEventListener(g, soltar, true));
    return () => { soltar(); gestos.forEach((g) => window.removeEventListener(g, soltar, true)); };
  }, [aba, paraUmaSecao, posicao, rolarPara]);
  return null;
}

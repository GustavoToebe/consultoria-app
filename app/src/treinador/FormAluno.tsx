import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { useSessao } from '../sessao/SessaoProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { CircleAlert, CircleCheck, Settings } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import type { AlunoDetalhe, AlunoRequest, MetaDoPeso, TagDeAluno } from '../api/tipos';
import { responsaveisEquipe } from '../api/rotas';
import {
  CAMPOS_DO_ENDERECO, CPF_EM_USO, ENDERECO_VAZIO, MENSAGEM_CPF_EM_USO, enderecoParaEnvio, enderecoParaForm, erroDoCpf, erroDoTelefone, errosDoEndereco,
  mascaraCpf, mascaraTelefone, nascimentoParaEnvio, SECOES_DO_ALUNO,
} from '../dominio/cadastroDoAluno';
import { dataDaTela, dataParaTela, mascaraDeNumero, numeroParaTela } from '../dominio/formatos';
import { idadeEmAnos, textoDaIdade } from '../dominio/idade';
import { cicloDoAluno, periodoInicial } from '../dominio/periodo';
import { CamposDeEndereco, GRADE_A_PARTIR_DE } from '../ui/CamposDeEndereco';
import { Escolha } from '../ui/Escolha';
import { useCarregar } from '../ui/useCarregar';
import {
  erroDaRedeDigitada, redesAdicionadas, redesDoAlunoParaEnvio, REDES_SOCIAIS_DO_ALUNO, valoresDasRedesDoAluno, type RedeSocialDoAluno, type ValoresDasRedes,
} from '../dominio/redesSociais';
import { OPCOES_DE_SEXO, sexoDoCampo } from '../dominio/sexo';
import { metaEmKgParaEnvio, metaParaEnvio, opcaoDaMeta, opcoesDaMetaDoAluno, type OpcaoDaMeta } from '../dominio/metaDoPesoNaFicha';
import { idsDasTags } from '../dominio/tagsDeAluno';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../tema/tokens';
import { CampoDaProfissao } from './CampoDaProfissao';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { RodapeDeAcoes } from '../ui/LinhaDeAcoes';
import { Campo } from '../ui/Campo';
import { CampoDeTelefone } from '../ui/CampoDeTelefone';
import { CampoData } from '../ui/Campos';
import { comIcones, type ItemComIcone } from '../ui/ListaComIcones';
import { RotuloDoCampo, SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { SeletorDeQuestionario, type CargaDosQuestionarios } from './questionarios/SeletorDeQuestionario';
import { CampoDeTags } from './tags/CampoDeTags';
import { DICA_DAS_TAGS } from './tags/textosDasTags';
import { MensagemErro } from '../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../ui/erros';
import { RedesSociais } from '../ui/RedesSociais';
import { Texto } from '../ui/Texto';
import { useAvisoDoPlano } from '../ui/useAvisoDoPlano';
import { useGuardaDeSaida } from '../ui/GuardaDeSaida';

/** O que tem rota própria e não vai no corpo do aluno: só o que mudou em relação ao aluno aberto. */
export interface MudancasDoAcompanhamento { questionarioId?: string | null; tags?: TagDeAluno[] }

/** Os dados do aluno foram gravados e o questionário ou as tags não: a `message` diz o quê, e o formulário continua por salvar. */
export class ErroDepoisDosDados extends Error {}

interface Props {
  inicial?: AlunoDetalhe;
  rotuloSalvar: string;
  aoSalvar: (dados: AlunoRequest, mudancas: MudancasDoAcompanhamento) => Promise<void>;
  aoCancelar?: () => void;
  /** Ciclo padrão da consultoria: aparece na ajuda do campo ("Padrão: 30 dias."), para o vazio não parecer "sem prazo". */
  diasPadrao?: number | null;
  /** Meta do peso padrão da consultoria: a opção diz qual é ("Padrão da consultoria (Reduzir)"). */
  metaPadrao?: MetaDoPeso | null;
  /** Na ficha, as opções do questionário de atualização; sem elas (Novo aluno, ou sem acesso) o campo não aparece. */
  questionarios?: CargaDosQuestionarios;
  /** Na ficha, o campo Tags. */
  comTags?: boolean;
  /** Nível dos títulos das seções: 2 no Novo aluno (logo abaixo do h1), 3 na ficha (abaixo de "Dados do aluno"). */
  nivel?: 2 | 3;
  /**
   * As proporções das duas colunas, as da leitura (`colunasDoFormulario`): lado a lado, sem quebrar. Sem elas (Novo aluno, faixa
   * compacta), as colunas dividem a largura e descem quando não cabem.
   */
  colunas?: readonly [number, number];
  /** Os quatro cartões lado a lado (3440, `formularioEmLinha`). A árvore é a mesma: trocar de arranjo não remonta nenhum campo. */
  emLinha?: boolean;
  /**
   * Cabeçalho da tela com o mesmo botão de salvar do rodapé (Novo aluno, 21/12): o estado do envio continua aqui, um dono só.
   */
  topo?: (salvar: ReactNode) => ReactNode;
}

/** Objetivo, observações e CPF são dados sensíveis (LGPD): o mesmo selo no título do cartão e no rótulo do CPF. */
const SENSIVEL = { texto: 'Dado sensível', dica: 'Só membros com permissão de dados sensíveis veem.' };
/** No ⓘ da data: ela nunca chega aos colegas (`ColegaDaComunidade`), só decide como o perfil começa (`RegrasDoPerfil`). */
const AJUDA_DO_NASCIMENTO = 'Menor de 18 anos, ou sem data, começa com o perfil reservado na comunidade.';
const TEXTOS_DA_META = ['Verde: o peso vai na direção da meta.', 'Vermelho: vai na direção contrária.', 'O padrão fica em Configurações › Padrões do acompanhamento.'] as const;
const AJUDA_DA_META_EM_KG = 'O aluno vê no cartão Peso quanto falta para a meta.';
const TONS_DA_META = ['sucesso', 'perigo', 'neutro'] as const;
const ITENS_DA_META: ItemComIcone[] = comIcones(TEXTOS_DA_META, [CircleCheck, CircleAlert, Settings]).map((item, i) => ({ ...item, tom: TONS_DA_META[i] }));
/** As tags sem ordem: tirar uma e pôr de volta não muda nada. */
const chaveDasTags = (tags: readonly TagDeAluno[]) => idsDasTags(tags).sort().join();
/** Atalhos do campo de dias. */
const ATALHOS_DE_DIAS = [7, 15, 30].map((n) => ({ valor: n, rotulo: String(n) }));
/** A partir desta largura (do cartão) a Identificação tem duas colunas. */
const LARGURA_DA_GRADE_DUPLA = 480;

/** O cartão próprio das redes do aluno (26/11), logo abaixo do Contato, aqui e na leitura (`DadosDoAluno`). */
export const TITULO_DAS_REDES = 'Redes sociais';

/** Texto do campo em número de 1 a 365; vazio ou inválido = null. */
function diasDoCampo(texto: string): number | null {
  const n = Number(texto.trim());
  return Number.isInteger(n) && n >= 1 && n <= 365 ? n : null;
}

/**
 * Dados do aluno nas quatro seções da ficha (`SECOES_DO_ALUNO`, a mesma ordem da leitura): Identificação (nome,
 * nascimento, CPF, sexo, profissão), Contato e endereço, Configuração do acompanhamento (responsável, questionário e tags na ficha, dias) e
 * Objetivo e observações (objetivo, meta, observações). O cartão "Redes sociais" vai embaixo das duas colunas, na largura toda, com
 * todas as redes à mostra (21/12). O Salvar do fim vale para tudo o que está aqui, tags e questionário inclusive. CPF, endereço e a seção 4 inteira só com permissão de alterar
 * dado sensível; seção sem campo não aparece. O e-mail é opcional (o aluno escolhe o dele ao aceitar o convite).
 * Objetivo, observações, CPF e endereço são dado sensível: ficam só no banco, nunca em log.
 */
export function FormAluno({ inicial, rotuloSalvar, aoSalvar, aoCancelar, diasPadrao = null, metaPadrao, questionarios, comTags, nivel = 2, colunas, emLinha = false, topo }: Props) {
  const hoje = useHojeEmBrasilia();
  const {pode,usuario}=useSessao();
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  // Na edição, vazio continua vazio: salvar sem mexer não grava quem está editando. No aluno novo, começa com quem cadastra.
  const [responsavelId,setResponsavelId]=useState(inicial ? (inicial.responsavelId ?? '') : (usuario?.id ?? ''));
  const {dados:responsaveis,erro:erroResponsaveis,recarregar}=useCarregar('responsaveis-form',()=>responsaveisEquipe());
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [sexo, setSexo] = useState(inicial?.sexo ?? '');
  const [profissao, setProfissao] = useState(inicial?.profissao ?? '');
  const [nascimento, setNascimento] = useState(dataParaTela(inicial?.dataNascimento ?? null));
  // A idade ao lado da data, no "hoje" de Brasília: só exibição, da data que está no campo (completa e válida).
  const idade = idadeEmAnos(dataDaTela(nascimento) ?? null, hoje);
  const [larguraDaIdentificacao, setLarguraDaIdentificacao] = useState(0);
  const [larguraDoAcompanhamento, setLarguraDoAcompanhamento] = useState(0);
  const duasNoAcompanhamento = larguraDoAcompanhamento >= LARGURA_DA_GRADE_DUPLA;
  const celulaDoAcompanhamento = duasNoAcompanhamento ? estilos.celulaDaGrade : estilos.pilhaDoCampo;
  const duasNaIdentificacao = larguraDaIdentificacao >= LARGURA_DA_GRADE_DUPLA;
  const [email, setEmail] = useState(inicial?.email ?? '');
  const [telefone, setTelefone] = useState(inicial?.telefone ?? '');
  // `?campo=telefone` ("cadastrar telefone" do cartão Acesso ao app, 11/12): foco no telefone, aberto agora ou já aberto; sai do endereço.
  const { campo } = useLocalSearchParams<{ campo?: string }>();
  const refTelefone = useRef<TextInput>(null);
  useEffect(() => {
    if (campo !== 'telefone' || !refTelefone.current) return;
    refTelefone.current.focus();
    router.setParams({ campo: undefined });
  }, [campo]);
  // As seis redes (26/11): só as que têm valor abrem adicionadas (Instagram e TikTok com o `@`); as iniciais ficam como abriram,
  // para o envio mandar só o que mudou.
  const [redes, setRedes] = useState<ValoresDasRedes<RedeSocialDoAluno>>(() => valoresDasRedesDoAluno(inicial ?? {}));
  const [redesIniciais] = useState(redes);
  const [objetivo, setObjetivo] = useState(inicial?.objetivo ?? '');
  const [cpf, setCpf] = useState(inicial?.cpf ?? '');
  const [endereco, setEndereco] = useState(() => (inicial ? enderecoParaForm(inicial.endereco) : ENDERECO_VAZIO));
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? '');
  const [meta, setMeta] = useState<OpcaoDaMeta>(opcaoDaMeta(inicial?.metaDoPeso));
  const [metaKg, setMetaKg] = useState(inicial?.metaDoPesoKg == null ? '' : numeroParaTela(inicial.metaDoPesoKg));
  const [dias, setDias] = useState(inicial?.diasAtualizacao ? String(inicial.diasAtualizacao) : '');
  const [questionarioId, setQuestionarioId] = useState(inicial?.questionarioId ?? null);
  const [tags, setTags] = useState<TagDeAluno[]>(inicial?.tags ?? []);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const avisarDoPlano = useAvisoDoPlano();
  const campos = errosPorCampo(erro);
  const diasInvalidos = dias.trim() !== '' && diasDoCampo(dias) === null;
  // O fim de um plano que começasse hoje, com hoje contando como dia 1 (só exibição); sem ciclo, ''.
  const fimDoPlano = diasInvalidos ? '' : periodoInicial(hoje, cicloDoAluno(diasDoCampo(dias), diasPadrao)).fim.slice(0, 5);
  // Sem acesso, o telefone fica no cadastro e passa ao usuário quando o aluno entrar; CPF e endereço seguem a permissão de dados sensíveis.
  const comTelefone = !inicial?.anonimizado;
  const comSensivel = pode('ALUNO_SENSIVEL_ALTERAR');
  // Só com a leitura também: sem ela a meta lida não vem e o campo abriria em "Padrão" por engano.
  const comMeta = comSensivel && pode('ALUNO_SENSIVEL_LER');
  const erroTelefone = comTelefone ? erroDoTelefone(telefone) : undefined;
  // O erro local vence o da API (422 `ALUNO_INVALIDO` no campo da rede), que vale até o próximo Salvar, como nos outros campos.
  const adicionadas = comTelefone ? redesAdicionadas(redes, REDES_SOCIAIS_DO_ALUNO) : [];
  const redeComErroLocal = adicionadas.some((r) => erroDaRedeDigitada(r, redes[r] ?? ''));
  const errosRedes = Object.fromEntries(adicionadas.map((r) => [r, erroDaRedeDigitada(r, redes[r] ?? '') ?? campos[r]]));
  const erroCpf = comSensivel ? erroDoCpf(cpf) : undefined;
  const errosEndereco = comSensivel ? errosDoEndereco(endereco) : {};
  const nascimentoEnvio = nascimentoParaEnvio(nascimento, !!inicial?.dataNascimento);
  // O campo de data já avisa a data impossível ou fora da faixa; a incompleta é avisada aqui, para o botão não travar sem motivo à vista.
  const nascimentoIncompleto = nascimento.trim().length > 0 && nascimento.trim().length < 10;
  const dadosInvalidos = !!erroTelefone || redeComErroLocal || !!erroCpf || Object.keys(errosEndereco).length > 0 || nascimentoEnvio === undefined;
  const cpfEmUso = codigoApi(erro) === CPF_EM_USO ? MENSAGEM_CPF_EM_USO : undefined;
  // Web: o erro do campo empurra o rodapé e o aviso ao lado do Salvar saía da janela; traz o rodapé à vista (só o que faltar).
  const refBarra = useRef<View>(null);
  useEffect(() => {
    if (erro && !cpfEmUso && Platform.OS === 'web') (refBarra.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [erro, cpfEmUso]);
  // C7: qualquer campo diferente do que abriu deixa a saída guardada ("Sair sem salvar?"). O retrato é o da primeira
  // renderização. Quem salva e sai usa `useSairSemPerguntar`.
  // As redes pelo valor de cada uma (rede vazia = sem rede): remover e adicionar de novo, ou adicionar sem escrever, não muda nada.
  const retrato = JSON.stringify([nome, sexo, profissao, nascimento, email, telefone, REDES_SOCIAIS_DO_ALUNO.map((r) => (redes[r] ?? '').trim()), objetivo, cpf, endereco, observacoes, meta, metaKg, dias, responsavelId, questionarioId, chaveDasTags(tags)]);
  const [retratoInicial] = useState(retrato);
  // Gravou só uma parte: ainda há o que salvar, mesmo com os campos de volta ao que abriram.
  const mudou = retrato !== retratoInicial || erro instanceof ErroDepoisDosDados;
  useGuardaDeSaida(mudou);

  const salvar = () => {
    if (!nome.trim() || diasInvalidos || dadosInvalidos) {
      setErro(null);
      return;
    }
    setSalvando(true);
    setErro(null);
    aoSalvar({
      nome: nome.trim(),
      email: email.trim() || null,
      ...(comTelefone ? { telefone: telefone.trim() ? mascaraTelefone(telefone) : '' } : {}),
      // Só o que mudou (ausente não mexe; removida ou em branco apaga); no cadastro novo, só o preenchido.
      ...(comTelefone ? redesDoAlunoParaEnvio(redes, redesIniciais, !!inicial) : {}),
      ...(comSensivel ? {
        objetivo: objetivo.trim() || null, observacoes: observacoes.trim() || null,
        cpf: cpf.trim() ? mascaraCpf(cpf) : null, endereco: enderecoParaEnvio(endereco),
      } : {}),
      // Na edição vai sempre o escolhido ("Padrão" = PADRAO_DA_CONSULTORIA); no cadastro novo, "Padrão" não vai (nasce nulo).
      ...(comMeta && (inicial || meta !== 'PADRAO') ? { metaDoPeso: metaParaEnvio(meta) } : {}),
      ...(comMeta && (inicial || metaKg) ? { metaDoPesoKg: metaEmKgParaEnvio(metaKg) } : {}),
      versao: inicial?.versao ?? null,
      sexo: sexoDoCampo(sexo),
      // Só se mudou (ausente não mexe, em branco apaga).
      ...(profissao !== (inicial?.profissao ?? '') ? { profissao } : {}),
      dataNascimento: nascimentoEnvio ?? null,
      diasAtualizacao: diasDoCampo(dias),
      responsavelId:responsavelId||null,
    }, {
      ...(questionarioId !== (inicial?.questionarioId ?? null) ? { questionarioId } : {}),
      ...(chaveDasTags(tags) !== chaveDasTags(inicial?.tags ?? []) ? { tags } : {}),
    }).then(
      () => setSalvando(false),
      (e: unknown) => {
        setSalvando(false);
        // Limite do plano: o aviso explica (com "Ver assinatura e faturas") e o formulário fica como está, sem erro de campo.
        if (!avisarDoPlano(e)) setErro(e);
      },
    );
  };

  const motivo = !nome.trim() ? 'Informe o nome do aluno.' : diasInvalidos ? 'Os dias de atualização vão de 1 a 365.' : dadosInvalidos ? 'Corrija os campos marcados.' : 'Nenhuma alteração para salvar.';
  // Duas colunas (1 e 2 à esquerda, 3 e 4 à direita) que descem uma embaixo da outra quando não cabem, pelo `flexWrap`, ou
  // nas medidas da leitura (`colunas`): a ordem de leitura e de foco é 1, 2, 3, 4 em qualquer largura, e mudar a janela
  // não remonta nenhum campo (só o estilo muda).
  // Em linha (3440): cada "coluna" vira uma metade com os seus dois cartões lado a lado.
  const coluna = (i: 0 | 1) => (emLinha ? estilos.metadeEmLinha : colunas ? [estilos.colunaMedida, { flex: colunas[i] }] : estilos.coluna);
  const cartao = emLinha ? estilos.cartaoNaLinha : undefined;
  // Em linha, os cartões lado a lado também acabam em alturas diferentes (15/12, 4.10).
  const livresNaLinha = (emLinha ? { dataSet: { colunasLivres: 'sim' } } : {}) as object;
  const botaoSalvar = (
    <Botao rotulo={rotuloSalvar} aoTocar={salvar} carregando={salvando} desabilitado={!nome.trim() || diasInvalidos || dadosInvalidos || !mudou} motivo={motivo} />
  );
  const formulario = (
    <View style={estilos.form}>
      {/* `colunasLivres` (15/12, 4.10): cada cartão na altura do conteúdo; a diferença entre as colunas fica no fim da mais curta. */}
      <View testID="colunas-do-formulario" style={colunas ? estilos.colunasMedidas : estilos.colunas}
        {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        <View style={coluna(0)} {...livresNaLinha}>
          <Cartao titulo={SECOES_DO_ALUNO.identificacao} nivel={nivel} style={cartao}>
            {/* Nome; Data de nascimento · CPF; Sexo; Profissão. Uma coluna no estreito. */}
            <View style={estilos.grade} onLayout={(e) => setLarguraDaIdentificacao(e.nativeEvent.layout.width)}>
              <Campo rotulo="Nome" valor={nome} aoMudar={setNome} erro={campos.nome} autoComplete="off" maxLength={120} />
              <View style={duasNaIdentificacao ? estilos.linhaDaGrade : estilos.pilhaDaGrade}>
                <View style={duasNaIdentificacao ? estilos.celulaDaGrade : estilos.pilhaDoCampo}>
                  <RotuloDoCampo rotulo="Data de nascimento (opcional)" dica={AJUDA_DO_NASCIMENTO} />
                  <CampoData rotulo="Data de nascimento (opcional)" rotuloOculto nome="Data de nascimento" regra="REGISTRO" valor={nascimento} aoMudar={setNascimento}
                    erro={campos.dataNascimento ?? (nascimentoIncompleto ? 'Complete a data: DD/MM/AAAA.' : null)}
                    acaoExtra={idade === null ? undefined : <Texto variante="suave" testID="idade-do-aluno">{textoDaIdade(idade)}</Texto>} />
                  <Texto variante="pequeno">Não aparece para outros alunos.</Texto>
                </View>
                {comSensivel ? (
                  <View style={duasNaIdentificacao ? estilos.celulaDaGrade : estilos.pilhaDoCampo}>
                    <RotuloDoCampo rotulo="CPF (opcional)" selo={SENSIVEL} />
                    <Campo rotulo="CPF (opcional)" rotuloOculto valor={cpf} aoMudar={(t) => setCpf(mascaraCpf(t))} erro={erroCpf ?? cpfEmUso ?? campos.cpf} keyboardType="number-pad"
                      inputMode="numeric" maxLength={14} />
                  </View>
                ) : null}
              </View>
              <Escolha rotulo="Sexo" segmentosIguais valor={sexo} aoMudar={setSexo} opcoes={[{ valor: '', rotulo: 'Não informado' }, ...OPCOES_DE_SEXO]} />
              <CampoDaProfissao valor={profissao} aoMudar={setProfissao} erro={campos.profissao} />
            </View>
          </Cartao>
          <Cartao titulo={SECOES_DO_ALUNO.contato} nivel={nivel} style={cartao}>
            {/* E-mail e Telefone dividem a largura do cartão (as duas metades da grade de 4 colunas do endereço, 14/12): o
                Telefone vai até a borda direita; sem espaço para os dois, um por linha. */}
            <View style={estilos.linhaDoContato}>
              <View style={estilos.metade}>
                <Campo rotulo="E-mail (opcional)" valor={email} aoMudar={setEmail} erro={campos.email} keyboardType="email-address" autoCapitalize="none"
                  autoComplete="off" maxLength={254} />
              </View>
              {comTelefone ? (
                <View style={estilos.metade}>
                  {/* `off` como o Nome e o E-mail: é o dado do aluno, não o de quem digita. */}
                  <CampoDeTelefone ref={refTelefone} rotulo="Telefone (opcional)" valor={telefone} aoMudar={setTelefone}
                    erro={erroTelefone ?? campos.telefone} autoComplete="off" />
                </View>
              ) : null}
            </View>
            {comSensivel ? (
              <CamposDeEndereco gradeMedia valor={endereco} aoMudar={setEndereco}
                erros={Object.fromEntries(CAMPOS_DO_ENDERECO.map((c) => [c, errosEndereco[c] ?? campos[`endereco.${c}`]]))} />
            ) : null}
          </Cartao>
        </View>
        <View style={coluna(1)} {...livresNaLinha}>
          <Cartao titulo={SECOES_DO_ALUNO.acompanhamento} nivel={nivel} style={cartao}>
            {/* Responsável · Questionário; Dias, atalhos e a data; Tags (22/12). Rótulos todos em cima, na mesma altura. */}
            <View testID="grade-do-acompanhamento" style={estilos.grade} onLayout={(e) => setLarguraDoAcompanhamento(e.nativeEvent.layout.width)}>
              {responsaveis || erroResponsaveis || questionarios ? (
                <View style={duasNoAcompanhamento ? estilos.linhaDaGrade : estilos.pilhaDaGrade}>
                  {responsaveis || erroResponsaveis ? (
                    <View style={celulaDoAcompanhamento}>
                      <RotuloDoCampo rotulo="Treinador responsável" />
                      {responsaveis ? (
                        <EscolhaEmFolha rotulo="Treinador responsável" rotuloFora valor={responsavelId} aoMudar={setResponsavelId} rotuloDoValor="Membro inativo"
                          opcoes={[{ valor: '', rotulo: 'Sem responsável' }, ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))]} />
                      ) : null}
                      {erroResponsaveis ? <MensagemErro texto={textoDoErro(erroResponsaveis)} tentarDeNovo={recarregar} /> : null}
                    </View>
                  ) : null}
                  {questionarios ? (
                    <View style={celulaDoAcompanhamento}>
                      <RotuloDoCampo rotulo="Questionário de atualização" />
                      <SeletorDeQuestionario opcoes={questionarios} valor={questionarioId} aoMudar={setQuestionarioId} />
                    </View>
                  ) : null}
                </View>
              ) : null}
              <View style={estilos.pilhaDoCampo}>
                <RotuloDoCampo rotulo="Atualização a cada"
                  dica={`Vazio usa o padrão da consultoria${diasPadrao ? ` (${diasPadrao} dias)` : ''}. Sugere o fim da próxima pasta de plano.`} />
                {/* Numa linha só; sem espaço, a data desce inteira. */}
                <View style={estilos.linhaDosDias}>
                  <View style={estilos.dias}>
                    <View style={estilos.campoDeDias}>
                      <Campo
                        numerico
                        rotulo="Atualização a cada"
                        rotuloOculto
                        rotuloAcessivel="Atualização a cada, em dias"
                        sufixo="dias"
                        valor={dias}
                        aoMudar={(t) => setDias(t.replace(/\D/g, '').slice(0, 3))}
                        erro={diasInvalidos ? 'Use de 1 a 365 dias.' : campos.diasAtualizacao}
                        placeholder={diasPadrao ? `Padrão: ${diasPadrao}` : undefined}
                        keyboardType="number-pad"
                        inputMode="numeric"
                        maxLength={3}
                      />
                    </View>
                    <View style={estilos.atalhos}><Escolha descricao="Atalhos de dias" valor={diasDoCampo(dias)} aoMudar={(n) => setDias(String(n))} opcoes={ATALHOS_DE_DIAS} /></View>
                  </View>
                  {fimDoPlano ? (
                    <View style={estilos.naAlturaDoCampo}>
                      <Texto variante="suave" testID="proxima-atualizacao">Plano começando hoje vai até{'\u00A0'}{fimDoPlano}</Texto>
                    </View>
                  ) : null}
                </View>
              </View>
              {comTags ? (
                <View style={estilos.pilhaDoCampo}>
                  <RotuloDoCampo rotulo="Tags" selo={{ texto: 'Só a equipe vê', dica: DICA_DAS_TAGS }} />
                  <CampoDeTags valor={tags} aoMudar={setTags} />
                </View>
              ) : null}
            </View>
          </Cartao>
          {comSensivel ? (
            <Cartao titulo={SECOES_DO_ALUNO.objetivo} nivel={nivel} style={cartao} aoLadoDoTitulo={<View style={estilos.seloNoTitulo}><SeloDePrivacidade {...SENSIVEL} /></View>}>
              <Campo rotulo="Objetivo (opcional)" valor={objetivo} aoMudar={setObjetivo} erro={campos.objetivo} maxLength={200} />
              {comMeta ? (
                <View style={estilos.pilhaDoCampo}>
                  <RotuloDoCampo rotulo="Meta do peso" dica={TEXTOS_DA_META.join(' ')} itensDaDica={ITENS_DA_META} />
                  <Escolha descricao="Meta do peso" distribuida="larguraToda" valor={meta} aoMudar={setMeta} opcoes={opcoesDaMetaDoAluno(metaPadrao)} />
                </View>
              ) : null}
              {comMeta ? (
                <View style={estilos.pilhaDoCampo}>
                  <View style={estilos.campoDaMetaEmKg}>
                    <Campo numerico rotulo="Meta em kg (opcional)" sufixo="kg" valor={metaKg} aoMudar={(t) => setMetaKg(mascaraDeNumero(t, 2))} erro={campos.metaDoPesoKg}
                      ajudaForaDoCampo={{ id: 'ajuda-da-meta-em-kg', texto: AJUDA_DA_META_EM_KG }} keyboardType="decimal-pad" inputMode="decimal" maxLength={6} />
                  </View>
                  <Texto variante="pequeno" nativeID="ajuda-da-meta-em-kg">{AJUDA_DA_META_EM_KG}</Texto>
                </View>
              ) : null}
              <Campo rotulo="Observações (opcional)" valor={observacoes} aoMudar={setObservacoes} erro={campos.observacoes} linhas={4} maxLength={4000} />
            </Cartao>
          ) : null}
        </View>
      </View>
      {comTelefone ? (
        <Cartao titulo={TITULO_DAS_REDES} nivel={nivel} descricao={inicial ? 'Todas opcionais. Apagar o texto remove a rede.' : 'Todas opcionais.'}>
          <RedesSociais modo="campos" redesPermitidas={REDES_SOCIAIS_DO_ALUNO} valores={redes} aoMudar={setRedes} erros={errosRedes} />
        </Cartao>
      ) : null}
      {/* Barra no fim do formulário, no fluxo (não fixa): nunca cobre o último campo e não disputa o canto com o
          "Voltar ao início" da rolagem. Erro geral à esquerda; no celular em cima, com os botões em coluna. */}
      <View ref={refBarra} style={[estilos.barra, { borderTopColor: cores.divisor }]}>
        <RodapeDeAcoes empilhar={width < LARGURA_MENU_LATERAL}
          status={erro && !cpfEmUso ? <MensagemErro texto={inicial && Object.keys(campos).length > 0 ? 'Corrija os campos marcados.' : erro instanceof ErroDepoisDosDados ? erro.message : textoDoErro(erro)} /> : null}>
          {aoCancelar ? <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} /> : null}
          {botaoSalvar}
        </RodapeDeAcoes>
      </View>
    </View>
  );
  return topo ? <>{topo(botaoSalvar)}{formulario}</> : formulario;
}

const estilos = StyleSheet.create({
  grade: { gap: espaco(2) },
  linhaDaGrade: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  pilhaDaGrade: { gap: espaco(2) },
  celulaDaGrade: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  pilhaDoCampo: { gap: espaco(0.5) },
  linhaDosDias: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: espaco(2) },
  // O campo e os atalhos sempre juntos: no estreito é o campo que cede.
  dias: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), maxWidth: '100%' },
  campoDeDias: { width: 160, flexShrink: 1, minWidth: 0 },
  campoDaMetaEmKg: { width: 200, maxWidth: '100%' },
  // A trilha tem 3 px em volta dos botões de 44: sem eles, os números ficam no centro do campo.
  atalhos: { marginVertical: -3, flexShrink: 0 },
  naAlturaDoCampo: { minHeight: ALVO_TOQUE, justifyContent: 'center', maxWidth: '100%' },
  // O alvo de 44 do selo passa da linha do título sem engordar o cabeçalho do cartão.
  seloNoTitulo: { height: espaco(3), justifyContent: 'center' },
  form: { gap: espaco(3) },
  // 24 px entre as seções, como as do "Editar alimento"; 420 é o mínimo de uma coluna (cabe o endereço com número e
  // complemento lado a lado): abaixo de ~864 px úteis as colunas descem.
  colunas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 420, minWidth: 0, gap: espaco(3) },
  // Nas medidas da leitura: o mesmo vão do `ColunasDaFicha` (`espaco(3)`) e sem quebra (a direita estreita não desce).
  colunasMedidas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaMedida: { minWidth: 0, gap: espaco(3) },
  // 3440: duas metades iguais, cada uma com os seus dois cartões lado a lado, na altura do conteúdo.
  metadeEmLinha: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3), minWidth: 0 },
  cartaoNaLinha: { flex: 1, minWidth: 0 },
  // O vão da grade do endereço (`CamposDeEndereco`, 12): o meio da linha E-mail · Telefone cai no meio da grade de 4 colunas.
  linhaDoContato: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1.5) },
  // Metade da linha (E-mail · Telefone), sem teto: as duas juntas ocupam o cartão e quebram na mesma largura do endereço
  // (`GRADE_A_PARTIR_DE`): lado a lado quando ele está em grade, um por linha quando ele está empilhado.
  metade: { flexGrow: 1, flexShrink: 1, flexBasis: (GRADE_A_PARTIR_DE - espaco(1.5)) / 2, minWidth: 0 },
  barra: { borderTopWidth: 1, paddingTop: espaco(2) },
});

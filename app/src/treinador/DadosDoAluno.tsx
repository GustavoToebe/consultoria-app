import { Copy, Pencil } from 'lucide-react-native';
import { Fragment, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ErroApi } from '../api/cliente';
import { alterarAluno, definirIaNaSaude, escolherQuestionarioDoAluno, opcoesDeQuestionario, responsaveisEquipe } from '../api/rotas';
import type { AlunoDetalhe, MetaDoPeso } from '../api/tipos';
import { enderecoParaLeitura, NAO_INFORMADO, NOTA_TELEFONE_SEM_ACESSO, SECOES_DO_ALUNO } from '../dominio/cadastroDoAluno';
import { pecaQueEstica, SECOES_DOS_DADOS, type SecaoDosDados } from '../dominio/colunasDaFicha';
import { linkParaFalarComOTreinador } from '../dominio/contatoDaConsultoria';
import { dataParaTela } from '../dominio/formatos';
import { OPCOES_DA_META, textoDaMeta } from '../dominio/metaDoPesoNaFicha';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { textoDoCiclo } from '../dominio/periodo';
import { linhaDosPlanosAtivos } from '../dominio/planosAtivos';
import { textoDoQuestionarioEscolhido } from '../dominio/seletorQuestionario';
import { traduzirErroDeTag } from '../dominio/tagsDeAluno';
import { redesDaFicha } from '../dominio/redesNaFicha';
import { rotuloDoSexo } from '../dominio/sexo';
import { useSessao } from '../sessao/SessaoProvider';
import { espaco } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Interruptor } from '../ui/Campos';
import { Cartao } from '../ui/Cartao';
import { MensagemErro } from '../ui/Estados';
import { codigoApi, textoDoErro } from '../ui/erros';
import { AvisoSairSemSalvar, useSaidaGuardada } from '../ui/GuardaDeSaida';
import { IconeBotao } from '../ui/IconeBotao';
import { IconeWhatsApp } from '../ui/IconeWhatsApp';
import { LinkTexto } from '../ui/LinkTexto';
import { LinhaDeDado, ListaDeDados, SubtituloDeDados } from '../ui/ListaDeDados';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { ColunasDaFicha, type ColunaDaFicha } from './BlocosDaFicha';
import { LinhaDoCicloNaFicha } from './ciclo/CicloNaFicha';
import { LinhaDaInscricaoNaFicha } from './InscricaoNaFicha';
import { copiarTexto } from './financeiro/comum';
import { GrupoDoAlunoNaFicha } from './comunidade/GrupoDoAlunoNaFicha';
import { ErroDepoisDosDados, FormAluno, TITULO_DAS_REDES } from './FormAluno';
import { useAbrirNasMensagens } from './mensagens/abrirPeloCadastro';
import { RedesDaFicha } from './RedesDaFicha';
import type { CargaDosQuestionarios } from './questionarios/SeletorDeQuestionario';
import { RegrasDoAlunoNaFicha } from './regras/RegrasDoAlunoNaFicha';
import { ChipDeTag } from './tags/ChipDeTag';
import { gravarTags } from './tags/gravarTags';
import { nomesDasTags } from './tags/textosDasTags';
import { LinhaDosAvisosNaFicha } from './whatsapp/LinhaDosAvisosNaFicha';
import { useCarregarDaFicha } from './cacheDaFicha';
import { marcaDaPecaMovel } from './useColunasEquilibradas';

const PADRAO = 'Padrão da consultoria';

/**
 * Dados do aluno, no topo da aba Ficha do aluno: as quatro seções de `SECOES_DO_ALUNO`, iguais na consulta e na edição
 * (pedido do Gustavo de 12/11), nas colunas da aba quando cabem (o lugar de cada seção vem de `colunasDaAbaDados`: em duas,
 * 1 e 2 à esquerda, 3 e 4 à direita; em três, 1, 2 e 4 na primeira e 3 na última) e numa só no celular, na mesma ordem. Leitura numa `ListaDeDados` por cartão (24/11): rótulo à esquerda, valor e a coluna de ações à direita,
 * fio entre as linhas; dado ausente é "Não informado" e o herdado, "Padrão da consultoria".
 * CPF, endereço e a seção 4 inteira só com `ALUNO_SENSIVEL_LER`: sem ela a linha ou a seção somem, sem título vazio.
 * Um único "Editar dados" abre o formulário no lugar (`FormAluno`). A edição é da ficha (`editando`): ela é um passo do
 * histórico e o `?editar=1` do lápis da lista de alunos também mora lá. No contato, copiar telefone e e-mail e abrir o
 * WhatsApp (`BotoesDeContato`), só com valor. Logo abaixo do Contato, na mesma coluna, o cartão "Redes sociais" (`RedesDaFicha`,
 * lote 01/12): uma linha por rede com o identificador visível e o "Copiar"; com alguma rede o WhatsApp entra primeiro e sai da
 * linha do telefone; sem nenhuma, "Nenhuma rede informada". Tags (`docs/planos/tags-de-aluno.md`, D10) na Configuração do acompanhamento,
 * logo depois do questionário: na leitura, os chips; na edição, o `CampoDeTags`. Tudo grava no Salvar (21/12): os dados e, depois, o
 * questionário e as tags, que têm rota própria.
 */
export function DadosDoAluno({ aluno, padrao, metaPadrao, aoAlterar, editando, aoEditar, colunas }: {
  aluno: AlunoDetalhe; padrao: number | null;
  /** A meta do peso padrão da consultoria (a mesma busca do ciclo padrão); nula sem ela: a linha diz só "Padrão da consultoria". */
  metaPadrao?: MetaDoPeso | null;
  aoAlterar: (a: AlunoDetalhe) => void; editando: boolean; aoEditar: (editando: boolean) => void;
  /** As colunas da aba: as seções de cada uma e os blocos que as seguem (Ficha › Dados em duas ou três, `BlocosDaFicha`). */
  colunas?: ColunaDaFicha[];
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  // "Cancelar" com algum campo mudado faz a pergunta padrão, "Sair sem salvar?". Sem alteração, fecha na hora.
  const { pendente } = useSaidaGuardada();
  const setEditando = aoEditar;
  const [descartar, setDescartar] = useState(false);
  const podeEditar = !aluno.anonimizado && pode('ALUNO_ALTERAR');
  // As mesmas permissões do `SeletorDeQuestionario`: sem elas (ou com 403 nas opções) a linha do questionário some.
  const podeVerQuestionario = pode('QUESTIONARIO_LER') || pode('ALUNO_ALTERAR') || pode('PASTA_ALTERAR');
  const questionarios = useCarregar(podeVerQuestionario ? 'questionarios-opcoes' : null, () => opcoesDeQuestionario());
  const comQuestionario = podeVerQuestionario && !(questionarios.erro instanceof ErroApi && questionarios.erro.status === 403);

  return (
    <View style={estilos.dados}>
      <View style={estilos.topo}>
        <Texto variante="bloco" nivel={2} style={estilos.titulo}>Dados do aluno</Texto>
        {editando || !podeEditar ? null : <Botao rotulo="Editar dados" tipo="secundario" Icone={Pencil} aoTocar={() => setEditando(true)} />}
      </View>
      {/* O formulário tem a largura da leitura: nas duas colunas, a do conteúdo (D1, 25/11; na `ultralarga` a aba já para no
          editor de campos); com a aba em três, o teto do editor de campos (4.10). As colunas dele começam nas da leitura, para o
          vão do meio não mudar de lugar ao entrar na edição (`colunasDoFormulario`, 26/11). */}
      {editando ? (
        // Com a aba em três colunas (2560 e 3440) o formulário ocupa a largura dela (08/12), em duas colunas iguais ou em linha.
        <View style={estilos.formulario}><FormAluno
          inicial={aluno}
          colunas={medidasDoFormulario(colunas)}
          emLinha={colunas?.[0]?.formularioEmLinha}
          nivel={3}
          diasPadrao={padrao}
          metaPadrao={metaPadrao}
          questionarios={comQuestionario ? questionarios : undefined}
          comTags
          rotuloSalvar="Salvar"
          aoCancelar={() => { if (pendente()) setDescartar(true); else setEditando(false); }}
          aoSalvar={async (dados, mudancas) => {
            let a = await alterarAluno(aluno.id, dados);
            aoAlterar(a);
            // Os dados já entraram: se uma das duas falhar, a edição continua aberta e o próximo Salvar manda só o que falta.
            if (mudancas.questionarioId !== undefined) {
              a = await escolherQuestionarioDoAluno(aluno.id, mudancas.questionarioId).catch((e: unknown) => {
                // Arquivado ou despublicado depois de a lista abrir: busca as opções de novo para não oferecer o mesmo erro.
                if (codigoApi(e) === 'QUESTIONARIO_INDISPONIVEL') questionarios.recarregar();
                throw new ErroDepoisDosDados(`Os dados foram salvos, mas o questionário não. ${textoDoErro(e)}`);
              });
              aoAlterar(a);
            }
            if (mudancas.tags) {
              const tags = await gravarTags(aluno.id, mudancas.tags).catch((e: unknown) => {
                throw new ErroDepoisDosDados(`Os dados foram salvos, mas as tags não. ${traduzirErroDeTag(e).mensagem}`);
              });
              aoAlterar({ ...a, tags });
            }
            setEditando(false);
            avisar('Dados salvos.', 'sucesso');
          }}
        /></View>
      ) : null}
      {!editando || colunas ? (
        <Leitura aluno={aluno} padrao={padrao} metaPadrao={metaPadrao ?? null} questionario={comQuestionario ? questionarios : null} aoAlterar={aoAlterar}
          editando={editando} colunas={colunas} aoEditar={podeEditar ? () => aoEditar(true) : undefined} />
      ) : null}
      <AvisoSairSemSalvar
        visivel={descartar}
        nome={`Dados de ${aluno.nome}`}
        aoSair={() => { setDescartar(false); setEditando(false); }}
        aoContinuar={() => setDescartar(false)}
      />
    </View>
  );
}

/** As proporções das duas colunas do formulário, das colunas da aba que as abrem; sem as duas, o formulário quebra sozinho. */
function medidasDoFormulario(colunas: ColunaDaFicha[] | undefined): readonly [number, number] | undefined {
  const [esquerda, direita] = colunas?.map((c) => c.noFormulario) ?? [];
  return esquerda && direita ? [esquerda, direita] : undefined;
}

/** A opção que a equipe marca quando o aluno pede: o servidor deixa de enviar os dados de saúde dele à IA. */
function IaNosDadosDeSaude({ aluno, aoAlterar }: { aluno: AlunoDetalhe; aoAlterar: (a: AlunoDetalhe) => void }) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [mudando, setMudando] = useState<boolean | null>(null);
  const marcada = mudando ?? aluno.semIaNaSaude ?? false;
  if (aluno.anonimizado || !pode('ALUNO_ALTERAR')) {
    return marcada ? <Texto variante="suave">A IA não usa os dados de saúde deste aluno.</Texto> : null;
  }
  const mudar = (naoUsar: boolean) => {
    if (mudando !== null) return;
    setMudando(naoUsar);
    definirIaNaSaude(aluno.id, naoUsar).then(
      (novo) => {
        aoAlterar(novo);
        setMudando(null);
        avisar(naoUsar ? 'A IA não vai mais usar os dados de saúde deste aluno.' : 'A IA voltou a poder usar os dados de saúde deste aluno.', 'sucesso');
      },
      (e: unknown) => {
        setMudando(null);
        avisar(textoDoErro(e), 'perigo');
      },
    );
  };
  return (
    <Interruptor rotulo="Não usar IA com os dados de saúde deste aluno" valor={marcada} aoMudar={mudar}
      ajuda="Marque quando o aluno pedir. Vale para o Over e para a leitura de exame. O que a equipe digita na conversa e nas preferências vai à IA como foi escrito." />
  );
}

function Leitura({ aluno, padrao, metaPadrao, questionario, aoAlterar, editando, colunas, aoEditar }: {
  aluno: AlunoDetalhe; padrao: number | null; metaPadrao: MetaDoPeso | null; questionario: CargaDosQuestionarios | null; aoAlterar: (a: AlunoDetalhe) => void;
  editando: boolean; colunas?: ColunaDaFicha[];
  /** O "Editar" do cartão Objetivo e observações: abre a mesma edição do "Editar dados" (sem a permissão, não aparece). */
  aoEditar?: () => void;
}) {
  const { pode, pagamentosHabilitados } = useSessao();
  const sensivel = pode('ALUNO_SENSIVEL_LER');
  const tags = aluno.tags ?? [];
  // Sem tags, a linha só aparece para quem pode pôr uma (com "Não informado"); quem só lê não vê linha vazia.
  const comTags = tags.length > 0 || (!aluno.anonimizado && pode('ALUNO_ALTERAR'));
  const responsaveis = useCarregarDaFicha('responsaveis-ficha', () => responsaveisEquipe());
  const responsavel = !aluno.responsavelId ? 'Sem responsável'
    : responsaveis.dados ? (responsaveis.dados.find((r) => r.id === aluno.responsavelId)?.nome ?? 'Membro inativo')
      : responsaveis.erro ? textoDoErro(responsaveis.erro) : 'Carregando…';
  const textoDoQuestionario = !questionario ? null
    : questionario.dados ? textoDoQuestionarioEscolhido(aluno.questionarioId, questionario.dados, PADRAO)
      : !aluno.questionarioId ? PADRAO : questionario.erro ? textoDoErro(questionario.erro) : 'Carregando…';
  const linhaDosPlanos = linhaDosPlanosAtivos(aluno.planosAtivos);
  // As linhas do cartão "Redes sociais" (só link https seguro; sem ALUNO_LER a API não as manda). Com alguma rede, o WhatsApp
  // do telefone vai para o cartão (26/11); sem nenhuma, o cartão diz "Nenhuma rede informada" e o WhatsApp fica no telefone.
  const redes = redesDaFicha(aluno);
  const telefone = aluno.telefone?.trim();
  const comGrupo = pode('COMUNIDADE_MODERAR');
  // A coluna de ações só existe com ação dentro (uma vazia tiraria o vão do valor).
  const comFinanceiro = pode('FINANCEIRO_LER') && pagamentosHabilitados;
  // Em colunas os cartões da aba ficam lado a lado com as seções: o mesmo nível de título, na ordem do DOM.
  const nivel = colunas ? 2 : 3;
  // Cada seção recebe o estilo de quem a põe: a última de uma coluna sem bloco cresce até a base da linha (`pecaQueEstica`, 09/12).
  type Secao = (estilo?: StyleProp<ViewStyle>) => ReactNode;
  const secoes: Record<SecaoDosDados, Secao | null> = {
    identificacao: (estilo) => (
        <Cartao titulo={SECOES_DO_ALUNO.identificacao} nivel={nivel} style={estilo}>
          <ListaDeDados>
            <Par rotulo="Nome" valor={aluno.nome} />
            <Par rotulo="Data de nascimento" valor={dataParaTela(aluno.dataNascimento ?? null)} numerico />
            <Par rotulo="Sexo" valor={aluno.sexo ? rotuloDoSexo(aluno.sexo) : null} />
            <Par rotulo="Profissão" valor={aluno.profissao} />
            {sensivel ? <Par rotulo="CPF" valor={aluno.cpf} numerico /> : null}
          </ListaDeDados>
        </Cartao>
    ),
    contato: (estilo) => (
        <Cartao titulo={SECOES_DO_ALUNO.contato} nivel={nivel} style={estilo}>
          <ListaDeDados>
            <Par rotulo="E-mail" valor={aluno.email} acoes={aluno.email?.trim() ? <BotoesDeContato tipo="email" valor={aluno.email} nome={aluno.nome} /> : undefined} />
            <Par rotulo="Telefone" valor={aluno.telefone} numerico
              nota={!aluno.temAcesso && !aluno.anonimizado ? NOTA_TELEFONE_SEM_ACESSO : undefined}
              acoes={telefone ? <BotoesDeContato tipo="telefone" valor={telefone} nome={aluno.nome} comWhatsapp={!redes.whatsappNoCartao} alunoId={aluno.id} /> : undefined} />
            {sensivel ? <Par rotulo="Endereço" valor={enderecoParaLeitura(aluno.endereco)} /> : null}
            {aluno.anonimizado ? null : <LinhaDosAvisosNaFicha alunoId={aluno.id} />}
          </ListaDeDados>
        </Cartao>
    ),
    redes: (estilo) => (
        <Cartao titulo={TITULO_DAS_REDES} nivel={nivel} style={estilo}>
          <RedesDaFicha linhas={redes.linhas} alunoId={aluno.id} />
        </Cartao>
    ),
    acompanhamento: (estilo) => (
        <Cartao titulo={SECOES_DO_ALUNO.acompanhamento} nivel={nivel} style={estilo}>
          {/* Os grupos e a ordem do pedido de 24/11; PLANO e COMUNIDADE só aparecem com a linha deles. */}
          <ListaDeDados>
            <SubtituloDeDados>Acompanhamento</SubtituloDeDados>
            <Par rotulo="Treinador responsável" valor={responsavel}
              nota={responsaveis.erro ? <MensagemErro texto={textoDoErro(responsaveis.erro)} tentarDeNovo={responsaveis.recarregar} /> : undefined} />
            {textoDoQuestionario ? <Par rotulo="Questionário de atualização" valor={textoDoQuestionario} /> : null}
            <Par rotulo="Nova atualização a cada" valor={textoDoCiclo(aluno.diasAtualizacao, padrao)} numerico />
            {comTags ? (
              <Par rotulo="Tags" valor={nomesDasTags(tags)}
                conteudo={tags.length ? <View style={estilos.tags}>{tags.map((t) => <ChipDeTag key={t.id} tag={t} />)}</View> : undefined} />
            ) : null}
            <RegrasDoAlunoNaFicha aluno={aluno} />
            {/* Por último no grupo: some sozinha (outro sexo no cadastro, módulo desligado), e o fio só fica entre linhas que existem. */}
            <LinhaDoCicloNaFicha alunoId={aluno.id} sexo={aluno.sexo} />
            {linhaDosPlanos ? <SubtituloDeDados>Plano</SubtituloDeDados> : null}
            {linhaDosPlanos ? <Par rotulo="Planos ativos" valor={linhaDosPlanos} acoes={comFinanceiro ? <VerNoFinanceiro alunoId={aluno.id} /> : undefined} /> : null}
            {comGrupo ? <SubtituloDeDados>Comunidade</SubtituloDeDados> : null}
            {comGrupo ? <GrupoDoAlunoNaFicha aluno={aluno} aoAlterar={aoAlterar} /> : null}
          </ListaDeDados>
        </Cartao>
    ),
    objetivo: sensivel ? (estilo) => (
          <Cartao titulo={SECOES_DO_ALUNO.objetivo} nivel={nivel} style={estilo}
            acoes={aoEditar ? <Botao rotulo="Editar" rotuloAcessivel="Editar objetivo e observações" tipo="secundario" tamanho="pequeno" Icone={Pencil} aoTocar={aoEditar} /> : undefined}>
            <ListaDeDados>
              <Par rotulo="Objetivo" valor={aluno.objetivo} />
              <Par rotulo="Meta do peso" valor={textoDaMeta(aluno.metaDoPeso)}
                conteudo={!aluno.metaDoPeso && metaPadrao ? <MetaPadrao meta={metaPadrao} /> : undefined} />
              <Par rotulo="Meta em kg" valor={aluno.metaDoPesoKg == null ? null : `${pesoComCasas(aluno.metaDoPesoKg)} kg`} numerico />
              <Par rotulo="Observações" valor={aluno.observacoes}
                conteudo={aluno.observacoes?.trim() ? <TextoComVerMais texto={aluno.observacoes} /> : undefined} />
              {aluno.anonimizado ? null : <LinhaDaInscricaoNaFicha alunoId={aluno.id} />}
            </ListaDeDados>
            <IaNosDadosDeSaude aluno={aluno} aoAlterar={aoAlterar} />
          </Cartao>
    ) : null,
  };
  // Com `colunas` (a aba em duas ou três colunas, `BlocosDaFicha`, 24/11) as seções abrem cada coluna e os blocos da aba vêm
  // logo embaixo, na mesma pilha; editando, o formulário fica em cima e as colunas só com os blocos, que continuam montados
  // (as chaves não mudam). Sem `colunas` (a faixa compacta), uma coluna só: 1, 2, 3 e 4, na ordem do celular.
  if (!colunas) return <View style={estilos.numaColuna}>{SECOES_DOS_DADOS.map((s) => <Fragment key={s}>{secoes[s]?.()}</Fragment>)}</View>;
  return (
    // Leitura (15/12, pedido do Gustavo): o vão entre os cartões é sempre o mesmo e, com dois cartões ou mais, a diferença
    // de altura fica no fim da coluna mais curta (nada espalhado nos vãos); só o cartão sozinho na coluna estica. Na edição,
    // o de antes (o último estica).
    <ColunasDaFicha colunas={colunas.map((c) => {
      const visiveis = c.secoes.filter((s) => secoes[s]);
      const estica = editando ? pecaQueEstica(c.arranjo, editando, (s) => secoes[s] !== null)
        : visiveis.length === 1 && c.blocos.length === 0 ? visiveis[0] : null;
      return {
        proporcao: c.proporcao, teto: c.teto,
        conteudo: [
          ...(editando ? [] : c.secoes.filter((s) => secoes[s]).map((s) => (s === 'objetivo'
            ? <View key={s} {...marcaDaPecaMovel(s)} style={s === estica ? estilos.esticar : undefined}>{secoes[s]?.(s === estica ? estilos.esticar : undefined)}</View>
            : <Fragment key={s}>{secoes[s]?.(s === estica ? estilos.esticar : undefined)}</Fragment>))),
          ...c.blocos,
        ],
      };
    })} />
  );
}

/** "Padrão da consultoria" e, em tom suave, qual é esse padrão (texto B, 14/12). */
function MetaPadrao({ meta }: { meta: MetaDoPeso }) {
  return (
    <Texto>Padrão da consultoria <Texto variante="suave">· {OPCOES_DA_META.find((o) => o.valor === meta)?.rotulo ?? ''}</Texto></Texto>
  );
}

/** Observação longa: até 4 linhas e "Ver mais" (texto B, 14/12). */
const LINHAS_DAS_OBSERVACOES = 4;
// shortcut: "longo" é contado por caracteres e quebras (a web não dá o número de linhas desenhadas); medir se o corte errar muito.
const ehLongo = (t: string) => t.length > 220 || t.split('\n').length > LINHAS_DAS_OBSERVACOES;
function TextoComVerMais({ texto }: { texto: string }) {
  const [aberto, setAberto] = useState(false);
  const longo = ehLongo(texto);
  return (
    <View style={estilos.comAjuda}>
      <Texto numberOfLines={longo && !aberto ? LINHAS_DAS_OBSERVACOES : undefined}>{texto}</Texto>
      {longo ? <View style={estilos.verMais}><Botao rotulo={aberto ? 'Ver menos' : 'Ver mais'} tipo="fantasma" tamanho="pequeno" aoTocar={() => setAberto((v) => !v)} /></View> : null}
    </View>
  );
}

/** Linha dos Dados do aluno: a `LinhaDeDado` com o "Não informado" da ficha no lugar do valor ausente. */
function Par(props: Omit<ComponentProps<typeof LinhaDeDado>, 'vazio'>) {
  return <LinhaDeDado vazio={NAO_INFORMADO} {...props} />;
}

/**
 * "Ver no Financeiro" da linha "Planos ativos" (D13; a linha vem de `linhaDosPlanosAtivos`, da contratação ATIVA, e some sem
 * ela): o mesmo destino do cartão Plano contratado; quem chama só o põe para quem lê o financeiro.
 */
function VerNoFinanceiro({ alunoId }: { alunoId: string }) {
  return <LinkTexto texto="Ver no Financeiro" href={`/treinador/financeiro?aba=cobrancas&alunoId=${encodeURIComponent(alunoId)}` as never} />;
}

/**
 * Contato do aluno (18/11): "Copiar e-mail", "Copiar telefone" e "Abrir WhatsApp" (`wa.me/<DDI e número>` fora do app, sem
 * token e sem texto pronto; o número é o de `linkParaFalarComOTreinador`: Brasil com DDD, 55 na frente, ou o DDI gravado de
 * outro país, `+595 981123456` abre `wa.me/595981123456`). Sem valor nada aparece; telefone
 * que não vira número de WhatsApp fica só com o copiar. Copiar avisa se o navegador recusou.
 */
export function BotoesDeContato({ tipo, valor, nome, comWhatsapp = true, alunoId }: {
  tipo: 'email' | 'telefone'; valor: string | null | undefined; nome: string;
  /** `false` com rede no cartão "Redes sociais": o WhatsApp mora numa linha dele. */
  comWhatsapp?: boolean;
  /** Na ficha: com as Mensagens ligadas, o WhatsApp abre a conversa dentro do app. */
  alunoId?: string;
}) {
  const { avisar } = useAviso();
  const nasMensagens = useAbrirNasMensagens();
  const texto = valor?.trim();
  if (!texto) return null;
  const oQue = tipo === 'email' ? 'E-mail' : 'Telefone';
  const whatsapp = tipo === 'telefone' && comWhatsapp ? linkParaFalarComOTreinador(texto) : null;
  const copiar = () => {
    void copiarTexto(texto).then((ok) => avisar(ok ? `${oQue} copiado.` : 'Não foi possível copiar. Selecione e copie à mão.', ok ? 'sucesso' : 'perigo'));
  };
  const fora = () => { void abrirLinkExterno(whatsapp!).then((ok) => { if (!ok) avisar('Não foi possível abrir o WhatsApp. Copie o telefone e chame pelo aplicativo.', 'perigo'); }); };
  return (
    <View style={estilos.botoes}>
      <IconeBotao Icone={Copy} moldura compacto rotulo={`Copiar ${oQue.toLowerCase()} de ${nome}`} aoTocar={copiar} />
      {whatsapp ? (
        <IconeBotao Icone={IconeWhatsApp} moldura compacto rotulo={`Abrir WhatsApp de ${nome}`}
          aoTocar={alunoId && nasMensagens ? () => nasMensagens({ cadastro: { alunoId }, fora }) : fora} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O desenho compacto (32) fica centrado no alvo de 44: -6 alinha a borda dele à dos botões das outras linhas.
  botoes: { flexDirection: 'row', gap: espaco(0.5), marginRight: -espaco(0.75) },
  dados: { gap: espaco(2) },
  // Afasta o rodapé dos cartões de baixo, que ele não salva (o vão entre cartões é 24).
  formulario: { marginBottom: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1), minHeight: 44 },
  titulo: { flexShrink: 1 },
  // Faixa compacta: as quatro seções numa coluna, na ordem do celular (24/11; em colunas, `ColunasDaFicha`).
  numaColuna: { gap: espaco(3) },
  esticar: { flexGrow: 1 },
  verMais: { alignSelf: 'flex-start' },
  comAjuda: { gap: espaco(0.5) },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75), paddingTop: 2 },
});

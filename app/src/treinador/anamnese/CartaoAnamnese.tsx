import { ChevronRight, ClipboardList, Send } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import {
  aluno as alunoDaFicha, anamnesesDoAluno, aplicarAlteracaoDaAnamnese, atribuirAnamnese, baixarFotoDaAnamnese, descartarAlteracaoDaAnamnese,
  detalheAnamnese, linkDaAnamnese, opcoesDeQuestionario, revisarAnamnese,
} from '../../api/rotas';
import type { AlteracaoDoCadastro, AnamneseDetalhe, AnamneseResumo } from '../../api/tipos';
import { QuestionarioAtualizacao } from '../../aluno/atualizacao/QuestionarioAtualizacao';
import {
  AVISO_DO_LINK_NOVO, ehLinkDaAnamnese, linhaDeEnvio, linkDoWhatsAppDaAnamnese, mensagemDaAnamneseNoWhatsApp, MOTIVO_JA_AGUARDANDO,
  permissaoDeLeituraDoDestino, permissaoDoDestino, podeTerLink, ROTULO_DO_DESTINO, ROTULO_ENVIAR_E_COPIAR_LINK, seloDaAlteracao, seloDaAnamnese,
  seloNaFicha, temPendente, textoDoValor, textoParaRevisar,
} from '../../dominio/anamnese';
import { dataHoraParaTela } from '../../dominio/formatos';
import { linkDoWhatsAppComTexto } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_EDITOR, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { AcoesDoLink } from './AcoesDoLink';
import { PainelDispensarAnamnese } from './DispensarAnamnese';
import { copiarLink, PainelDoLink, type ContatoDoAluno } from './LinkDaAnamnese';

/**
 * Cartão "Anamnese" da ficha do aluno (`ANAMNESE_LER`; a rota também exige `ALUNO_SENSIVEL_LER`). Mostra as anamneses
 * enviadas ao aluno, abre as respostas (a versão respondida, com imagens e fotos; "—" sem resposta, "Não se aplica"
 * para a escondida por condição), marca como revisada e dispensa com motivo. "Enviar anamnese" (`ANAMNESE_ALTERAR`)
 * escolhe um questionário de anamnese publicado e já devolve o link de uso único (D8): "Enviar e copiar link", e depois
 * "Copiar link" e "Enviar no WhatsApp". Na anamnese aguardando resposta, "Copiar link" e "Enviar no WhatsApp" geram um link
 * novo (o anterior deixa de valer). O link só existe no estado da folha que o mostra. Respostas que alimentam o cadastro
 * (peso, objetivo): o que estava vazio já foi preenchido no envio; o que difere aparece como "N alterações do cadastro para
 * revisar", com Aplicar/Descartar por item (`ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_ALTERAR`). Respostas são dado sensível: nada vai para log.
 * `aluno` (nome e telefone, para a mensagem do WhatsApp) vem da ficha; sem ele, o cartão busca a ficha só quando precisa.
 */
export function CartaoAnamnese({ alunoId, anonimizado, aoMudarCadastro, aluno, esticar }: {
  alunoId: string; anonimizado: boolean; aoMudarCadastro?: () => void; aluno?: { nome: string; telefone?: string | null };
  /** Último cartão de uma coluna da ficha: cresce até a base da linha (09/12, sem faixa vazia embaixo das colunas). */
  esticar?: boolean;
}) {
  const { pode, marca } = useSessao();
  const { avisar } = useAviso();
  const lista = useCarregar(`anamneses:${alunoId}`, () => anamnesesDoAluno(alunoId));
  const [enviar, setEnviar] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  // Link renovado de uma anamnese aguardando resposta (só nesta folha; fechou, sumiu).
  const [renovado, setRenovado] = useState<{ link: string; copiado: boolean | null } | null>(null);
  const [renovando, setRenovando] = useState<'copiar' | 'whatsapp' | null>(null);
  const [dispensar, setDispensar] = useState<AnamneseResumo | null>(null);
  const podeAlterar = pode('ANAMNESE_ALTERAR');
  const pendente = temPendente(lista.dados ?? []);
  const comLink = podeAlterar && !anonimizado;
  const contato = useContatoDoAluno(alunoId, aluno, comLink && (pendente || enviar));
  if (lista.erro instanceof ErroApi && lista.erro.status === 403) return null;

  /**
   * Gera um link novo (o anterior deixa de valer) e confirma com o aviso. "Copiar" copia na hora; a folha do link só abre
   * quando a cópia falha (para copiar à mão). O WhatsApp abre direto no celular; na web a janela aberta depois da espera
   * seria barrada, então ele abre pelo botão da folha.
   */
  const renovar = (id: string, acao: 'copiar' | 'whatsapp') => {
    if (renovando) return;
    setRenovando(acao);
    linkDaAnamnese(id).then(async ({ link }) => {
      if (!ehLinkDaAnamnese(link)) { avisar('O link gerado não está no formato esperado. Tente de novo.', 'perigo'); return; }
      avisar(AVISO_DO_LINK_NOVO, 'sucesso');
      if (acao === 'copiar') {
        if (!(await copiarLink(link))) setRenovado({ link, copiado: false });
        return;
      }
      const whatsapp = contato ? linkDoWhatsAppDaAnamnese(contato.telefone, mensagemDaAnamneseNoWhatsApp({ nome: contato.nome, consultoria: marca?.nome, link }), link) : null;
      if (Platform.OS !== 'web' && whatsapp) Linking.openURL(whatsapp).catch(() => setRenovado({ link, copiado: null }));
      else setRenovado({ link, copiado: null });
    }, (e: unknown) => {
      avisar(textoDoErro(e), 'perigo');
      if (e instanceof ErroApi && (e.status === 404 || e.status === 409)) lista.recarregar();
    }).finally(() => setRenovando(null));
  };

  const semTelefone = contato !== undefined && !linkDoWhatsAppComTexto(contato.telefone, '.');
  /** Os dois botões do link da aguardando, na linha e no modal (a folha do link, quando abre, fica por cima dele). */
  const acoesDoLink = (id: string, encher?: boolean) => <AcoesDoLink renovando={renovando} semTelefone={semTelefone} encher={encher}
    aoCopiar={() => renovar(id, 'copiar')} aoEnviar={() => renovar(id, 'whatsapp')} />;
  const aguardando = lista.dados?.find((a) => a.situacao === 'PENDENTE') ?? null;

  // Cabeçalho (15/12): "Enviar anamnese" centralizado com o título; com uma aguardando, desabilitado com o motivo na dica e
  // "Dispensar a atual" ao lado, para agir dali.
  const acoesDoCartao = comLink ? <View style={estilos.acoesDoCartao}>
    {aguardando ? <Botao rotulo="Dispensar a atual" tipo="fantasma" tamanho="pequeno" aoTocar={() => setDispensar(aguardando)} /> : null}
    <DicaDoBotao rotulo="Enviar anamnese" motivo={pendente ? MOTIVO_JA_AGUARDANDO : !lista.dados ? 'Carregando.' : undefined}>
      {(motivoNoBotao) => <Botao rotulo="Enviar anamnese" tipo="acao" Icone={Send} desabilitado={pendente || !lista.dados} motivo={motivoNoBotao}
        aoTocar={() => setEnviar(true)} />}
    </DicaDoBotao>
  </View> : undefined;

  // Esticado (o último de uma coluna da ficha), o corpo ocupa a sobra e o "nenhuma enviada" fica no meio dela, como o vazio dos Contratos.
  return <Cartao style={esticar ? estilos.esticar : undefined} preencher={esticar} titulo="Anamnese" descricao="Questionário inicial que o aluno responde no app ou por um link, sem entrar. A versão enviada não muda depois."
    acoes={acoesDoCartao}>
    {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} tentarDeNovo={lista.recarregar} /> : null}
    {!lista.dados && lista.carregando ? <Esqueleto cartoes={1} /> : null}
    {lista.dados?.length === 0 ? (
      <View style={esticar ? estilos.vazioEsticado : undefined}>
        <Texto variante="suave" style={esticar ? estilos.textoNoMeio : undefined}>Nenhuma anamnese enviada a este aluno. Usar a anamnese é opcional.</Texto>
      </View>
    ) : null}
    {lista.dados?.map((a) => <LinhaDaAnamnese key={a.id} anamnese={a} aoAbrir={() => setAberta(a.id)}
      acoes={comLink && podeTerLink(a) ? (encher) => acoesDoLink(a.id, encher) : undefined} />)}
    {enviar ? <FolhaEnviar alunoId={alunoId} contato={contato} consultoria={marca?.nome} aoFechar={() => setEnviar(false)} aoEnviar={lista.recarregar} /> : null}
    {aberta ? <FolhaDaAnamnese id={aberta} podeAlterar={podeAlterar} aoFechar={() => setAberta(null)} aoMudar={lista.recarregar}
      aoMudarCadastro={aoMudarCadastro} acoesDoLink={comLink ? acoesDoLink(aberta, true) : undefined} /> : null}
    {renovado ? <Folha visivel titulo="Link da anamnese" aoFechar={() => setRenovado(null)} rodape={<Botao rotulo="Concluir" aoTocar={() => setRenovado(null)} />}>
      <PainelDoLink link={renovado.link} copiado={renovado.copiado} contato={contato} consultoria={marca?.nome} />
    </Folha> : null}
    <PainelDispensarAnamnese anamnese={dispensar} aoCancelar={() => setDispensar(null)} aoDispensar={() => { setDispensar(null); lista.recarregar(); }}
      aoConflito={() => { setDispensar(null); lista.recarregar(); }} />
  </Cartao>;
}

/** Da largura da linha em diante, as ações ficam na mesma linha do selo; abaixo, descem para uma segunda linha dentro dela. */
const LARGURA_DA_LINHA_COM_ACOES = 760;

/**
 * Uma anamnese na ficha (15/12), a mesma estrutura em todo estado: à esquerda o ícone, o nome e "Enviada em … · há N dias ·
 * vN"; à direita, centralizados na vertical, o selo, as ações do link (só na aguardando) e a seta. Abrir é um botão (o nome,
 * a linha e a seta); o selo e as ações ficam ao lado, nunca dentro dele (botão dentro de botão).
 */
function LinhaDaAnamnese({ anamnese: a, aoAbrir, acoes }: {
  anamnese: AnamneseResumo; aoAbrir: () => void; acoes?: (encher: boolean) => ReactNode;
}) {
  const { cores } = useTema();
  // shortcut: a linha mede a própria largura (primeiro desenho com as ações embaixo); trocar pela largura da coluna se ela vier da ficha.
  const [largura, setLargura] = useState(0);
  const emLinha = largura >= LARGURA_DA_LINHA_COM_ACOES;
  const selo = seloNaFicha(a);
  const meta = [linhaDeEnvio(a), textoParaRevisar(a.alteracoesParaRevisar)].filter(Boolean).join(' · ');
  return <View testID={`anamnese-${a.id}`} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
    style={[estilos.linha, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
    <View style={estilos.linhaDeCima}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${a.questionarioNome}, ${meta}, ${selo.texto}`} onPress={aoAbrir}
        style={(estado) => [estilos.abrir, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
        <ClipboardList size={20} color={cores.textoSuave} strokeWidth={2} />
        <View style={estilos.textos}>
          <Texto style={estilos.titulo}>{a.questionarioNome}</Texto>
          <Texto variante="suave" numerico>{meta}</Texto>
        </View>
      </Pressable>
      <View testID="selo-da-anamnese"><Selo {...selo} /></View>
      {acoes && emLinha ? acoes(false) : null}
      {/* A seta repete o abrir para o mouse; o teclado e o leitor de tela usam o botão do nome. */}
      <Pressable onPress={aoAbrir} focusable={false} aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.seta}>
        <ChevronRight size={20} color={cores.textoSuave} />
      </Pressable>
    </View>
    {acoes && !emLinha ? <View style={estilos.acoesEmbaixo}>{acoes(true)}</View> : null}
  </View>;
}

/**
 * Nome e telefone do aluno para a mensagem do WhatsApp: os da ficha quando vierem por prop; senão, busca a ficha só quando o
 * link pode ser usado (há anamnese aguardando ou a folha de enviar está aberta). Falha na busca = sem telefone (o link continua copiável).
 */
function useContatoDoAluno(alunoId: string, daFicha: { nome: string; telefone?: string | null } | undefined, precisa: boolean): ContatoDoAluno {
  const busca = useCarregar(!daFicha && precisa ? `anamnese-contato:${alunoId}` : null, () => alunoDaFicha(alunoId));
  if (daFicha) return daFicha;
  if (busca.dados) return { nome: busca.dados.nome, telefone: busca.dados.telefone };
  return busca.erro ? { nome: '', telefone: null } : undefined;
}

function FolhaEnviar({ alunoId, contato, consultoria, aoFechar, aoEnviar }: {
  alunoId: string; contato: ContatoDoAluno; consultoria: string | null | undefined; aoFechar: () => void; aoEnviar: () => void;
}) {
  const { avisar } = useAviso();
  const opcoes = useCarregar('anamneses-opcoes', () => opcoesDeQuestionario('ANAMNESE'));
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // O link de uso único volta só nesta resposta: fica no estado da folha (fechou, sumiu).
  const [link, setLink] = useState<{ link: string; copiado: boolean } | null>(null);
  const padrao = opcoes.dados?.find((o) => o.padrao)?.id ?? opcoes.dados?.[0]?.id ?? null;
  const questionario = escolhido ?? padrao;
  const confirmar = () => {
    if (!questionario || enviando) return;
    setEnviando(true);
    atribuirAnamnese(alunoId, questionario).then(async ({ link: novo }) => {
      aoEnviar();
      if (!ehLinkDaAnamnese(novo)) {
        avisar('Anamnese enviada. O aluno vê no início do app.', 'sucesso');
        aoFechar();
        return;
      }
      // O título da folha já diz "Anamnese enviada"; se copiou aparece embaixo dos botões, sem aviso por cima deles.
      setLink({ link: novo, copiado: await copiarLink(novo) });
    }, (e: unknown) => {
      if (e instanceof ErroApi && e.codigo === 'QUESTIONARIO_INDISPONIVEL') opcoes.recarregar();
      avisar(textoDoErro(e), 'perigo');
    }).finally(() => setEnviando(false));
  };
  if (link) {
    return <Folha visivel titulo="Anamnese enviada" aoFechar={aoFechar} rodape={<Botao rotulo="Concluir" aoTocar={aoFechar} />}>
      <View style={estilos.bloco}>
        <Texto>O aluno já vê a anamnese no início do app. Para quem ainda não entra no app, envie o link: ele responde sem login.</Texto>
        <PainelDoLink link={link.link} copiado={link.copiado} contato={contato} consultoria={consultoria} />
      </View>
    </Folha>;
  }
  return <Folha visivel titulo="Enviar anamnese" aoFechar={aoFechar}
    rodape={<Botao rotulo={ROTULO_ENVIAR_E_COPIAR_LINK} carregando={enviando} desabilitado={!questionario} motivo="Escolha a anamnese." aoTocar={confirmar} />}>
    {opcoes.erro ? <MensagemErro texto={textoDoErro(opcoes.erro)} tentarDeNovo={opcoes.recarregar} /> : null}
    {!opcoes.dados && opcoes.carregando ? <Esqueleto cartoes={1} /> : null}
    {opcoes.dados?.length === 0 ? <View style={estilos.bloco}>
      <Texto>Nenhuma anamnese publicada ainda.</Texto>
      <LinkTexto texto="Criar em Planejamento › Anamnese" href="/treinador/planejamento?aba=anamnese" />
    </View> : null}
    {opcoes.dados?.length ? <>
      <EscolhaEmFolha rotulo="Anamnese" titulo="Anamnese" valor={questionario} opcoes={opcoes.dados.map((o) => ({ valor: o.id, rotulo: o.padrao ? `${o.nome} (padrão)` : o.nome }))}
        aoMudar={setEscolhido} />
      <Texto variante="suave">O aluno responde no app ou pelo link de uso único, sem entrar. A versão publicada agora fica presa a este envio: se você publicar outra depois, ele continua respondendo esta.</Texto>
    </> : null}
  </Folha>;
}

function FolhaDaAnamnese({ id, podeAlterar, aoFechar, aoMudar, aoMudarCadastro, acoesDoLink }: {
  id: string; podeAlterar: boolean; aoFechar: () => void; aoMudar: () => void; aoMudarCadastro?: () => void;
  /** "Copiar link" e "Enviar no WhatsApp" da aguardando (a folha do link, quando precisa abrir, fica por cima desta); sem permissão, nada. */
  acoesDoLink?: ReactNode;
}) {
  const { avisar } = useAviso();
  const detalhe = useCarregar(`anamnese:${id}`, () => detalheAnamnese(id));
  const [dispensar, setDispensar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const a = detalhe.dados;
  const agir = (acao: () => Promise<AnamneseDetalhe>, mensagem: string) => {
    setOcupado(true);
    acao().then((novo) => { detalhe.definir(novo); aoMudar(); avisar(mensagem, 'sucesso'); },
      (e: unknown) => { avisar(textoDoErro(e), 'perigo'); if (e instanceof ErroApi && e.status === 409) detalhe.recarregar(); })
      .finally(() => setOcupado(false));
  };
  // Revisar (ação principal) e Dispensar (destrutiva, discreta) ficam no rodapé, longe do conteúdo.
  const rodape = a && podeAlterar && a.situacao === 'ENVIADA'
    ? <Botao rotulo="Marcar como revisada" carregando={ocupado} aoTocar={() => agir(() => revisarAnamnese(a.id, a.versao), 'Anamnese marcada como revisada.')} />
    : a && podeAlterar && a.situacao === 'PENDENTE' ? <Botao rotulo="Dispensar anamnese" tipo="perigoTexto" aoTocar={() => setDispensar(true)} /> : undefined;
  return <Folha visivel titulo={a?.questionarioNome ?? 'Anamnese'} largura={LARGURA_EDITOR} aoFechar={aoFechar} rodape={rodape}>
    {detalhe.erro ? <MensagemErro texto={textoDoErro(detalhe.erro)} tentarDeNovo={detalhe.recarregar} /> : null}
    {!a && detalhe.carregando ? <Esqueleto /> : null}
    {a ? <>
      <View style={estilos.selos}>
        <Selo {...seloDaAnamnese(a.situacao)} />
        <Selo texto={`Versão ${a.questionarioVersaoNumero}`} tipo="neutro" />
      </View>
      <View style={estilos.bloco}>
        <Texto variante="suave">{`Enviada ao aluno em ${dataHoraParaTela(a.atribuidaEm)}${a.atribuidaPorNome ? ` por ${a.atribuidaPorNome}` : ''}.`}</Texto>
        {a.enviadaEm ? <Texto variante="suave">{`Respondida pelo aluno em ${dataHoraParaTela(a.enviadaEm)}.`}</Texto> : null}
        {a.revisadaEm ? <Texto variante="suave">{`Revisada em ${dataHoraParaTela(a.revisadaEm)}${a.revisadaPorNome ? ` por ${a.revisadaPorNome}` : ''}.`}</Texto> : null}
        {a.dispensadaEm ? <Texto variante="suave">{`Dispensada em ${dataHoraParaTela(a.dispensadaEm)}${a.dispensadaPorNome ? ` por ${a.dispensadaPorNome}` : ''}. Motivo: ${a.dispensaMotivo ?? '—'}`}</Texto> : null}
      </View>
      {a.situacao === 'PENDENTE' ? <View style={estilos.bloco}>
        <Texto>O aluno responde no início do app ou pelo link, sem entrar.</Texto>
        {acoesDoLink}
      </View> : null}
      {a.alteracoes?.length ? <AlteracoesDoCadastro anamnese={a} podeAlterar={podeAlterar} aoMudar={(novo) => { detalhe.definir(novo); aoMudar(); aoMudarCadastro?.(); }}
        aoConflito={detalhe.recarregar} /> : null}
      {a.situacao === 'PENDENTE' || (a.situacao === 'DISPENSADA' && !a.enviadaEm) ? null
        : <QuestionarioAtualizacao modelo={a.modelo} respostas={a.respostas ?? {}} carregarFotoDaEquipe={(foto) => baixarFotoDaAnamnese(a.id, foto)} />}
      <PainelDispensarAnamnese anamnese={dispensar ? a : null} aoCancelar={() => setDispensar(false)}
        aoDispensar={(novo) => { setDispensar(false); detalhe.definir(novo); aoMudar(); }} aoConflito={() => { setDispensar(false); detalhe.recarregar(); }} />
    </> : null}
  </Folha>;
}

/**
 * O que a anamnese fez no cadastro: preenchido no envio (campo vazio), aplicado, descartado ou, quando o cadastro já
 * tinha outro valor, "Para revisar" com o atual ao lado do proposto. Aplicar e descartar pedem confirmação no painel e
 * exigem também a permissão do campo (sem ela, só a leitura). A resposta original continua logo abaixo, nas respostas.
 */
function AlteracoesDoCadastro({ anamnese: a, podeAlterar, aoMudar, aoConflito }: {
  anamnese: AnamneseDetalhe; podeAlterar: boolean; aoMudar: (novo: AnamneseDetalhe) => void; aoConflito: () => void;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [confirmar, setConfirmar] = useState<{ alteracao: AlteracaoDoCadastro; acao: 'aplicar' | 'descartar' } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // CPF e endereço são dado sensível mesmo só para ler (a API já limita a lista a quem lê a anamnese, que depende dessa permissão).
  const alteracoes = (a.alteracoes ?? []).filter((x) => pode(permissaoDeLeituraDoDestino(x.destino)));
  const podeAgirEm = (x: AlteracaoDoCadastro) => podeAlterar && pode(permissaoDoDestino(x.destino));
  const pendentes = alteracoes.filter((x) => x.situacao === 'PENDENTE').length;
  const agir = () => {
    if (!confirmar) return;
    const { alteracao, acao } = confirmar;
    setOcupado(true);
    (acao === 'aplicar' ? aplicarAlteracaoDaAnamnese(a.id, alteracao.id) : descartarAlteracaoDaAnamnese(a.id, alteracao.id)).then((novo) => {
      setConfirmar(null);
      aoMudar(novo);
      avisar(acao === 'aplicar' ? 'Cadastro atualizado.' : 'Alteração descartada. O cadastro ficou como estava.', 'sucesso');
    }, (e: unknown) => {
      setConfirmar(null);
      avisar(textoDoErro(e), 'perigo');
      if (e instanceof ErroApi && e.status === 409) aoConflito();
    }).finally(() => setOcupado(false));
  };
  return <View style={estilos.bloco}>
    <Texto variante="secao">Cadastro do aluno</Texto>
    <Texto variante="suave">{pendentes
      ? 'A anamnese trouxe valores diferentes dos que já estão no cadastro. Nada foi trocado: aplique ou descarte cada um.'
      : 'Respostas que alimentam o cadastro. Campo vazio é preenchido no envio; nada é trocado sem você aplicar.'}</Texto>
    {alteracoes.map((x) => <View key={x.id} style={estilos.alteracao}>
      <View style={estilos.selos}>
        <Texto variante="rotulo">{ROTULO_DO_DESTINO[x.destino]}</Texto>
        <Selo {...seloDaAlteracao(x)} />
      </View>
      {x.situacao === 'PENDENTE' ? <>
        <Texto>{`No cadastro: ${textoDoValor(x.destino, x.valorAtual)}`}</Texto>
        <Texto>{`Na anamnese: ${textoDoValor(x.destino, x.valor)}`}</Texto>
        {podeAgirEm(x) ? <LinhaDeAcoes>
          <Botao rotulo="Aplicar ao cadastro" tipo="secundario" aoTocar={() => setConfirmar({ alteracao: x, acao: 'aplicar' })} />
          <Botao rotulo="Descartar" tipo="perigoTexto" aoTocar={() => setConfirmar({ alteracao: x, acao: 'descartar' })} />
        </LinhaDeAcoes> : <Texto variante="pequeno">{x.destino === 'TELEFONE' || x.destino === 'SEXO' ? 'Seu perfil não permite alterar os dados do aluno.' : 'Seu perfil não permite alterar dados sensíveis do aluno.'}</Texto>}
      </> : <>
        <Texto>{textoDoValor(x.destino, x.valor)}</Texto>
        {x.resolvidaEm && !x.automatica ? <Texto variante="pequeno">{`${x.situacao === 'APLICADA' ? 'Aplicada' : 'Descartada'} em ${dataHoraParaTela(x.resolvidaEm)}${x.resolvidaPorNome ? ` por ${x.resolvidaPorNome}` : ''}.`}</Texto> : null}
      </>}
    </View>)}
    <PainelConfirmacao visivel={!!confirmar} titulo={confirmar?.acao === 'aplicar' ? 'Aplicar ao cadastro?' : 'Descartar esta alteração?'}
      mensagem={confirmar ? (confirmar.acao === 'aplicar'
        ? `${ROTULO_DO_DESTINO[confirmar.alteracao.destino]}: “${textoDoValor(confirmar.alteracao.destino, confirmar.alteracao.valorAtual)}” passa a ser “${textoDoValor(confirmar.alteracao.destino, confirmar.alteracao.valor)}”.`
        : 'O cadastro fica como está. A resposta continua guardada na anamnese.') : ''}
      rotuloConfirmar={confirmar?.acao === 'aplicar' ? 'Aplicar' : 'Descartar'} perigo={confirmar?.acao === 'descartar'} carregando={ocupado}
      aoCancelar={() => setConfirmar(null)} aoConfirmar={agir} />
  </View>;
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  vazioEsticado: { flexGrow: 1, justifyContent: 'center' },
  textoNoMeio: { textAlign: 'center' },
  bloco: { gap: espaco(0.5) },
  acoesDoCartao: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  linha: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1), gap: espaco(1) },
  linhaDeCima: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  abrir: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.5) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontFamily: fontes.semi },
  seta: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  acoesEmbaixo: { paddingLeft: espaco(0.5) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  alteracao: { gap: espaco(0.5) },
});

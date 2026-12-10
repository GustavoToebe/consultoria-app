import { ClipboardList, Copy, Send } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import {
  aluno as alunoDaFicha, anamnesesDoAluno, aplicarAlteracaoDaAnamnese, atribuirAnamnese, baixarFotoDaAnamnese, descartarAlteracaoDaAnamnese,
  detalheAnamnese, dispensarAnamnese, linkDaAnamnese, opcoesDeQuestionario, revisarAnamnese,
} from '../../api/rotas';
import type { AlteracaoDoCadastro, AnamneseDetalhe } from '../../api/tipos';
import { QuestionarioAtualizacao } from '../../aluno/atualizacao/QuestionarioAtualizacao';
import {
  AVISO_DO_LINK_RENOVADO, ehLinkDaAnamnese, linhaDaAnamnese, linkDoWhatsAppDaAnamnese, mensagemDaAnamneseNoWhatsApp,
  MOTIVO_SEM_TELEFONE_DA_ANAMNESE, permissaoDeLeituraDoDestino, permissaoDoDestino, podeTerLink, ROTULO_COPIAR_LINK, ROTULO_DO_DESTINO,
  ROTULO_ENVIAR_E_COPIAR_LINK, ROTULO_ENVIAR_NO_WHATSAPP, seloDaAlteracao, seloDaAnamnese, temPendente, textoDoValor, textoParaRevisar,
} from '../../dominio/anamnese';
import { dataHoraParaTela } from '../../dominio/formatos';
import { linkDoWhatsAppComTexto } from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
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
  const podeAlterar = pode('ANAMNESE_ALTERAR');
  const pendente = temPendente(lista.dados ?? []);
  const comLink = podeAlterar && !anonimizado;
  const contato = useContatoDoAluno(alunoId, aluno, comLink && (pendente || enviar));
  if (lista.erro instanceof ErroApi && lista.erro.status === 403) return null;

  /** Gera um link novo (o anterior deixa de valer) e mostra a folha com ele; "Copiar" tenta copiar na hora, o WhatsApp abre no celular. */
  const renovar = (id: string, acao: 'copiar' | 'whatsapp') => {
    if (renovando) return;
    setRenovando(acao);
    linkDaAnamnese(id).then(async ({ link }) => {
      if (!ehLinkDaAnamnese(link)) { avisar('O link gerado não está no formato esperado. Tente de novo.', 'perigo'); return; }
      // A folha diz que o link foi renovado e, embaixo dos botões, se copiou.
      setRenovado({ link, copiado: acao === 'copiar' ? await copiarLink(link) : null });
      if (acao === 'copiar') return;
      // Na web a janela aberta depois da espera seria barrada: lá o WhatsApp abre pelo botão da folha.
      const whatsapp = contato ? linkDoWhatsAppDaAnamnese(contato.telefone, mensagemDaAnamneseNoWhatsApp({ nome: contato.nome, consultoria: marca?.nome, link }), link) : null;
      if (Platform.OS !== 'web' && whatsapp) Linking.openURL(whatsapp).catch(() => undefined);
    }, (e: unknown) => {
      avisar(textoDoErro(e), 'perigo');
      if (e instanceof ErroApi && (e.status === 404 || e.status === 409)) lista.recarregar();
    }).finally(() => setRenovando(null));
  };

  const semTelefone = contato !== undefined && !linkDoWhatsAppComTexto(contato.telefone, '.');
  /** Os dois botões do link da pendente, na lista e na folha dela; `antes` fecha a folha para a do link abrir sozinha. */
  const acoesDoLink = (id: string, antes?: () => void) => <LinhaDeAcoes>
    <Botao rotulo={ROTULO_COPIAR_LINK} tipo="secundario" tamanho="pequeno" Icone={Copy} carregando={renovando === 'copiar'}
      desabilitado={renovando !== null} motivo="Aguarde." aoTocar={() => { antes?.(); renovar(id, 'copiar'); }} />
    <Botao rotulo={ROTULO_ENVIAR_NO_WHATSAPP} tipo="secundario" tamanho="pequeno" Icone={iconeWhatsApp(!semTelefone)}
      carregando={renovando === 'whatsapp'} desabilitado={semTelefone || renovando !== null}
      motivo={semTelefone ? MOTIVO_SEM_TELEFONE_DA_ANAMNESE : 'Aguarde.'} aoTocar={() => { antes?.(); renovar(id, 'whatsapp'); }} />
  </LinhaDeAcoes>;

  // Esticado (o último de uma coluna da ficha), o corpo ocupa a sobra e o "nenhuma enviada" fica no meio dela, como o vazio dos Contratos.
  return <Cartao style={esticar ? estilos.esticar : undefined} preencher={esticar} titulo="Anamnese" descricao="Questionário inicial que o aluno responde no app ou por um link, sem entrar. A versão enviada não muda depois."
    acoes={comLink ? <Botao rotulo="Enviar anamnese" tipo="acao" Icone={Send} desabilitado={pendente || !lista.dados}
      motivo={pendente ? 'Já há uma anamnese aguardando o aluno. Dispense-a para enviar outra.' : 'Carregando.'} aoTocar={() => setEnviar(true)} /> : undefined}>
    {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} tentarDeNovo={lista.recarregar} /> : null}
    {!lista.dados && lista.carregando ? <Esqueleto cartoes={1} /> : null}
    {lista.dados?.length === 0 ? (
      <View style={esticar ? estilos.vazioEsticado : undefined}>
        <Texto variante="suave" style={esticar ? estilos.textoNoMeio : undefined}>Nenhuma anamnese enviada a este aluno. Usar a anamnese é opcional.</Texto>
      </View>
    ) : null}
    {lista.dados?.map((a) => {
      const revisar = textoParaRevisar(a.alteracoesParaRevisar);
      const item = <ItemDeLista key={a.id} titulo={a.questionarioNome}
        detalhe={[`${linhaDaAnamnese(a)} · v${a.questionarioVersaoNumero}`, revisar].filter(Boolean).join(' · ')}
        Icone={ClipboardList} selo={seloDaAnamnese(a.situacao)} aoTocar={() => setAberta(a.id)} />;
      if (!comLink || !podeTerLink(a)) return item;
      return <View key={a.id} style={estilos.bloco}>
        {item}
        {acoesDoLink(a.id)}
        <Texto variante="pequeno">{NOTA_DO_LINK}</Texto>
      </View>;
    })}
    {enviar ? <FolhaEnviar alunoId={alunoId} contato={contato} consultoria={marca?.nome} aoFechar={() => setEnviar(false)} aoEnviar={lista.recarregar} /> : null}
    {renovado ? <Folha visivel titulo="Link da anamnese" aoFechar={() => setRenovado(null)} rodape={<Botao rotulo="Concluir" aoTocar={() => setRenovado(null)} />}>
      <View style={estilos.bloco}>
        <Alerta tom="atencao" texto={AVISO_DO_LINK_RENOVADO} />
        <PainelDoLink link={renovado.link} copiado={renovado.copiado} contato={contato} consultoria={marca?.nome} />
      </View>
    </Folha> : null}
    {aberta ? <FolhaDaAnamnese id={aberta} podeAlterar={podeAlterar} aoFechar={() => setAberta(null)} aoMudar={lista.recarregar}
      aoMudarCadastro={aoMudarCadastro} acoesDoLink={comLink ? acoesDoLink(aberta, () => setAberta(null)) : undefined} /> : null}
  </Cartao>;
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
  /** "Copiar link" e "Enviar no WhatsApp" da pendente (fecham esta folha e abrem a do link); sem permissão, nada. */
  acoesDoLink?: ReactNode;
}) {
  const { avisar } = useAviso();
  const detalhe = useCarregar(`anamnese:${id}`, () => detalheAnamnese(id));
  const [dispensar, setDispensar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const a = detalhe.dados;
  const agir = (acao: () => Promise<AnamneseDetalhe>, mensagem: string) => {
    setOcupado(true);
    acao().then((novo) => { detalhe.definir(novo); aoMudar(); avisar(mensagem, 'sucesso'); setDispensar(false); setMotivo(''); },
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
        {acoesDoLink ? <Texto variante="pequeno">{NOTA_DO_LINK}</Texto> : null}
      </View> : null}
      {a.alteracoes?.length ? <AlteracoesDoCadastro anamnese={a} podeAlterar={podeAlterar} aoMudar={(novo) => { detalhe.definir(novo); aoMudar(); aoMudarCadastro?.(); }}
        aoConflito={detalhe.recarregar} /> : null}
      {a.situacao === 'PENDENTE' || (a.situacao === 'DISPENSADA' && !a.enviadaEm) ? null
        : <QuestionarioAtualizacao modelo={a.modelo} respostas={a.respostas ?? {}} carregarFotoDaEquipe={(foto) => baixarFotoDaAnamnese(a.id, foto)} />}
      <PainelConfirmacao visivel={dispensar} titulo="Dispensar esta anamnese?" mensagem="O aluno deixa de ver o pedido. Fica registrado quem dispensou e o motivo."
        rotuloConfirmar="Dispensar" perigo carregando={ocupado} desabilitado={!motivo.trim()} motivo="Escreva o motivo."
        aoCancelar={() => setDispensar(false)} aoConfirmar={() => agir(() => dispensarAnamnese(a.id, motivo.trim(), a.versao), 'Anamnese dispensada.')}>
        <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} linhas={2} />
      </PainelConfirmacao>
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

const NOTA_DO_LINK = 'Copiar ou enviar gera um link novo e o anterior deixa de valer.';

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  vazioEsticado: { flexGrow: 1, justifyContent: 'center' },
  textoNoMeio: { textAlign: 'center' },
  bloco: { gap: espaco(0.5) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  alteracao: { gap: espaco(0.5) },
});

import { router, useLocalSearchParams } from 'expo-router';
import { BookOpen, Dumbbell, FileSignature, FileText, FlaskConical, HeartPulse, IdCard, KeyRound, LogOut, MessageCircle, SlidersHorizontal, Star, Users } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { meuPerfilDaComunidade } from '../../api/comunidade';
import { feedbackEmPost, linkDeIndicacao, meusDados, usoDeImagem } from '../../api/rotas';
import { lerEscolhaDoAoVivo } from '../../api/treinoAoVivo';
import { colunasDaConta } from '../../dominio/colunasDaConta';
import {
  contatoDaConsultoriaNaConta, existeContratosNaConta, resumoDoApelido, resumoDoContratoNaConta, resumoDosDados, secoesVisiveis, type ChaveDaSecao,
} from '../../dominio/contaDoAluno';
import { situacaoDoConvite } from '../../dominio/convidarAmigo';
import { usoDoFeedbackAparece } from '../../dominio/feedbackEmPost';
import { nomeParaColegas } from '../../dominio/perfilDaComunidade';
import { formaDeMudarASenha } from '../../dominio/trocaDeSenha';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTemSenha } from '../../sessao/useTemSenha';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Folha } from '../../ui/Folha';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PreferenciasDoApp, RestaurarPreferencias } from '../../ui/PreferenciasDoApp';
import { RedesSociais } from '../../ui/RedesSociais';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Tela, useFaixaDaTela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { CHAVE_DO_MEU_PERFIL } from '../AvisoDoPerfil';
import { CartaoCiclo } from '../CartaoCiclo';
import { CartaoConvidarAmigo } from '../CartaoConvidarAmigo';
import { CartaoTreinandoAgora } from '../CartaoTreinandoAgora';
import { CartaoUsoDeImagem, CartaoUsoDoFeedback, escolhaAparece } from '../CartaoUsoDeImagem';
import { InterruptorDeLembretesDeCompromisso } from '../compromissos/InterruptorDeLembretesDeCompromisso';
import { ColunasMedidas, type PecaMedida } from '../inicio/ColunasMedidas';
import { useContratosDoAluno, useRecarregarContratosAoFocar } from '../contratos/ContratosDoAlunoProvider';
import { CartaoMeuPlano } from '../financeiro/CartaoMeuPlano';
import { useFinanceiroDoAluno } from '../financeiro/FinanceiroDoAlunoProvider';
import { InterruptorDeWhatsApp } from '../InterruptorDeWhatsApp';
import { InterruptorDeAvisoNoCelular } from '../push/InterruptorDeAvisoNoCelular';
import { SairDoAluno } from '../SairDoAluno';
import { CabecalhoDoPerfil } from './CabecalhoDoPerfil';
import { DetalheMeuPerfil } from './DetalheMeuPerfil';
import { DetalheMeusDados } from './DetalheMeusDados';
import { FolhaCriarSenha } from './FolhaCriarSenha';
import { FolhaMinhaAcademia } from './FolhaMinhaAcademia';
import { useTema } from '../../tema/TemaProvider';
import { FolhaTrocarSenha } from './FolhaTrocarSenha';
import { InterruptorDeMarcarAlimentos } from './InterruptorDeMarcarAlimentos';
import { LinhaDaSincronizacao } from './LinhaDaSincronizacao';
import { LinhaExcluirConta } from './LinhaExcluirConta';
import { PreferenciasDaAgua } from './PreferenciasDaAgua';
import { BotaoDaPreviaDoAluno, PreviaDaAcaoDoAluno } from './PreviaDaAcaoDoAluno';
import { LinhaRegistrosGuardados } from './LinhaRegistrosGuardados';
import { DetalheMinhaSaude } from './DetalheMinhaSaude';
import { alvoDaSecao, BlocoDaConta, LinhaDaConta, SecaoDaConta } from './SecaoDaConta';

type Detalhe = 'perfil' | 'dados' | 'senha' | 'aparencia' | 'academia' | 'saude';

/** 24 px entre as peças, nas colunas e na pilha do celular. */
const VAO = espaco(3);

const semConexao = (erro: unknown) => erro instanceof ErroApi && erro.semConexao;

/**
 * Conta do aluno (23/11, `docs/planos/conta-do-aluno.md`; cartões em 28/11; ordem de 04/12): um cartão por assunto, com o
 * título no próprio cartão, na ordem de `dominio/contaDoAluno.SECOES_DA_CONTA`: Perfil (a foto, que troca a foto, nome,
 * e-mail, selo da situação do plano e as linhas "Meus dados" e "Perfil na comunidade"; o Ciclo logo abaixo), Sua consultoria
 * (WhatsApp e redes; só com algum dos dois), Meu plano (com os lembretes), Meus contratos, Convidar um amigo, App, Privacidade,
 * Conta (Trocar senha, ou "Criar senha" para quem só entra pelo código do e-mail, e Sair) e, por último e sozinho, "Excluir minha conta" (zona de perigo, longe do Sair). A tela lê
 * uma vez o que as linhas, o cabeçalho e as folhas mostram (meus dados, perfil da Comunidade, convite, uso das fotos, uso
 * do que escreve e "Treinando agora") e passa
 * a eles. Os detalhes (Meu perfil, Meus dados, Trocar senha, Aparência) abrem em folha: painel à direita no PC, folha de baixo
 * no celular; ficam fora do arranjo, para cruzar a largura não perder o que foi digitado. Na web (contêiner do treinador) os
 * cartões vão em colunas empilhadas pela altura medida (`ColunasMedidas`, a variante da `ui/Alvenaria` do Início e da Dieta:
 * o peso estimado não acompanha o Meu plano com N cobranças nem o Ciclo e deixava buraco): 1 no celular, 2 na faixa normal
 * e na larga, 3 na ultralarga (`dominio/colunasDaConta`), o Perfil no topo da primeira e "Sua consultoria" no da segunda.
 * `?secao=meu-perfil` (atalho da Comunidade) abre o Meu perfil no interruptor; `?secao=meus-dados` (atalho do ranking), Meus dados;
 * `?secao=plano` (o pagamento em aberto e o aviso de pausa do Início, 01/01) rola até o Meu plano, onde está o botão de pagar.
 */
export function TelaDaConta() {
  const sessao = useSessao();
  const { online } = useAluno();
  const financeiro = useFinanceiroDoAluno();
  const { contratos } = useContratosDoAluno();
  useRecarregarContratosAoFocar();
  const { avisar } = useAviso();
  const { secao } = useLocalSearchParams<{ secao?: string }>();
  const [aberto, setAberto] = useState<Detalhe | null>(null);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const { width } = useWindowDimensions();
  // Lido uma vez aqui e passado às linhas e folhas (04/12, D15): sem senha, "Criar senha" e a exclusão por código.
  const { temSenha, recarregar: recarregarSenha } = useTemSenha();
  const criarSenha = formaDeMudarASenha(temSenha) === 'CRIAR';

  const dados = useCarregar(online ? 'aluno-meus-dados' : null, () => meusDados());
  const perfil = useCarregar(online ? 'aluno-perfil-comunidade' : null, () => meuPerfilDaComunidade());
  const indicacao = useCarregar(online ? 'aluno-indicacao' : null, () => linkDeIndicacao());
  const uso = useCarregar('uso-de-imagem', usoDeImagem);
  const usoDoFeedback = useCarregar('feedback-em-post', feedbackEmPost);
  const aoVivo = useCarregar(sessao.retornoHabilitado ? 'treinando-agora' : null, lerEscolhaDoAoVivo);

  // O atalho da Comunidade abre o Meu perfil pelo endereço (sem estado copiado num efeito); fechar tira o parâmetro.
  const pedidoDoAtalho = secao === CHAVE_DO_MEU_PERFIL;
  // "Complete sua data de nascimento", no ranking.
  const pedidoDosDados = secao === 'meus-dados';
  const pedidoDaSaude = secao === 'saude';
  // O cartão da água abre as preferências pelo endereço (`?secao=aparencia`, 18/12), sem precisar de internet.
  const pedidoDaAparencia = secao === 'aparencia';
  // O "Minha academia" do exercício abre a folha pelo endereço (`?secao=academia`), também sem internet.
  const pedidoDaAcademia = secao === 'academia';
  // A seção fechada fica marcada até o endereço soltar o parâmetro: tirá-lo com a folha ainda aberta cairia na entrada dela
  // no histórico, e a volta traria o `?secao=` (e a folha) de novo.
  const [fechada, setFechada] = useState<string>();
  if (fechada && !secao) setFechada(undefined);
  const detalhe: Detalhe | null = aberto ?? (fechada === secao && secao ? null : pedidoDoAtalho && online ? 'perfil' : pedidoDosDados && online ? 'dados' : pedidoDaAparencia ? 'aparencia' : pedidoDaAcademia ? 'academia' : pedidoDaSaude ? 'saude' : null);
  const fechar = () => {
    setAberto(null);
    if (pedidoDoAtalho || pedidoDosDados || pedidoDaAparencia || pedidoDaAcademia) {
      setFechada(secao);
      depoisDeFecharAsFolhas(() => router.setParams({ secao: undefined }));
    }
  };
  const { preferencias } = useTema();

  const convite = situacaoDoConvite(online, indicacao.dados, indicacao.erro);
  const contato = contatoDaConsultoriaNaConta(sessao.whatsappDaConsultoria, sessao.redesSociaisDaConsultoria);
  const temLinhaDoPerfil = (online && !semConexao(perfil.erro)) || !!perfil.dados;
  const temMeusDados = online && !semConexao(dados.erro);
  const secoes = secoesVisiveis({
    plano: financeiro.habilitado,
    convite: convite !== 'oculto',
    contratos: existeContratosNaConta(sessao.contratosHabilitados, online, contratos),
    consultoria: !!contato,
    saude: !sessao.offline,
    // Sem sessão no servidor (modo offline) não há exclusão: o cartão nem existe (vazio deixaria um vão).
    perigo: !sessao.offline,
  });
  const titulo = (chave: ChaveDaSecao) => secoes.find((s) => s.chave === chave)?.titulo ?? '';

  const meus = dados.dados;
  const nome = nomeParaColegas(perfil.dados?.exibicaoDoNome, meus?.nome ?? sessao.usuario?.nome, meus?.apelido);
  const falha = 'Não foi possível carregar. Abra para tentar de novo.';
  const resumoDoPerfil = perfil.dados && meus ? resumoDoApelido(meus.apelido) : perfil.erro || dados.erro ? falha : 'Carregando seu perfil…';
  const resumoDeMeusDados = meus ? resumoDosDados(meus.nome, meus.telefone) : dados.erro ? falha : 'Carregando seus dados…';
  const usoAparece = escolhaAparece(uso);
  const whatsapp = contato?.whatsapp;

  // O conteúdo de cada cartão; a ordem e a coluna fixa vêm de `secoes` (só entra o que existe: peça vazia deixaria um vão).
  const conteudo: Record<ChaveDaSecao, () => ReactNode> = {
    // O Ciclo vem logo depois do perfil (é em "Meus dados" que mora o sexo) e só aparece às vezes: mesma peça, sem vão vazio.
    perfil: () => (
      <View style={estilos.pilha}>
        <CabecalhoDoPerfil nome={nome} email={sessao.usuario?.email} plano={financeiro.habilitado ? financeiro.dados?.plano : null} online={online}>
          {temMeusDados ? <LinhaDaConta titulo="Meus dados" resumo={resumoDeMeusDados} Icone={IdCard} aoTocar={() => setAberto('dados')} /> : null}
          {temLinhaDoPerfil ? <LinhaDaConta titulo="Perfil na comunidade" resumo={resumoDoPerfil} Icone={Users} aoTocar={() => setAberto('perfil')} /> : null}
        </CabecalhoDoPerfil>
        <CartaoCiclo />
      </View>
    ),
    consultoria: () => (
      <SecaoDaConta chave="consultoria" titulo={titulo('consultoria')}>
        <BlocoDaConta>
          {whatsapp ? (
            <LinhaDeAcoes>
              <Botao rotulo="Falar com o treinador" rotuloAcessivel="Falar com o treinador pelo WhatsApp" tipo="secundario" Icone={IconeWhatsApp}
                aoTocar={() => void Linking.openURL(whatsapp).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'))} />
            </LinhaDeAcoes>
          ) : null}
          {/* O WhatsApp é o botão acima (um só); a fileira traz só as redes. */}
          {contato?.redes.length ? <View style={estilos.redes}><RedesSociais modo="leitura" redes={contato.redes} /></View> : null}
        </BlocoDaConta>
      </SecaoDaConta>
    ),
    saude: () => (
      <SecaoDaConta chave="saude" titulo={titulo('saude')}>
        <LinhaDaConta titulo="Minha saúde" resumo="Dor, alergia, lesão e outros cuidados que sua equipe precisa saber" Icone={HeartPulse}
          aoTocar={() => setAberto('saude')} />
      </SecaoDaConta>
    ),
    app: () => (
      <SecaoDaConta chave="app" titulo={titulo('app')}>
        <LinhaDaConta titulo="Aparência e preferências" resumo="Tema, contraste, tamanho do texto, animações e gráficos" Icone={SlidersHorizontal}
          aoTocar={() => setAberto('aparencia')} />
        <LinhaDaConta titulo="Minha academia" resumo={preferencias.academia ? 'O app sugere só cargas que dá para montar' : 'Anilhas, halteres e máquinas de pino'} Icone={Dumbbell}
          aoTocar={() => setAberto('academia')} />
        <LinhaDaSincronizacao />
        <LinhaDaConta titulo="Mensagens" resumo="Recados da consultoria e as suas respostas" Icone={MessageCircle} href="/aluno/mensagens" />
        <LinhaDaConta titulo="Meus exames" resumo="Envie e veja seus exames de sangue" Icone={FlaskConical} href="/aluno/exames" />
        <LinhaDaConta titulo="Ajuda" resumo="Primeiros passos e tutorial" Icone={BookOpen} href="/aluno/ajuda" />
      </SecaoDaConta>
    ),
    plano: () => <SecaoDaConta chave="plano" titulo={titulo('plano')}><CartaoMeuPlano /></SecaoDaConta>,
    contratos: () => (
      <SecaoDaConta chave="contratos" titulo={titulo('contratos')}>
        {(contratos ?? []).map((c) => (
          <LinhaDaConta key={c.id} titulo={c.titulo} resumo={resumoDoContratoNaConta(c)} Icone={FileSignature} href={`/aluno/contrato/${encodeURIComponent(c.id)}`} />
        ))}
      </SecaoDaConta>
    ),
    convite: () => <CartaoConvidarAmigo situacao={convite} link={indicacao.dados?.link} erro={indicacao.erro} recarregar={indicacao.recarregar} />,
    privacidade: () => (
      <SecaoDaConta chave="privacidade" titulo={titulo('privacidade')}>
        {usoAparece ? <CartaoUsoDeImagem carga={uso} /> : null}
        {escolhaAparece(usoDoFeedback) && usoDoFeedbackAparece(usoDoFeedback.dados?.autorizadoEm) ? <CartaoUsoDoFeedback carga={usoDoFeedback} /> : null}
        {escolhaAparece(aoVivo) ? <CartaoTreinandoAgora carga={aoVivo} /> : null}
        <LinhaDaConta titulo="Página da consultoria" resumo="Sua avaliação e as suas fotos de antes e depois" Icone={Star} href="/aluno/avaliacao" />
        <LinhaRegistrosGuardados online={online} />
      </SecaoDaConta>
    ),
    // Sem sessão no servidor (modo offline) só os termos e o "Sair": trocar a senha e excluir a conta são no servidor.
    seguranca: () => (
      <SecaoDaConta chave="seguranca" titulo={titulo('seguranca')}>
        {sessao.offline ? null : criarSenha ? (
          <LinhaDaConta titulo="Criar senha" resumo="Você entra pelo código do e-mail. Crie uma senha se quiser." Icone={KeyRound} aoTocar={() => setAberto('senha')} />
        ) : <LinhaDaConta titulo="Trocar senha" Icone={KeyRound} aoTocar={() => setAberto('senha')} />}
        <LinhaDaConta titulo="Termos e privacidade" Icone={FileText} href="/aluno/termos" />
        <LinhaDaConta titulo="Sair" rotulo="Sair" Icone={LogOut} semSeta aoTocar={() => setConfirmandoSaida(true)} />
      </SecaoDaConta>
    ),
    perigo: () => <SecaoDaConta chave="perigo"><LinhaExcluirConta temSenha={temSenha} /></SecaoDaConta>,
  };
  // Na ordem de leitura (o DOM e o celular seguem esta ordem); a coluna de cada uma sai da altura medida.
  const pecas: PecaMedida[] = secoes.map((s) => ({ chave: s.chave, coluna: s.coluna, conteudo: conteudo[s.chave]() }));

  return (
    <View style={estilos.raiz}>
      {/* O contêiner das telas do aluno (o do treinador: ao lado do menu, até a "Largura do conteúdo"). */}
      <Tela bordas={['top']}>
        {/* No celular a Conta abre pela foto do Início (não é aba): seta de volta para ele. No menu lateral é item, sem seta. */}
        <Cabecalho titulo="Conta" voltar={width < LARGURA_MENU_LATERAL ? '/aluno' : undefined} />
        {secao === 'plano' ? <IrAoMeuPlano chegou={!!financeiro.dados || !!financeiro.erro || !online} assentou={![dados, perfil, indicacao, uso, usoDoFeedback, aoVivo].some((c) => c.carregando)} /> : null}
        <SecoesEmColunas pecas={pecas} />
      </Tela>
      <SairDoAluno visivel={confirmandoSaida} aoFechar={() => setConfirmandoSaida(false)} />
      {detalhe === 'saude' ? <DetalheMinhaSaude online={online} aoFechar={fechar} /> : null}
      {detalhe === 'perfil' ? <DetalheMeuPerfil perfil={perfil} dados={dados} online={online} focarReservar={pedidoDoAtalho} aoFechar={fechar} /> : null}
      {detalhe === 'dados' ? <DetalheMeusDados dados={dados} aoFechar={fechar} aoSalvarNascimento={() => { perfil.recarregar(); usoDoFeedback.recarregar(); }} /> : null}
      {detalhe === 'senha' && criarSenha ? <FolhaCriarSenha aoFechar={fechar} aoCriar={recarregarSenha} /> : null}
      {detalhe === 'senha' && !criarSenha ? <FolhaTrocarSenha aoFechar={fechar} aoSemSenha={recarregarSenha} /> : null}
      {detalhe === 'academia' ? <FolhaMinhaAcademia aoFechar={fechar} /> : null}
      <Folha visivel={detalhe === 'aparencia'}
 lateral detalhe titulo="Aparência e preferências" aoFechar={fechar} acaoNoTopo={<RestaurarPreferencias />}>
        <PreferenciasDoApp comTitulo={false}
          previaDaAcao={{ descricao: 'Botões principais, avisos e a data escolhida.', pecas: <PreviaDaAcaoDoAluno />, botao: <BotaoDaPreviaDoAluno /> }}
          extras={<><PreferenciasDaAgua /><InterruptorDeMarcarAlimentos /><InterruptorDeLembretesDeCompromisso /><InterruptorDeAvisoNoCelular /><InterruptorDeWhatsApp /></>} />
      </Folha>
    </View>
  );
}

/**
 * Rola até o Meu plano quando as cobranças chegam e de novo quando o que fica acima dele assenta (os outros cartões crescem com
 * os dados); aí tira o `?secao=`, para um segundo toque no Início valer de novo. Dentro da `Tela`, onde a rolagem existe.
 */
function IrAoMeuPlano({ chegou, assentou }: { chegou: boolean; assentou: boolean }) {
  const { rolarAte } = useRolagem();
  useEffect(() => {
    if (!chegou) return;
    rolarAte([alvoDaSecao('plano')]);
    if (assentou) router.setParams({ secao: undefined });
  }, [chegou, assentou, rolarAte]);
  return null;
}

/**
 * As peças em colunas empilhadas pela faixa da `Tela` (`dominio/colunasDaConta`: 1 no celular, 2 na normal e na larga, 3 na
 * ultralarga). Sem `congelar`: meus dados, perfil e convite chegam da API depois do primeiro desenho. Fica dentro da
 * `Tela`, para ler a faixa dela. `conta-coluna-<chave>` é o que o e2e mede (`e2e/alturasDeColunas`).
 */
function SecoesEmColunas({ pecas }: { pecas: readonly PecaMedida[] }) {
  const faixa = useFaixaDaTela();
  return <ColunasMedidas vao={VAO} congelar assentar idDasPecas="conta-coluna" colunas={(largura) => colunasDaConta(largura, faixa, VAO, pecas.length)} pecas={pecas} />;
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  pilha: { gap: VAO },
  // O alvo de 44 tem 2 px de folga em volta do círculo: o recuo negativo alinha o primeiro círculo à borda do botão de cima.
  redes: { marginLeft: -2 },
});

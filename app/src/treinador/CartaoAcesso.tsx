import { router } from 'expo-router';
import { Copy, Ellipsis } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text as TextoNativo, useWindowDimensions, View } from 'react-native';

import {
  definirAcessoDoAluno, definirPausaAutomatica, desativarAcessoDoAluno, gerarConvite, listarCobrancasDoAluno, pausarAcessoDoAluno, reativarAcessoDoAluno,
  reativarAcessoPausadoDoAluno,
} from '../api/rotas';
import type { AlunoDetalhe, ConviteGerado } from '../api/tipos';
import { seloDoAcesso } from '../dominio/cadastroDoAluno';
import {
  acessoPorEmail, acoesDoAcesso, ehFinanceiroIndisponivel, linkDeAcessoNoWhatsApp, MENSAGEM_FINANCEIRO_INDISPONIVEL, mensagemDeAcessoNoWhatsApp,
  MOTIVO_SEM_TELEFONE_PARA_ENVIAR, motivoDoAcesso, NOTA_DA_SENHA_NAO_CRIADA, NOTA_SEM_ACESSO, notaDoAcessoDesativado, ROTULO_DA_SENHA, temAcoesNoMenu, TEXTO_NUNCA_PAUSA,
  textoDoEmailAlterado, textosDaPausaAutomatica, traduzirErroDoAcesso, ultimoLoginNaLinha,
} from '../dominio/acessoAoApp';
import { linhaDoApp, mensagemDeMigracao } from '../dominio/appDoAluno';
import { mensagemDoConvite, temTelefoneValido, validadeCurta } from '../dominio/convitesEmLote';
import { dataHoraParaTela } from '../dominio/formatos';
import { linkDoWhatsAppComTexto } from '../dominio/inscricoes';
import { gerarSenhaProvisoria } from '../dominio/senhaProvisoria';
import { ehDesktop } from '../plataforma/ambiente';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, RAIO } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { abrirPagamento as abrirEmOutraAba } from '../ui/abrirPagamento';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { lerDaSessao } from '../ui/cacheDaSessao';
import { Campo } from '../ui/Campo';
import { CampoSenha } from '../ui/CampoSenha';
import { Cartao } from '../ui/Cartao';
import { MensagemErro } from '../ui/Estados';
import { IconeBotao } from '../ui/IconeBotao';
import { errosPorCampo } from '../ui/erros';
import { iconeWhatsApp } from '../ui/IconeWhatsApp';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { LinhaDeDado, ListaDeDados } from '../ui/ListaDeDados';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { propsDeLink } from '../ui/propsDeLink';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { FolhaAlterarEmailDeAcesso } from './FolhaAlterarEmailDeAcesso';
import { FolhaDeAcoes } from './FolhaDeAcoes';
import { useCarregarDaFicha } from './cacheDaFicha';
import { chaveDoAluno } from './plano/cacheDosPlanos';
import { copiarOuFalhar } from '../ui/copiarOuFalhar';

/**
 * Acesso do aluno ao app. Sem conta: gera o convite (código de 10 letras e link, válidos por 7 dias; gerar outro
 * invalida o anterior) ou o treinador define e-mail e senha provisória. Com conta: "Definir nova senha" troca a senha
 * (e o e-mail de login, se mudou) e encerra as sessões do aluno. A senha provisória o aluno troca no primeiro login; ela
 * e o código do convite só aparecem nesta tela, uma vez. Desde 24/11 (`docs/planos/ficha-acesso-ao-app.md`) é uma
 * `ListaDeDados` (Situação, Convite, E-mail de acesso, Último login de `dominio/acessoAoApp`, Senha) com as
 * ações na coluna da direita, todas secundárias; o cabeçalho fica só com o título. Ações só com `ALUNO_CONVITE` e aluno
 * ativo e não anonimizado. Desde 25/11 (`docs/planos/ajustes-da-tarde-25-11.md`, D3): "Alterar e-mail" na linha do e-mail
 * (folha `FolhaAlterarEmailDeAcesso`). Desde 26/11 (`docs/planos/pausar-acesso-por-atraso.md`): um cartão e um selo para
 * o acesso desativado pela equipe (`MANUAL`, "Acesso desativado" neutro com ●) e o pausado por atraso (`ATRASO`, "Acesso
 * pausado" âmbar), com a data na nota e "Reativar acesso" na Situação; o ⋯ "Ações do acesso" no cabeçalho traz "Pausar
 * acesso até quitar" (`FINANCEIRO_ALTERAR`, desabilitado sem cobrança vencida) e "Desativar acesso" (perigo, com painel).
 * Quem vê o quê: `dominio/acessoAoApp.acoesDoAcesso`. Desativado, saem "Alterar e-mail" e a senha (a API os recusa);
 * pausado, ficam (o aluno continua entrando). Desde 30/11 (`docs/planos/inadimplencia.md`): no ⋯, "Nunca pausar
 * automaticamente este aluno" e o desfazer (`FINANCEIRO_ALTERAR`, `PUT /alunos/{id}/pausa-automatica`), e a linha "Pausa
 * automática: Nunca pausa automaticamente" quando a exceção vale; a cobrança vencida do "Pausar" vem das cobranças do aluno.
 * Desde 04/12 (D5 de `docs/planos/onboarding-otp-anamnese-04-12.md`): o aluno com e-mail ganha a conta sem senha e entra pelo
 * código do e-mail. Conta liberada mostra "Acesso liberado" com a forma de entrar na nota (`dominio/acessoAoApp.acessoPorEmail`)
 * e "Enviar acesso no WhatsApp" (mensagem pronta; sem telefone, desabilitado com o motivo, e "Copiar mensagem de acesso"); a
 * senha provisória e o convite viram contingência (o convite só para conta ainda sem senha). Sem conta, a nota
 * diz o caminho (e-mail do cadastro, convite ou senha provisória) e "Cadastrar e-mail"/"Corrigir e-mail" abre a ficha editando.
 * Desde 05/12: a senha volta para a linha Senha ("Definir senha provisória" sem senha, "Definir nova senha" com ela), o ⋯ fica
 * com a pausa e o desativar e some quando não sobra item (`acoesDoAcesso`, `temAcoesNoMenu`), e "Enviar acesso no WhatsApp" e
 * "Copiar mensagem" vão para o rodapé do cartão (`RodapeDeAcoes`). Desde 10/12 a linha Convite ("Gerar
 * convite", com o código e o link no destaque) vale também para a conta liberada ainda sem senha (`acoes.conviteNaLinha`; saiu do
 * ⋯, onde o treinador não achava o convite), e "Senha: não criada" diz na nota que ninguém criou senha. Desde 11/12
 * (`docs/planos/acesso-ao-app-rodape-11-12.md`): o rodapé é local (dica sem telefone com "cadastrar telefone" à esquerda ou em
 * cima, os botões lado a lado na mesma altura), "Copiada ✓" no botão e a hora do último login sem o mono. Desde 01/01/2027, "Convidar
 * pelo WhatsApp" na linha Convite (só com telefone válido): gera o convite e abre a conversa com a mensagem pronta (a do convite em
 * lote); quem envia é o treinador.
 */
export function CartaoAcesso({ aluno, aoAlterar, esticar }: {
  aluno: AlunoDetalhe; aoAlterar: (aluno: AlunoDetalhe) => void;
  /** Último cartão de uma coluna da ficha: cresce até a base da linha (09/12, sem faixa vazia embaixo das colunas). */
  esticar?: boolean;
}) {
  const { avisar } = useAviso();
  const { pode, pagamentosHabilitados, marca } = useSessao();
  const { cores, bordas, fatorTexto } = useTema();
  const { width } = useWindowDimensions();
  const [convite, setConvite] = useState<ConviteGerado | null>(null);
  const [gerando, setGerando] = useState<'gerar' | 'whatsapp' | null>(null);
  /** O que a confirmação de "gerar outro" vai fazer: só gerar, ou gerar e abrir o WhatsApp. */
  const [confirmar, setConfirmar] = useState<'gerar' | 'whatsapp' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [alterandoEmail, setAlterandoEmail] = useState(false);
  const [confirmarDesativar, setConfirmarDesativar] = useState(false);
  const [confirmarPausar, setConfirmarPausar] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mudando, setMudando] = useState<'desativar' | 'reativar' | 'pausar' | null>(null);
  const [definindo, setDefinindo] = useState(false);
  const [mudandoPausa, setMudandoPausa] = useState(false);
  const [definido, setDefinido] = useState<{ email: string; senha: string } | null>(null);
  const [larguraDoRodape, setLarguraDoRodape] = useState(0);
  const [larguraDoCopiar, setLarguraDoCopiar] = useState(0);
  const [copiada, setCopiada] = useState(false);
  // "Copiada ✓" no próprio botão por 2 s (11/12); copiar de novo recomeça a contagem.
  useEffect(() => {
    if (!copiada) return;
    const t = setTimeout(() => setCopiada(false), 2000);
    return () => clearTimeout(t);
  }, [copiada]);

  /** O convite fica também no aluno guardado: o cartão que remonta (outra aba, outro aluno) sabe que já há um e pede a confirmação. */
  const guardarConvite = (c: ConviteGerado) => {
    setConvite(c);
    // O guardado, e não o `aluno` de quando o pedido saiu: ele pode ter sido salvo no meio.
    aoAlterar({ ...(lerDaSessao<AlunoDetalhe>(chaveDoAluno(aluno.id)) ?? aluno), conviteExpiraEm: c.expiraEm });
  };
  const gerar = () => {
    setConfirmar(null);
    setGerando('gerar');
    setErro(null);
    gerarConvite(aluno.id).then(
      (c) => {
        setGerando(null);
        guardarConvite(c);
      },
      (e: unknown) => {
        setGerando(null);
        setErro(traduzirErroDoAcesso(e).mensagem);
      },
    );
  };
  // O toque que gera é o que abre a aba (a mesma do pagamento, que espera em branco pelo endereço): depois da resposta o navegador a
  // barraria. Barrada já no toque, nenhum convite é gerado e o que existe continua valendo.
  const convidarPeloWhatsApp = async () => {
    setConfirmar(null);
    setGerando('whatsapp');
    setErro(null);
    const buscar = async () => {
      const c = await gerarConvite(aluno.id);
      guardarConvite(c);
      const texto = mensagemDoConvite({ nome: aluno.nome, consultoria: marca?.nome, link: c.link, validade: validadeCurta(c.expiraEm) ?? dataHoraParaTela(c.expiraEm) });
      return { url: linkDoWhatsAppComTexto(aluno.telefone, texto) ?? '' };
    };
    try {
      const r = ehDesktop() ? ((await abrirLinkExterno((await buscar()).url)) ? 'aberta' : 'indisponivel')
        : await abrirEmOutraAba(buscar, { titulo: 'WhatsApp', texto: 'Gerando o convite...' });
      if (r === 'bloqueada') avisar('O navegador bloqueou a nova aba e nenhum convite foi gerado. Libere os pop-ups deste site ou use “Gerar convite”.', 'atencao');
      else if (r !== 'aberta') avisar('O convite foi gerado, mas não deu para abrir o WhatsApp. Copie o link abaixo.', 'perigo');
    } catch (e) {
      setErro(traduzirErroDoAcesso(e).mensagem);
    } finally {
      setGerando(null);
    }
  };

  const copiar = (texto: string, oque: string, aoCopiar?: () => void) => {
    copiarOuFalhar(texto).then(
      () => { avisar(`${oque} copiado.`, 'sucesso'); aoCopiar?.(); },
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  const abrirForm = () => {
    setDefinido(null);
    setConvite(null);
    setErro(null);
    setDefinindo(true);
  };

  // A cobrança vencida (alguma `vencida` nas cobranças do aluno) só para quem pode pausar; 403/503 ou falha somem: o
  // item fica habilitado e a API decide (409 `SEM_COBRANCA_VENCIDA`).
  const podeFinanceiro = pode('FINANCEIRO_ALTERAR');
  const pausarVisivel = pagamentosHabilitados && pode('FINANCEIRO_LER') && pode('ALUNO_LER');
  const consultaAtraso = podeFinanceiro && pausarVisivel && aluno.ativo && !aluno.anonimizado && aluno.temAcesso && !aluno.acessoDesativadoMotivo;
  const cobrancas = useCarregarDaFicha(consultaAtraso ? `cobrancas-do-aluno:${aluno.id}` : null, () => listarCobrancasDoAluno(aluno.id).catch(() => null)).dados;
  const emAtraso = cobrancas ? cobrancas.some((c) => c.vencida) : null;
  const motivo = motivoDoAcesso(aluno);
  const acoes = acoesDoAcesso(aluno, { convite: pode('ALUNO_CONVITE'), financeiro: podeFinanceiro, pausarVisivel }, emAtraso);

  // Desativar, pausar ou reativar: o destaque da senha ou do convite some (numa conta desativada ele enganaria).
  const mudarAcesso = (qual: 'desativar' | 'reativar' | 'pausar') => {
    if (mudando) return;
    setMudando(qual);
    setErro(null);
    const chamada = qual === 'desativar' ? desativarAcessoDoAluno(aluno.id)
      : qual === 'pausar' ? pausarAcessoDoAluno(aluno.id)
        : acoes.reativar === 'pausa' ? reativarAcessoPausadoDoAluno(aluno.id) : reativarAcessoDoAluno(aluno.id);
    chamada.then(
      (novo) => {
        setMudando(null);
        setConfirmarDesativar(false);
        setConfirmarPausar(false);
        setDefinido(null);
        setConvite(null);
        setDefinindo(false);
        aoAlterar(novo);
        avisar(qual === 'desativar' ? 'Acesso desativado. As sessões do aluno foram encerradas.'
          : qual === 'pausar' ? 'Acesso pausado até o aluno quitar as cobranças vencidas.' : 'Acesso reativado.', 'sucesso');
      },
      (e: unknown) => {
        setMudando(null);
        setConfirmarDesativar(false);
        setConfirmarPausar(false);
        // Financeiro fora do ar ao pausar: toast, sem erro inline e sem mexer no cartão.
        if (qual === 'pausar' && ehFinanceiroIndisponivel(e)) avisar(MENSAGEM_FINANCEIRO_INDISPONIVEL, 'perigo');
        else setErro(traduzirErroDoAcesso(e).mensagem);
      },
    );
  };

  // A exceção à pausa automática: sem painel (não tira nada do aluno), aviso padrão de sucesso ou erro.
  const alternarPausaAutomatica = (nunca: boolean) => {
    if (mudandoPausa) return;
    setMudandoPausa(true);
    definirPausaAutomatica(aluno.id, !nunca).then(
      (novo) => {
        setMudandoPausa(false);
        aoAlterar(novo);
        avisar(textosDaPausaAutomatica(nunca).sucesso, 'sucesso');
      },
      (e: unknown) => {
        setMudandoPausa(false);
        avisar(traduzirErroDoAcesso(e).mensagem ?? 'Algo deu errado. Tente de novo.', 'perigo');
      },
    );
  };

  // Inativo ou anonimizado: o acesso não muda daqui (reativar primeiro).
  const podeAgir = aluno.ativo && !aluno.anonimizado;
  // Acesso pelo e-mail (04/12, D5): conta liberada (sem desativar nem senha provisória pendente) é "Acesso liberado", com a forma
  // de entrar na nota; inativo, anonimizado, desativado, pausado e "Aguardando primeiro acesso" seguem o selo de sempre.
  const acesso = acessoPorEmail(aluno);
  const liberado = podeAgir && acesso.situacao === 'LIBERADO' && !aluno.aguardandoPrimeiroAcesso;
  const selo = liberado ? acesso.selo : seloDoAcesso(aluno);
  // Com o formulário aberto as ações das linhas saem (ele diz o que fazer); voltam ao salvar ou cancelar.
  const comAcoes = podeAgir && !definindo && pode('ALUNO_CONVITE');
  // Desativado pela equipe só cabe reativar (a API recusa senha, e-mail e convite); pausado por atraso, a conta segue.
  const naConta = comAcoes && aluno.temAcesso && motivo !== 'MANUAL';
  const notaDoMotivo = motivo && podeAgir ? notaDoAcessoDesativado(motivo, aluno.acessoDesativadoEm) : undefined;
  const pausaAutomatica = acoes.pausaAutomatica;
  // O ⋯ só com item (05/12): a senha saiu dele; o convite também (10/12, linha Convite).
  const comMenu = !definindo && temAcoesNoMenu(acoes);
  const validoAte = convite?.expiraEm ?? aluno.conviteExpiraEm ?? null;
  const comTelefone = temTelefoneValido(aluno.telefone);
  const conviteAnterior = !convite && !!aluno.conviteExpiraEm;
  const ultimo = ultimoLoginNaLinha(aluno.ultimoAcesso);
  const email = aluno.emailDeAcesso?.trim() || null;
  // "Enviar acesso no WhatsApp": a mensagem pronta do domínio (só nome, consultoria, e-mail de acesso e o link de entrar).
  const enviarAcesso = liberado && comAcoes && email;
  const mensagem = enviarAcesso
    ? mensagemDeAcessoNoWhatsApp({ nome: aluno.nome, consultoria: marca?.nome, email, comSenha: aluno.temSenhaDefinida === true }) : '';
  const linkWhatsApp = enviarAcesso ? linkDeAcessoNoWhatsApp(aluno.telefone, mensagem) : null;
  // Sem conta e sem desativação: o caminho é o e-mail do cadastro (ao salvar a ficha com um e-mail livre o acesso é liberado),
  // o convite ou a senha provisória. Com e-mail no cadastro e sem conta, ou ele é de outra conta, ou o aluno é de antes do
  // acesso pelo e-mail: o texto não afirma qual.
  const semConta = !aluno.temAcesso && !motivo && comAcoes && !convite;
  const notaSemConta = aluno.email
    ? 'O e-mail do cadastro pode já ser de outra conta. Corrija-o, gere um convite ou defina e-mail e senha.'
    : `${NOTA_SEM_ACESSO} Ou gere um convite ou defina e-mail e senha.`;
  const editarCadastro = semConta && pode('ALUNO_ALTERAR');
  const valorDaSenha = !aluno.temAcesso ? null : aluno.aguardandoPrimeiroAcesso ? 'provisória' : aluno.temSenhaDefinida === false ? 'não criada' : 'definida';
  // O mesmo recuo do `Cartao`: o fio do rodapé vai de borda a borda.
  const recuo = espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  const abrirWhatsApp = () => {
    if (!linkWhatsApp) return;
    Linking.openURL(linkWhatsApp).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  // Rodapé (11/12): numa linha (dica à esquerda, botões à direita) se couber; senão a dica em cima e os botões embaixo, na largura.
  const semTelefone = !linkWhatsApp;
  // Linha "App" (28/12): o que a API afirma sobre o app do aluno e, saindo do Android antigo, a mensagem pronta.
  const app = linhaDoApp(aluno.appDoAluno);
  const migracao = app?.migrar && podeAgir ? mensagemDeMigracao(aluno.nome, aluno.appDoAluno?.apkUrl) : null;
  const linkDaMigracao = migracao ? linkDoWhatsAppComTexto(aluno.telefone, migracao) : null;
  const enviarMigracao = () => {
    if (!migracao) return;
    if (!linkDaMigracao) return copiar(migracao, 'Texto');
    Linking.openURL(linkDaMigracao).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  const rodapeEmUmaLinha = larguraDoRodape >= (LARGURA_DOS_BOTOES + (semTelefone ? VAO_DO_RODAPE + LARGURA_MINIMA_DA_DICA : 0)) * fatorTexto;
  // "cadastrar telefone": a aba Ficha do aluno editando, com o foco no telefone (`?campo=telefone`, lido pelo `FormAluno`).
  const irAoTelefone = propsDeLink(`/treinador/alunos/${aluno.id}?aba=ficha&editar=1&campo=telefone`,
    () => router.setParams({ aba: 'ficha', editar: '1', campo: 'telefone' }));
  // Desabilitado, o motivo vai no `title` (dica do navegador). O `ui/DicaDoBotao` abre embaixo do botão e o `Cartao` (com
  // `overflow: hidden`) a cortaria aqui, na base do cartão; quem não usa o mouse tem a dica escrita ao lado ou acima.
  const dicaNoBotao = (no: unknown) => {
    const el = Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function' ? (no as HTMLElement) : null;
    if (!el) return;
    if (semTelefone) el.setAttribute('title', MOTIVO_SEM_TELEFONE_PARA_ENVIAR);
    else el.removeAttribute('title');
  };
  return (
    // Lista de dados (24/11): Situação, Convite (sem conta ou conta sem senha), E-mail de acesso, Último login e Senha, com as ações na
    // coluna da direita. O rótulo do bloco envolve o cartão inteiro: é por ele que o "Abrir acesso ao app" do Resumo chega.
    <View accessibilityLabel="Acesso ao app" style={esticar ? estilos.esticar : undefined}>
      <Cartao titulo="Acesso ao app" style={esticar ? estilos.esticar : undefined}
        acoes={comMenu ? <IconeBotao Icone={Ellipsis} moldura rotulo="Ações do acesso" aoTocar={() => setMenu(true)} /> : undefined}>
        <View style={estilos.bloco}>
          <ListaDeDados>
            {/* A data fica na nota: o selo tem as mesmas palavras do cabeçalho e da lista (26/11). */}
            <LinhaDeDado rotulo="Situação" valor={selo.texto} conteudo={<View style={estilos.selo}><Selo texto={selo.texto} tipo={selo.tipo} ponto={selo.ponto} /></View>}
              nota={semConta ? notaSemConta : liberado ? acesso.nota ?? undefined : notaDoMotivo}
              acoes={acoes.reativar && !definindo ? (
                <Botao rotulo="Reativar acesso" tipo="secundario" tamanho="pequeno" carregando={mudando === 'reativar'} aoTocar={() => mudarAcesso('reativar')} />
              ) : editarCadastro ? (
                <Botao rotulo={aluno.email ? 'Corrigir e-mail' : 'Cadastrar e-mail'} rotuloAcessivel={aluno.email ? 'Corrigir e-mail do cadastro' : 'Cadastrar e-mail do aluno'}
                  tipo="secundario" tamanho="pequeno" aoTocar={() => router.setParams({ editar: '1' })} />
              ) : undefined} />
            {!aluno.temAcesso || acoes.conviteNaLinha ? (
              <LinhaDeDado rotulo="Convite" valor={validoAte ? `Válido até ${dataHoraParaTela(validoAte)}` : null} numerico
                acoes={comAcoes ? (
                  <>
                    <Botao rotulo={convite || conviteAnterior ? 'Gerar outro convite' : 'Gerar convite'} tipo={comTelefone ? 'secundario' : 'acao'} tamanho="pequeno"
                      carregando={gerando === 'gerar'} desabilitado={gerando === 'whatsapp'} aoTocar={() => (convite || conviteAnterior ? setConfirmar('gerar') : gerar())} />
                    {comTelefone ? (
                      <Botao rotulo="Convidar pelo WhatsApp" tipo="acao" tamanho="pequeno" Icone={iconeWhatsApp(gerando !== 'gerar')} carregando={gerando === 'whatsapp'} desabilitado={gerando === 'gerar'}
                        aoTocar={() => (convite || conviteAnterior ? setConfirmar('whatsapp') : void convidarPeloWhatsApp())} />
                    ) : null}
                  </>
                ) : undefined} />
            ) : null}
            <LinhaDeDado rotulo="E-mail de acesso" valor={email}
              conteudo={email ? <EmailQueQuebraNoArroba email={email} /> : undefined}
              acoes={email || naConta ? (
                <>
                  {naConta ? (
                    <Botao rotulo="Alterar e-mail" rotuloAcessivel="Alterar e-mail de acesso" tipo="secundario" tamanho="pequeno"
                      aoTocar={() => { setDefinido(null); setErro(null); setAlterandoEmail(true); }} />
                  ) : null}
                  {email ? (
                    <View style={estilos.iconeNaLinha}>
                      <IconeBotao Icone={Copy} moldura compacto rotulo="Copiar e-mail de acesso" aoTocar={() => copiar(email, 'E-mail')} />
                    </View>
                  ) : null}
                </>
              ) : undefined} />
            {/* A hora na fonte do texto com algarismos tabulares (11/12), não no mono do `numerico`. */}
            <LinhaDeDado rotulo={ultimo.rotulo} valor={ultimo.texto} dica={ultimo.exata ?? undefined}
              conteudo={<Texto style={estilos.algarismosTabulares}>{ultimo.texto}</Texto>} />
            {app ? (
              <LinhaDeDado rotulo="App" valor={app.texto}
                acoes={migracao ? (
                  <Botao rotulo={linkDaMigracao ? 'Enviar no WhatsApp' : 'Copiar mensagem'}
                    rotuloAcessivel={linkDaMigracao ? 'Enviar no WhatsApp a mensagem para trocar de app' : 'Copiar a mensagem para trocar de app'}
                    tipo="secundario" tamanho="pequeno" aoTocar={enviarMigracao} />
                ) : undefined} />
            ) : null}
            {/* A exceção à pausa automática por atraso (o campo só vem a quem vê o financeiro); o desfazer fica no ⋯. */}
            {aluno.pausaAutomaticaNunca ? <LinhaDeDado rotulo="Pausa automática" valor={TEXTO_NUNCA_PAUSA} /> : null}
            {/* Os pontos são só desenho: o leitor de tela ouve se a senha é a do aluno ou a provisória. */}
            <LinhaDeDado rotulo="Senha" valor={valorDaSenha}
              conteudo={valorDaSenha === 'não criada' ? <Texto variante="suave" aria-hidden>Não criada</Texto> : <Texto aria-hidden>••••••</Texto>}
              nota={aluno.aguardandoPrimeiroAcesso ? 'Provisória: o aluno cria a dele no primeiro login.' : valorDaSenha === 'não criada' ? NOTA_DA_SENHA_NAO_CRIADA : undefined}
              acoes={acoes.senha && !definindo ? <Botao rotulo={ROTULO_DA_SENHA[acoes.senha]} tipo="secundario" tamanho="pequeno" aoTocar={abrirForm} /> : undefined} />
          </ListaDeDados>
          {definido ? (
            <View style={estilos.convite}>
              <Texto variante="suave">Passe ao aluno o e-mail e esta senha. Ela não aparece de novo.</Texto>
              <Destaque rotulo="E-mail de acesso" texto={definido.email} aoCopiar={() => copiar(definido.email, 'E-mail')} />
              <Destaque rotulo="Senha provisória" texto={definido.senha} aoCopiar={() => copiar(definido.senha, 'Senha')} grande />
            </View>
          ) : convite ? (
            <View style={estilos.convite}>
              <Texto variante="suave">
                Envie o link ou o código para o aluno. Válido até {dataHoraParaTela(convite.expiraEm)}. O código não
                aparece de novo depois que você sair desta tela.
              </Texto>
              <Destaque rotulo="Código" texto={convite.codigo} aoCopiar={() => copiar(convite.codigo, 'Código')} grande />
              <Destaque rotulo="Link" texto={convite.link} aoCopiar={() => copiar(convite.link, 'Link')} />
            </View>
          ) : null}
          {!podeAgir ? (
            <Texto variante="pequeno">
              {aluno.anonimizado ? 'Aluno anonimizado: o acesso não muda mais.' : 'Aluno inativo: reative pelo menu ⋯ do aluno, no topo da ficha, para mudar o acesso.'}
            </Texto>
          ) : null}
          {erro ? <MensagemErro texto={erro} /> : null}
          {definindo ? (
            <FormAcesso
              aluno={aluno}
              aoCancelar={() => setDefinindo(false)}
              aoSalvar={(novo, dados) => {
                setDefinindo(false);
                setDefinido(dados);
                aoAlterar(novo);
              }}
            />
          ) : null}
          {enviarAcesso ? (
            // Rodapé do cartão (05/12; arranjo de 11/12): fio de borda a borda. Pela largura do rodapé (na ficha do PC o cartão fica
            // numa coluna estreita): cabendo, uma linha com a dica (só sem telefone) à esquerda e os dois botões à direita, na mesma
            // altura; senão a dica em cima e os botões lado a lado embaixo, ocupando a largura.
            <View style={[estilos.rodape, { borderTopWidth: bordas.item, borderTopColor: cores.divisor, marginHorizontal: -recuo, paddingHorizontal: recuo }]}>
              <View onLayout={(e) => setLarguraDoRodape(e.nativeEvent.layout.width)} style={rodapeEmUmaLinha ? estilos.rodapeEmUmaLinha : estilos.rodapeEmDuasLinhas}>
                {semTelefone ? (
                  <Texto variante="pequeno" style={rodapeEmUmaLinha ? estilos.dicaAoLado : null}>
                    {pode('ALUNO_ALTERAR') ? (
                      <>
                        Sem telefone cadastrado: copie a mensagem ou{' '}
                        <Texto variante="pequeno" cor={cores.texto} accessibilityRole="link" style={estilos.linkDaDica} {...irAoTelefone}>cadastrar telefone</Texto>.
                      </>
                    ) : 'Sem telefone cadastrado: copie a mensagem.'}
                  </Texto>
                ) : null}
                <View style={rodapeEmUmaLinha ? estilos.botoesEmUmaLinha : estilos.botoesNaLargura}>
                  {/* A largura medida segura o botão enquanto ele diz "Copiada ✓" (o rótulo é mais curto). */}
                  <View onLayout={(e) => { if (!copiada) setLarguraDoCopiar(e.nativeEvent.layout.width); }}
                    style={copiada && larguraDoCopiar ? { width: larguraDoCopiar } : rodapeEmUmaLinha ? null : estilos.botaoNaLargura}>
                    <Botao rotulo={copiada ? 'Copiada ✓' : 'Copiar mensagem'} rotuloAcessivel="Copiar mensagem de acesso" tipo="secundario" Icone={copiada ? undefined : Copy}
                      cheio style={estilos.alturaCheia} aoTocar={() => copiar(mensagem, 'Mensagem', () => setCopiada(true))} />
                  </View>
                  <View style={rodapeEmUmaLinha ? null : estilos.botaoNaLargura}>
                    <Botao ref={dicaNoBotao} rotulo="Enviar acesso no WhatsApp" tipo="acao" Icone={iconeWhatsApp(!!linkWhatsApp)} desabilitado={!linkWhatsApp}
                      cheio style={estilos.alturaCheia} aoTocar={abrirWhatsApp} />
                  </View>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </Cartao>
      <PainelConfirmacao
        visivel={!!confirmar}
        titulo="Gerar outro convite?"
        mensagem={`O código e o link anteriores param de funcionar.${confirmar === 'whatsapp' ? ' O WhatsApp abre com a mensagem do convite novo.' : ''}`}
        rotuloConfirmar={confirmar === 'whatsapp' ? 'Gerar e abrir o WhatsApp' : 'Gerar outro'}
        aoConfirmar={() => (confirmar === 'whatsapp' ? void convidarPeloWhatsApp() : gerar())}
        aoCancelar={() => setConfirmar(null)}
      />
      {menu ? (
        <FolhaDeAcoes titulo="Ações do acesso" aoFechar={() => setMenu(false)} acoes={[
          !!acoes.pausar && {
            rotulo: 'Pausar acesso até quitar',
            detalhe: acoes.pausar.motivo ?? 'O aluno entra e vê só as cobranças em aberto até quitar as vencidas.',
            desabilitado: !!acoes.pausar.motivo,
            aoTocar: () => { setErro(null); setConfirmarPausar(true); },
          },
          !!pausaAutomatica && {
            ...textosDaPausaAutomatica(pausaAutomatica.nunca),
            desabilitado: mudandoPausa,
            aoTocar: () => alternarPausaAutomatica(pausaAutomatica.nunca),
          },
          acoes.desativar && {
            rotulo: 'Desativar acesso',
            detalhe: 'O aluno não entra mais. Nada é apagado.',
            perigo: true,
            aoTocar: () => { setErro(null); setConfirmarDesativar(true); },
          },
        ]} />
      ) : null}
      <PainelConfirmacao
        visivel={confirmarPausar}
        titulo="Pausar acesso até quitar?"
        mensagem="O aluno continua entrando, mas vê só as cobranças em aberto. O acesso volta sozinho quando ele quitar as vencidas, e você pode reativar antes."
        rotuloConfirmar="Pausar acesso"
        carregando={mudando === 'pausar'}
        aoConfirmar={() => mudarAcesso('pausar')}
        aoCancelar={() => { if (!mudando) setConfirmarPausar(false); }}
      />
      <PainelConfirmacao
        visivel={confirmarDesativar}
        titulo="Desativar acesso ao app?"
        mensagem="O aluno não consegue mais entrar e as sessões abertas são encerradas. Nada é apagado: planos, registros e cadastro continuam, e você pode reativar quando quiser."
        rotuloConfirmar="Desativar acesso"
        perigo
        carregando={mudando === 'desativar'}
        aoConfirmar={() => mudarAcesso('desativar')}
        aoCancelar={() => { if (!mudando) setConfirmarDesativar(false); }}
      />
      {alterandoEmail ? (
        <FolhaAlterarEmailDeAcesso aluno={aluno} aoFechar={() => setAlterandoEmail(false)}
          aoSalvar={({ aluno: novo, emailEnviado }) => {
            setAlterandoEmail(false);
            aoAlterar(novo);
            avisar(textoDoEmailAlterado(emailEnviado), emailEnviado ? 'sucesso' : 'atencao');
          }} />
      ) : null}
    </View>
  );
}

/** Os dois botões do rodapé lado a lado no texto padrão (453 medidos em 11/12, com o vão) e um respiro. */
const LARGURA_DOS_BOTOES = 460;
/** A dica sem telefone ao lado dos botões fica em até duas linhas a partir disto; mais estreita, ela sobe para cima deles. */
const LARGURA_MINIMA_DA_DICA = 200;
const VAO_DO_RODAPE = espaco(2);

/** E-mail de login e senha provisória. A senha fica só no estado desta tela (nunca em armazenamento). */
function FormAcesso({ aluno, aoCancelar, aoSalvar }: {
  aluno: AlunoDetalhe;
  aoCancelar: () => void;
  aoSalvar: (aluno: AlunoDetalhe, dados: { email: string; senha: string }) => void;
}) {
  const [email, setEmail] = useState(aluno.emailDeAcesso ?? aluno.email ?? '');
  const [senha, setSenha] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const salvar = () => {
    setConfirmar(false);
    setSalvando(true);
    setErro(null);
    const dados = { email: email.trim(), senha };
    definirAcessoDoAluno(aluno.id, dados).then(
      (novo) => {
        setSalvando(false);
        aoSalvar(novo, { email: novo.emailDeAcesso ?? dados.email, senha });
      },
      (e: unknown) => {
        setSalvando(false);
        const t = traduzirErroDoAcesso(e);
        // E-mail em uso fica só no campo; os outros campos vêm do `fieldErrors` (a senha pela `RegrasSenha`).
        setCampos({ ...errosPorCampo(e), ...t.campos });
        setErro(t.mensagem);
      },
    );
  };

  const enviar = () => {
    const locais: Record<string, string> = {};
    if (!email.trim()) locais.email = 'Informe o e-mail.';
    if (senha.length < 8) locais.senha = 'A senha precisa ter pelo menos 8 caracteres.';
    setCampos(locais);
    if (Object.keys(locais).length) return;
    // Quem já tem conta perde as sessões abertas: confirma antes.
    if (aluno.temAcesso) setConfirmar(true);
    else salvar();
  };

  return (
    <View style={estilos.form}>
      <Campo rotulo="E-mail de acesso" valor={email} aoMudar={setEmail} erro={campos.email} autoCapitalize="none"
        keyboardType="email-address" inputMode="email" autoComplete="off" maxLength={254} />
      <CampoSenha rotulo="Senha provisória" valor={senha} aoMudar={setSenha} erro={campos.senha} autoComplete="new-password"
        ajuda="No primeiro acesso o aluno troca esta senha pela dele." maxLength={72} />
      <LinhaDeAcoes>
        <Botao rotulo="Gerar senha" tipo="fantasma" aoTocar={() => setSenha(gerarSenhaProvisoria())} />
      </LinhaDeAcoes>
      {erro ? <MensagemErro texto={erro} /> : null}
      <LinhaDeAcoes alinhar="fim">
        <Botao rotulo="Cancelar" tipo="fantasma" aoTocar={aoCancelar} />
        <Botao rotulo="Salvar" aoTocar={enviar} carregando={salvando} />
      </LinhaDeAcoes>
      <PainelConfirmacao
        visivel={confirmar}
        titulo="Definir nova senha?"
        mensagem="As sessões abertas do aluno serão encerradas e ele vai precisar da senha nova."
        rotuloConfirmar="Definir senha"
        aoConfirmar={salvar}
        aoCancelar={() => setConfirmar(false)}
      />
    </View>
  );
}

/**
 * O e-mail de acesso no texto de sempre da lista; na web o "@domínio" é um bloco em linha, então a quebra, se precisar, cai antes
 * do @ (nunca "@g" / "mail.com"). Sem caractere invisível: a seleção à mão copia o endereço limpo.
 * shortcut: a coluna do valor tem de 120 a ~170 px com as ações ao lado; um nome ou domínio mais largo que isso ainda quebra
 * dentro dele (e no celular nativo quebra onde couber). Trocar por um mínimo de valor por linha na `ListaDeDados` se aparecer.
 */
function EmailQueQuebraNoArroba({ email }: { email: string }) {
  const arroba = email.lastIndexOf('@');
  if (arroba <= 0) return <Texto selectable>{email}</Texto>;
  return <Texto selectable>{email.slice(0, arroba)}<TextoNativo style={estilos.dominio}>{email.slice(arroba)}</TextoNativo></Texto>;
}

function Destaque({ rotulo, texto, aoCopiar, grande }: { rotulo: string; texto: string; aoCopiar: () => void; grande?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.destaque, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.textoDestaque}>
        <Texto variante="pequeno">{rotulo}</Texto>
        <Texto selectable style={grande ? estilos.codigo : estilos.link}>{texto}</Texto>
      </View>
      <Botao rotulo="Copiar" rotuloAcessivel={`Copiar ${rotulo.toLowerCase()}`} tipo="secundario" Icone={Copy} aoTocar={aoCopiar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  bloco: { gap: espaco(1.5) },
  // O desenho compacto (32) fica centrado no alvo de 44: -6 alinha a borda dele à do "Definir nova senha" e do "Reativar
  // acesso", sozinho ou depois do "Alterar e-mail" (26/11: antes só sozinho, e com o "Alterar e-mail" sobrava 6 px).
  iconeNaLinha: { marginRight: -espaco(0.75) },
  rodape: { paddingTop: espaco(2) },
  rodapeEmUmaLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', columnGap: VAO_DO_RODAPE },
  rodapeEmDuasLinhas: { rowGap: espaco(1.5) },
  dicaAoLado: { flex: 1, minWidth: 0 },
  linkDaDica: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
  botoesEmUmaLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexShrink: 0 },
  // Lado a lado na largura toda e na mesma altura (um rótulo que quebra em duas linhas puxa o outro junto).
  botoesNaLargura: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(1) },
  botaoNaLargura: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  alturaCheia: { flexGrow: 1 },
  algarismosTabulares: { fontVariant: ['tabular-nums'] },
  // Só na web (o react-native-web aceita): bloco em linha, quebra antes dele.
  dominio: Platform.OS === 'web' ? ({ display: 'inline-block' } as object) : {},
  // O selo não estica na largura do valor.
  selo: { flexDirection: 'row' },
  convite: { gap: espaco(1.5) },
  form: { gap: espaco(1.5) },
  destaque: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(1.5),
    flexWrap: 'wrap',
  },
  textoDestaque: { flex: 1, minWidth: 180, gap: 2 },
  codigo: { fontFamily: fontes.negrito, fontSize: 24, letterSpacing: 3 },
  link: { fontFamily: fontes.normal, fontSize: 14 },
});

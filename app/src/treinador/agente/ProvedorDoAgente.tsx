import { usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { aluno as buscarAluno, avaliarRespostaDoAgente, conversaDoAgente, criarConversaDoAgente, desfazerAlteracaoDoAgente, enviarAoAgente, identidadeDoAgente, pararAgente, saldoDoAgente } from '../../api/rotas';
import type { ConversaDoAgente, ForcaDoOver, PropostaDoPlano } from '../../api/tipos';
import {
  ALUNO_DESTA_TELA, alunoEmFoco, alunoFixado, assistenteVisivel, contextoDaRota, conversaRelida, falhaDoEnvio, modoDaConversa, pedidoChegou, pedidoDoEnvio, PRAZO_DO_SERVIDOR, respostaEmBranco,
  respostaPendente, saldoDepoisDaResposta, tipoDoPlano, trocaDaResposta, type AlunoDoContexto, type MensagemNaTela, type PedidoDoEnvio,
} from '../../dominio/agente';
import { FOLGA_DO_BALAO } from '../../dominio/balaoDoAgente';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { anunciar } from '../../ui/arrasteNaWeb';
import { useAviso } from '../../ui/Aviso';
import { esquecerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { FolgaDoBalao } from '../../ui/Flutuante';
import { useCarregar } from '../../ui/useCarregar';
import { buscarPlanoNaSessao, chaveDoAluno, chaveDoPlano, relerListas } from '../plano/cacheDosPlanos';
import { CHAVE_DA_IDENTIDADE, ContextoDoAgente, focarGatilho, focarNaConversa, idDoGrupo, useAgente, type Agente, type PassoDoComeco } from './agente';
import { CamadaDoAgente } from './CamadaDoAgente';
import { ColunaDoAgente, FolhaDoAgente } from './PainelDoAgente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';
import { relerRascunho } from './rascunhoNaTela';

const SEM_CONFIRMACAO = 'A conexão caiu antes da resposta. O pedido pode ter sido atendido: atualize a conversa antes de enviar de novo.';
const PAROU = 'Você parou de esperar. O pedido pode ter sido atendido: atualize a conversa antes de enviar de novo.';
const AINDA_RESPONDENDO = 'O pedido ainda está sendo atendido. Espere um pouco e atualize de novo.';
const comecarEspera = () => ({ controle: new AbortController(), saiuEm: Date.now() });
const podeEstarRespondendo = (espera: ReturnType<typeof comecarEspera> | null) => !!espera && Date.now() - espera.saiuEm < PRAZO_DO_SERVIDOR;

/**
 * O assistente nas telas do treinador, só com `agenteHabilitado` e `AGENTE_USAR`: sem isso, nem o contexto nem as consultas
 * existem. A conversa aberta mora só aqui, em memória (nada no aparelho; as anteriores vêm do servidor, em Conversas), e a `key` do usuário a apaga ao trocar de conta; sair
 * desmonta o layout inteiro.
 */
export function ProvedorDoAgente({ children }: { children: ReactNode }) {
  const { agenteHabilitado, pode, usuario } = useSessao();
  if (!assistenteVisivel(agenteHabilitado, pode)) return <>{children}</>;
  return <Provedor key={usuario?.id ?? ''}>{children}</Provedor>;
}

/** O aluno da tela aberta (a ficha ou o plano dele); só busca com o painel aberto. */
function useAlunoDaTela(aberto: boolean): AlunoDoContexto | null {
  const { pode } = useSessao();
  const rota = contextoDaRota(usePathname());
  const daRota = aberto && pode('ALUNO_LER') ? rota : null;
  const plano = daRota && 'planoId' in daRota ? daRota : null;
  // Separados de `plano`: o React Compiler lê `plano!.tipo` da função já no desenho, e fora de um plano ele é nulo.
  const tipo = plano?.tipo;
  const planoId = plano?.planoId;
  const detalhe = useCarregarDaSessao(tipo && planoId ? chaveDoPlano(tipo, planoId) : null, () => buscarPlanoNaSessao(tipo!, planoId!));
  const alunoId = daRota && 'alunoId' in daRota ? daRota.alunoId : planoId && detalhe.dados?.plano.id === planoId ? detalhe.dados.plano.alunoId : null;
  const ficha = useCarregarDaSessao(alunoId ? chaveDoAluno(alunoId) : null, () => buscarAluno(alunoId!));
  if (!alunoId) return null;
  return { id: alunoId, nome: ficha.dados?.id === alunoId ? ficha.dados.nome : ALUNO_DESTA_TELA };
}

function Provedor({ children }: { children: ReactNode }) {
  const { recarregarPerfil } = useSessao();
  const { avisar } = useAviso();
  const { width, height } = useWindowDimensions();
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const modo = modoDaConversa({ largura: width, altura: height }, preferencias?.expandida ?? false);
  const [aberto, setAberto] = useState(false);
  const [guia, setGuia] = useState(false);
  const [passo, setPasso] = useState<PassoDoComeco | null>(null);
  const [novidade, setNovidade] = useState<string | null>(null);
  const [conversa, setConversa] = useState<{ id: string; aluno: AlunoDoContexto | null } | null>(null);
  const [mensagens, setMensagens] = useState<MensagemNaTela[]>([]);
  const [rascunho, setRascunho] = useState('');
  const [enviando, setEnviando] = useState<string | null>(null);
  const [falha, setFalha] = useState<Agente['falha']>(null);
  const [relendo, setRelendo] = useState(false);
  // O aluno escolhido na busca de um pedido pronto: vale até o primeiro envio, quando passa a ser o da conversa.
  const [escolhido, setEscolhido] = useState<AlunoDoContexto | null>(null);
  const [dispensado, setDispensado] = useState<string | null>(null);
  const [desfazendo, setDesfazendo] = useState<string | null>(null);
  const [foraDoEditor, setForaDoEditor] = useState<ReadonlySet<string>>(new Set());
  const [combinadosGuardados, setCombinadosGuardados] = useState(0);
  const saldo = useCarregar(aberto ? 'agente-creditos' : null, () => saldoDoAgente());
  const identidade = useCarregarDaSessao(aberto ? CHAVE_DA_IDENTIDADE : null, () => identidadeDoAgente());
  // Nula = a da consultoria. A escolhida aqui vale só para a conversa aberta.
  const [forca, setForca] = useState<ForcaDoOver | null>(null);
  const daTela = useAlunoDaTela(aberto);
  const contexto = alunoEmFoco(conversa, daTela, escolhido, dispensado);
  // Um pedido por vez: dois envios no mesmo instante editariam o rascunho duas vezes.
  const ocupado = useRef(false);
  const espera = useRef<ReturnType<typeof comecarEspera> | null>(null);
  // `noAr`: o envio que está no servidor (é o que o Parar indica). `semResposta`: o último que não voltou, para repetir o mesmo id.
  const noAr = useRef<PedidoDoEnvio | null>(null);
  const semResposta = useRef<PedidoDoEnvio | null>(null);
  const [parando, setParando] = useState(false);
  const abertoAgora = useRef(aberto);
  useEffect(() => { abertoAgora.current = aberto; }, [aberto]);
  const conversaAgora = useRef<string | null>(null);
  useEffect(() => { conversaAgora.current = conversa?.id ?? null; }, [conversa?.id]);

  const abrir = () => {
    setNovidade(null);
    setAberto(true);
  };
  const fechar = () => {
    setAberto(false);
    setGuia(false);
    setPasso(null);
    focarGatilho();
  };
  const abrirGuia = () => {
    mudar({ guiaVisto: true });
    setGuia(true);
    abrir();
  };
  const voltar = () => {
    if (guia) {
      setGuia(false);
      focarNaConversa();
    } else if (passo) {
      setPasso(passo.pedido ? { grupo: passo.grupo } : null);
      focarNaConversa(idDoGrupo(passo.grupo));
    } else fechar();
  };
  const escolherAluno = (a: AlunoDoContexto) => {
    // Só na tela inicial: uma conversa já criada (envio que falhou) é do aluno dela, e outro pede outra.
    if (conversa && conversa.aluno?.id !== a.id) {
      setConversa(null);
      setFalha(null);
    }
    setEscolhido(a);
    setDispensado((id) => (id === a.id ? null : id));
  };
  /** Com a conversa fechada, o balão (ou o ícone) ganha o ponto e o leitor de tela ouve. */
  const avisarNoBalao = (texto: string) => {
    if (abertoAgora.current) return;
    setNovidade(texto);
    if (Platform.OS === 'web') anunciar(`Assistente: ${texto}`);
    else AccessibilityInfo.announceForAccessibility(`Assistente: ${texto}`);
  };

  const mostrarNoEditor = async (a: Pick<PropostaDoPlano, 'tipo' | 'alunoId' | 'desfeita' | 'novo'>, planoId: string) => {
    if (a.novo) {
      // O rascunho nasceu (ou foi arquivado, ao desfazer): quem muda são as listas de planos do aluno.
      if (a.desfeita) esquecerDaSessao(chaveDoPlano(tipoDoPlano(a), planoId));
      relerListas(a.alunoId);
      return;
    }
    // Falhar ao reler não desfaz nada: o editor segue com o que tinha e salvar cai no conflito de sempre.
    const ok = await relerRascunho(tipoDoPlano(a), planoId).catch(() => false);
    setForaDoEditor((s) => {
      const novo = new Set(s);
      if (ok) novo.delete(planoId); else novo.add(planoId);
      return novo;
    });
  };

  const desligado = () => {
    setAberto(false);
    avisar('O assistente está desligado no momento.', 'neutro');
    void recarregarPerfil();
  };

  /** `outro`: começa a conversa daquele aluno com o pedido (a oferta da conversa geral). */
  const enviar = async (texto: string, outro?: AlunoDoContexto) => {
    const pedido = texto.trim();
    if (!pedido || ocupado.current) return;
    ocupado.current = true;
    setEnviando(pedido);
    setRascunho((r) => (r.trim() === pedido ? '' : r));
    setFalha(null);
    setPasso(null);
    espera.current = comecarEspera();
    const { controle } = espera.current;
    if (outro) {
      setConversa(null);
      setMensagens([]);
      setForaDoEditor(new Set());
      setEscolhido(outro);
      setDispensado(null);
      setForca(null);
    }
    const atual = outro ? null : conversa;
    let id = atual?.id ?? null;
    const aluno = outro ?? (atual ? atual.aluno : alunoFixado(contexto));
    try {
      id ??= (await criarConversaDoAgente(aluno?.id ?? null, controle.signal)).id;
      setConversa({ id, aluno });
      const envio = pedidoDoEnvio(semResposta.current, id, pedido, novoUid);
      semResposta.current = envio;
      noAr.current = envio;
      const r = await enviarAoAgente(id, { texto: pedido, pedidoId: envio.pedidoId, ...(!outro && forca && { forca }) }, controle.signal);
      semResposta.current = null;
      setMensagens((m) => [...m, ...trocaDaResposta(pedido, r, aluno)]);
      if (saldo.dados) saldo.definir(saldoDepoisDaResposta(saldo.dados, r.creditos));
      else saldo.recarregar();
      avisarNoBalao('Resposta nova');
    } catch (e) {
      // O pedido volta ao campo: nada do que se escreveu se perde.
      setRascunho((r) => r || pedido);
      const f = falhaDoEnvio({ status: e instanceof ErroApi ? e.status : 0, codigo: codigoApi(e) }, textoDoErro(e));
      if (f.tipo === 'desligado') desligado();
      // Parou antes de existir a conversa: nada saiu, o texto voltou ao campo e pronto.
      else if (controle.signal.aborted && !id) setFalha(null);
      else {
        // Sem conversa criada o pedido nem saiu: dá para enviar de novo sem conferir nada.
        if (f.tipo === 'incerto' && id) setFalha({ incerto: true, pedido, mensagem: controle.signal.aborted ? PAROU : SEM_CONFIRMACAO });
        else setFalha({ incerto: false, pedido, mensagem: f.tipo === 'erro' ? f.mensagem : textoDoErro(e), repetir: f.tipo === 'incerto' || f.repetir, para: id ? undefined : outro });
        avisarNoBalao('Não consegui responder');
      }
      if (codigoApi(e)?.startsWith('CREDITOS_IA_')) saldo.recarregar();
    } finally {
      ocupado.current = false;
      noAr.current = null;
      setParando(false);
      setEnviando(null);
    }
  };

  /** O servidor para antes da próxima chamada e o envio volta como "Você parou"; sem ele saber, só resta parar de esperar. */
  const parar = async () => {
    const envio = noAr.current;
    // Ainda criando a conversa: nada chegou ao assistente.
    if (!envio) {
      espera.current?.controle.abort();
      return;
    }
    setParando(true);
    try {
      await pararAgente(envio.conversaId, envio.pedidoId);
      // Pedir de novo depois de parar é um pedido novo.
      semResposta.current = null;
    } catch {
      espera.current?.controle.abort();
    }
  };

  const avaliar: Agente['avaliar'] = async (mensagemId, corpo) => {
    try {
      await avaliarRespostaDoAgente(mensagemId, corpo);
      setMensagens((ms) => ms.map((m) => (m.id === mensagemId ? { ...m, ajudou: corpo.ajudou } : m)));
      return true;
    } catch (e) {
      avisar(`Não deu para enviar a avaliação. ${textoDoErro(e)}`, 'perigo');
      return false;
    }
  };

  const relerConversa = async () => {
    if (!conversa) return;
    setRelendo(true);
    try {
      const c = await conversaDoAgente(conversa.id);
      // Enquanto relia, a pessoa abriu outra conversa: esta resposta não cobre a que está na tela.
      if (conversaAgora.current !== conversa.id) return;
      const pedido = falha?.pedido ?? '';
      const chegou = pedidoChegou(c, pedido);
      if (chegou && respostaEmBranco(c.mensagens.at(-1)) && podeEstarRespondendo(espera.current)) {
        setFalha({ incerto: true, pedido, mensagem: AINDA_RESPONDENDO });
        return;
      }
      setMensagens((m) => conversaRelida(c, m));
      if (chegou) {
        semResposta.current = null;
        setRascunho((r) => (r.trim() === pedido ? '' : r));
      }
      setFalha(null);
      saldo.recarregar();
    } catch (e) {
      if (conversaAgora.current !== conversa.id) return;
      setFalha({ incerto: true, pedido: falha?.pedido ?? '', mensagem: `Não deu para atualizar a conversa. ${textoDoErro(e)}` });
    } finally {
      setRelendo(false);
    }
  };

  const novaConversa = () => {
    if (ocupado.current) return;
    semResposta.current = null;
    setConversa(null);
    setMensagens([]);
    setFalha(null);
    setForaDoEditor(new Set());
    setGuia(false);
    setPasso(null);
    setEscolhido(null);
    setDispensado(null);
    setForca(null);
  };

  const reabrirConversa = (c: ConversaDoAgente, aluno: AlunoDoContexto | null) => {
    if (ocupado.current) return;
    semResposta.current = null;
    const pendente = respostaPendente(c);
    const lidas = pendente ? c.mensagens.slice(0, -1) : c.mensagens;
    espera.current = pendente ? { controle: new AbortController(), saiuEm: Date.parse(c.mensagens.at(-1)!.criadoEm) } : null;
    setConversa({ id: c.id, aluno });
    setForca(c.forca);
    setMensagens(conversaRelida({ ...c, mensagens: lidas }, [], aluno));
    setFalha(pendente ? { incerto: true, pedido: lidas.at(-1)?.texto ?? '', mensagem: AINDA_RESPONDENDO } : null);
    setForaDoEditor(new Set());
    setGuia(false);
    setPasso(null);
    setEscolhido(null);
    setDispensado(null);
  };

  const tirarContexto = () => {
    if (!contexto) return;
    // O aluno da conversa não muda: tirá-lo é começar outra.
    if (conversa) novaConversa();
    setEscolhido(null);
    setDispensado(contexto.id);
  };

  const mudarProposta = (nova: PropostaDoPlano) => {
    setMensagens((ms) => ms.map((m) => (m.proposta?.id === nova.id ? { ...m, proposta: nova } : m)));
    if (nova.situacao === 'APLICADA' && nova.planoId) void mostrarNoEditor(nova, nova.planoId);
  };

  const resolverCombinado: Agente['resolverCombinado'] = (mensagemId, situacao) => {
    setMensagens((ms) => ms.map((m) => (m.id === mensagemId && m.combinado ? { ...m, combinado: { ...m.combinado, situacao } } : m)));
    if (situacao === 'GUARDADO') setCombinadosGuardados((n) => n + 1);
  };

  const desfazer = async (p: PropostaDoPlano) => {
    const id = p.alteracaoId;
    if (desfazendo || !id) return;
    setDesfazendo(id);
    const desfeita = () => mudarProposta({ ...p, desfeita: true });
    try {
      await desfazerAlteracaoDoAgente(id);
      desfeita();
      avisar('Alteração desfeita.', 'sucesso');
    } catch (e) {
      if (codigoApi(e) === 'ALTERACAO_JA_DESFEITA') desfeita();
      else if (codigoApi(e) === 'CONFLITO_EDICAO') avisar('Não deu para desfazer: o plano mudou depois desta alteração. Ajuste no editor.', 'atencao');
      else if (codigoApi(e) === 'AGENTE_INDISPONIVEL') desligado();
      else avisar(`Não deu para desfazer. ${textoDoErro(e)}`, 'perigo');
    } finally {
      setDesfazendo(null);
    }
  };

  const valor: Agente = {
    aberto, abrir, fechar, guia, abrirGuia, passo, irAoPasso: setPasso, voltar, escolherAluno, modo, novidade,
    mensagens, rascunho, escrever: setRascunho, enviando, enviar: (t, outro) => void enviar(t, outro), parar: () => void parar(), parando, avaliar, falha, relerConversa: () => void relerConversa(), relendo,
    contexto, tirarContexto, tirarApagaConversa: !!contexto && mensagens.length > 0, novaConversa,
    conversaId: conversa?.id ?? null, reabrirConversa, desligado,
    forca: forca ?? identidade.dados?.forca ?? null, escolherForca: setForca,
    saldo: saldo.dados, erroDoSaldo: saldo.erro, relerSaldo: saldo.recarregar,
    desfazendo, desfazer: (p) => void desfazer(p), mudarProposta, foraDoEditor, resolverCombinado, combinadosGuardados,
  };
  return (
    <ContextoDoAgente.Provider value={valor}>
      {children}
      {aberto && modo === 'folha' ? <FolhaDoAgente /> : null}
    </ContextoDoAgente.Provider>
  );
}

/**
 * Em volta do conteúdo, ao lado do menu: por cima dele ficam o balão e a conversa flutuante (`CamadaDoAgente`); expandida, a
 * conversa vira uma coluna à direita e a ficha ou o editor continuam inteiros ao lado. O conteúdo é sempre o primeiro filho:
 * abrir, fechar e esconder o balão não o remontam.
 */
export function AoLadoDoAgente({ children }: { children: ReactNode }) {
  const agente = useAgente();
  const { preferencias } = usePreferenciasDoBalao();
  if (!agente) return <>{children}</>;
  return (
    <View style={estilos.linha}>
      <View style={estilos.conteudo}>
        <FolgaDoBalao.Provider value={preferencias?.visivel ? FOLGA_DO_BALAO : 0}>{children}</FolgaDoBalao.Provider>
        <CamadaDoAgente />
      </View>
      {agente.aberto && agente.modo === 'coluna' ? <ColunaDoAgente /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flex: 1, flexDirection: 'row' },
  conteudo: { flex: 1, minWidth: 0 },
});

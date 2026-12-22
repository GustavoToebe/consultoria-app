import { usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { aluno as buscarAluno, apagarPreferenciaDoAgente, conversaDoAgente, criarConversaDoAgente, desfazerAlteracaoDoAgente, enviarAoAgente, saldoDoAgente } from '../../api/rotas';
import type { AlteracaoDoAgente } from '../../api/tipos';
import {
  assistenteVisivel, contextoDaRota, contextoDoPedido, conversaRelida, falhaDoEnvio, JANELA_DO_PAINEL_AO_LADO, pedidoChegou, saldoDepoisDaResposta,
  tipoDoPlano, tirarPedeConversaNova, trocaDaResposta, type AlunoDoContexto, type MensagemNaTela,
} from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { buscarPlanoNaSessao, chaveDoAluno, chaveDoPlano } from '../plano/cacheDosPlanos';
import { ContextoDoAgente, relerPreferencias, useAgente, type Agente } from './agente';
import { ColunaDoAgente, FolhaDoAgente } from './PainelDoAgente';
import { relerRascunho } from './rascunhoNaTela';

const SEM_CONFIRMACAO = 'A conexão caiu antes da resposta. O pedido pode ter sido atendido: atualize a conversa antes de enviar de novo.';

/**
 * O assistente nas telas do treinador, só com `agenteHabilitado` e `AGENTE_USAR`: sem isso, nem o contexto nem as consultas
 * existem. A conversa mora só aqui, em memória (nada no aparelho), e a `key` do usuário a apaga ao trocar de conta; sair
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
  return { id: alunoId, nome: ficha.dados?.id === alunoId ? ficha.dados.nome : 'Aluno desta tela' };
}

function Provedor({ children }: { children: ReactNode }) {
  const { recarregarPerfil } = useSessao();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const [aberto, setAberto] = useState(false);
  const [conversa, setConversa] = useState<{ id: string; aluno: AlunoDoContexto | null } | null>(null);
  const [mensagens, setMensagens] = useState<MensagemNaTela[]>([]);
  const [rascunho, setRascunho] = useState('');
  const [enviando, setEnviando] = useState<string | null>(null);
  const [falha, setFalha] = useState<Agente['falha']>(null);
  const [relendo, setRelendo] = useState(false);
  const [dispensado, setDispensado] = useState<string | null>(null);
  const [desfazendo, setDesfazendo] = useState<string | null>(null);
  const [publicadas, setPublicadas] = useState<ReadonlySet<string>>(new Set());
  const [foraDoEditor, setForaDoEditor] = useState<ReadonlySet<string>>(new Set());
  const saldo = useCarregar(aberto ? 'agente-creditos' : null, () => saldoDoAgente());
  const daTela = useAlunoDaTela(aberto);
  const contexto = contextoDoPedido(daTela, conversa?.aluno ?? null, dispensado);
  // Um pedido por vez: dois envios no mesmo instante editariam o rascunho duas vezes.
  const ocupado = useRef(false);
  const abertoAgora = useRef(aberto);
  useEffect(() => { abertoAgora.current = aberto; }, [aberto]);

  const mostrarNoEditor = async (alteracoes: readonly AlteracaoDoAgente[]) => {
    for (const a of alteracoes) {
      // Falhar ao reler não desfaz nada: o editor segue com o que tinha e salvar cai no conflito de sempre.
      const ok = await relerRascunho(tipoDoPlano(a), a.planoId).catch(() => false);
      setForaDoEditor((s) => {
        const novo = new Set(s);
        if (ok) novo.delete(a.planoId); else novo.add(a.planoId);
        return novo;
      });
    }
  };

  const desligado = () => {
    setAberto(false);
    avisar('O assistente está desligado no momento.', 'neutro');
    void recarregarPerfil();
  };

  const enviar = async (texto: string) => {
    const pedido = texto.trim();
    if (!pedido || ocupado.current) return;
    ocupado.current = true;
    setEnviando(pedido);
    setRascunho('');
    setFalha(null);
    let id = conversa?.id ?? null;
    const alunoId = contexto?.id ?? null;
    try {
      id ??= (await criarConversaDoAgente(alunoId)).id;
      const atual = { id, aluno: contexto ?? conversa?.aluno ?? null };
      setConversa(atual);
      const r = await enviarAoAgente(id, { texto: pedido, alunoContextoId: alunoId });
      setMensagens((m) => [...m, ...trocaDaResposta(pedido, r)]);
      if (saldo.dados) saldo.definir(saldoDepoisDaResposta(saldo.dados, r.creditos));
      else saldo.recarregar();
      if (r.preferenciaSalva) relerPreferencias();
      if (!abertoAgora.current) avisar('O assistente respondeu.', 'neutro', { rotulo: 'Ver resposta', aoTocar: () => setAberto(true) });
      void mostrarNoEditor(r.alteracoes);
    } catch (e) {
      // O pedido volta ao campo: nada do que se escreveu se perde.
      setRascunho((r) => r || pedido);
      const f = falhaDoEnvio({ status: e instanceof ErroApi ? e.status : 0, codigo: codigoApi(e) }, textoDoErro(e));
      if (f.tipo === 'desligado') desligado();
      // Sem conversa criada o pedido nem saiu: dá para enviar de novo sem conferir nada.
      else setFalha(f.tipo === 'incerto' && id ? { incerto: true, mensagem: SEM_CONFIRMACAO } : { incerto: false, mensagem: f.tipo === 'erro' ? f.mensagem : textoDoErro(e) });
      if (codigoApi(e) === 'CREDITOS_IA_ESGOTADOS') saldo.recarregar();
    } finally {
      ocupado.current = false;
      setEnviando(null);
    }
  };

  const relerConversa = async () => {
    if (!conversa) return;
    setRelendo(true);
    try {
      const c = await conversaDoAgente(conversa.id);
      setMensagens((m) => conversaRelida(c, m));
      if (pedidoChegou(c, rascunho)) setRascunho('');
      setFalha(null);
      saldo.recarregar();
      const ultima = c.mensagens.at(-1);
      if (ultima) void mostrarNoEditor(ultima.alteracoes);
    } catch (e) {
      setFalha({ incerto: true, mensagem: `Não deu para atualizar a conversa. ${textoDoErro(e)}` });
    } finally {
      setRelendo(false);
    }
  };

  const novaConversa = () => {
    if (ocupado.current) return;
    setConversa(null);
    setMensagens([]);
    setFalha(null);
    setForaDoEditor(new Set());
    setDispensado(null);
  };

  const tirarContexto = () => {
    if (!contexto) return;
    if (tirarPedeConversaNova(contexto.id, conversa?.aluno ?? null)) novaConversa();
    setDispensado(contexto.id);
  };

  const trocarAlteracao = (nova: AlteracaoDoAgente) =>
    setMensagens((ms) => ms.map((m) => ({ ...m, alteracoes: m.alteracoes.map((a) => (a.id === nova.id ? nova : a)) })));

  const desfazer = async (a: AlteracaoDoAgente) => {
    if (desfazendo) return;
    setDesfazendo(a.id);
    try {
      trocarAlteracao(await desfazerAlteracaoDoAgente(a.id));
      await mostrarNoEditor([a]);
      avisar('Alteração desfeita.', 'sucesso');
    } catch (e) {
      if (codigoApi(e) === 'ALTERACAO_JA_DESFEITA') trocarAlteracao({ ...a, desfeita: true });
      else if (codigoApi(e) === 'CONFLITO_EDICAO') avisar('Não deu para desfazer: o plano mudou depois desta alteração. Ajuste no editor.', 'atencao');
      else if (codigoApi(e) === 'AGENTE_INDISPONIVEL') desligado();
      else avisar(`Não deu para desfazer. ${textoDoErro(e)}`, 'perigo');
    } finally {
      setDesfazendo(null);
    }
  };

  const esquecerPreferencia = async (mensagemId: string, preferenciaId: string) => {
    try {
      await apagarPreferenciaDoAgente(preferenciaId);
    } catch (e) {
      // 404: alguém já a apagou nas Configurações, que é o que se queria.
      if (!(e instanceof ErroApi && e.status === 404)) {
        avisar(`Não deu para desfazer. ${textoDoErro(e)}`, 'perigo');
        return;
      }
    }
    relerPreferencias();
    setMensagens((ms) => ms.map((m) => (m.id === mensagemId && m.preferencia ? { ...m, preferencia: { ...m.preferencia, desfeita: true } } : m)));
  };

  const valor: Agente = {
    aberto, abrir: () => setAberto(true), fechar: () => setAberto(false),
    mensagens, rascunho, escrever: setRascunho, enviando, enviar: (t) => void enviar(t), falha, relerConversa: () => void relerConversa(), relendo,
    contexto, tirarContexto, tirarApagaConversa: !!contexto && mensagens.length > 0 && tirarPedeConversaNova(contexto.id, conversa?.aluno ?? null), novaConversa,
    saldo: saldo.dados, erroDoSaldo: saldo.erro, relerSaldo: saldo.recarregar,
    desfazendo, desfazer: (a) => void desfazer(a), esquecerPreferencia: (m, p) => void esquecerPreferencia(m, p), foraDoEditor, publicadas,
    marcarPublicado: (planoId) => setPublicadas(new Set([...publicadas, ...mensagens.flatMap((m) => m.alteracoes).filter((a) => a.planoId === planoId).map((a) => a.id)])),
  };
  return (
    <ContextoDoAgente.Provider value={valor}>
      {children}
      {aberto && width < JANELA_DO_PAINEL_AO_LADO ? <FolhaDoAgente /> : null}
    </ContextoDoAgente.Provider>
  );
}

/**
 * Em volta do conteúdo, ao lado do menu: com janela a partir de 1280 px a conversa fica numa coluna à direita e a ficha ou o
 * editor continuam inteiros ao lado. O conteúdo é sempre o primeiro filho: abrir e fechar a coluna não o remonta.
 */
export function AoLadoDoAgente({ children }: { children: ReactNode }) {
  const agente = useAgente();
  const { width } = useWindowDimensions();
  if (!agente) return <>{children}</>;
  return (
    <View style={estilos.linha}>
      <View style={estilos.conteudo}>{children}</View>
      {agente.aberto && width >= JANELA_DO_PAINEL_AO_LADO ? <ColunaDoAgente /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flex: 1, flexDirection: 'row' },
  conteudo: { flex: 1, minWidth: 0 },
});

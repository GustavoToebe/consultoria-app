import { useEffect, useRef, useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { conversaDoWhatsApp, marcarConversaLida, mensagensDaConversa, reenviarMensagemDoWhatsApp, vincularConversa } from '../../api/rotas';
import type { ConversaResumo, MensagemDaConversa } from '../../api/tipos';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { type EnvioNoAparelho, juntarMensagens, linhasDaConversa } from '../../dominio/mensagens';
import { novoUid } from '../../dominio/uid';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useContadorDeConversas } from './contador';
import { enviarNaFila, guardarRascunho, useEnvios, useRascunho } from './envios';
import type { FimDaVoz } from './gravacoes';
import { usePeriodico } from './usePeriodico';

/** A conversa aberta pergunta só o que mudou (`?depois=`), com a tela à vista. */
const INTERVALO = 5_000;

/**
 * Uma conversa aberta: mensagens, envio, rascunho e leitura. Quem usa monta com `key` no id da conversa. `aoMudar` leva à lista
 * o que esta tela já sabe (lida, prévia nova).
 */
export function useConversa(inicial: ConversaResumo, aoMudar: (c: ConversaResumo) => void) {
  const { id } = inicial;
  const { atualizar: atualizarContador } = useContadorDeConversas();
  const [conversa, setConversa] = useState(inicial);
  const [pagina, setPagina] = useState<{ mensagens: MensagemDaConversa[]; antes: string | null } | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [antigas, setAntigas] = useState<'parada' | 'buscando' | 'falhou'>('parada');
  const [novas, setNovas] = useState(0);
  const [agora, setAgora] = useState(() => Date.now());
  const [recusa, setRecusa] = useState<string | null>(null);
  const rascunho = useRascunho(id);
  const envios = useEnvios(id);
  /** O `sincronizadoAte` da última resposta; nulo = ainda não abriu. */
  const marca = useRef<string | null>(null);
  const buscando = useRef(false);
  const viva = useRef(true);
  const noFim = useRef(true);
  /** A mensagem mais nova já vista na tela e todas as que já vieram: só conta como nova a que não veio e não é mais velha. */
  const ultima = useRef(0);
  const vindas = useRef(new Set<string>());

  const receber = (c: ConversaResumo) => {
    setConversa(c);
    aoMudar(c);
  };
  const marcarLida = async (c: ConversaResumo) => {
    await marcarConversaLida(id, true);
    receber({ ...c, naoLidas: 0 });
    atualizarContador();
  };

  const consultar = async () => {
    if (buscando.current) return;
    buscando.current = true;
    try {
      const desde = marca.current;
      const r = await mensagensDaConversa(id, desde ? { depois: desde } : {});
      // A resposta livre e as não lidas não vêm com as mensagens: relê a conversa quando alguma coisa mudou.
      const c = !desde || r.mensagens.length ? await conversaDoWhatsApp(id) : null;
      if (!viva.current) return;
      marca.current = r.sincronizadoAte;
      const depois = r.mensagens.filter((m) => !vindas.current.has(m.id) && Date.parse(m.enviadaEm) >= ultima.current);
      for (const m of r.mensagens) vindas.current.add(m.id);
      for (const m of depois) ultima.current = Math.max(ultima.current, Date.parse(m.enviadaEm));
      if (desde && !noFim.current) setNovas((n) => n + depois.filter((m) => m.origem === 'CONTATO' && m.tipo !== 'REACAO').length);
      setPagina((p) => (p ? { ...p, mensagens: juntarMensagens(p.mensagens, r.mensagens, p.antes !== null) } : { mensagens: r.mensagens, antes: r.antes }));
      setErro(null);
      if (!c) return;
      receber(c);
      if (c.naoLidas && noFim.current) await marcarLida(c).catch(() => undefined);
    } catch (e) {
      if (viva.current) setErro(e);
    } finally {
      buscando.current = false;
    }
  };
  usePeriodico(INTERVALO, () => { setAgora(Date.now()); void consultar(); }, true);

  useEffect(() => {
    viva.current = true;
    return () => { viva.current = false; };
  }, []);

  const carregarAntigas = async () => {
    if (!pagina?.antes || antigas === 'buscando') return;
    setAntigas('buscando');
    try {
      const r = await mensagensDaConversa(id, { antes: pagina.antes });
      setPagina((p) => p && { mensagens: juntarMensagens(p.mensagens, r.mensagens), antes: r.antes });
      setAntigas('parada');
    } catch {
      setAntigas('falhou');
    }
  };

  /** O relógio do servidor manda: a caixa de escrever vira o aviso das 24 horas na hora. */
  const conferirJanela = (e: unknown) => {
    if (codigoApi(e) !== 'WHATSAPP_FORA_DA_JANELA') return;
    const vencida = Date.now();
    setAgora(vencida);
    setConversa((c) => ({ ...c, respostaLivreAte: c.respostaLivreAte && new Date(vencida).toISOString() }));
  };
  const recusar = (e: unknown) => {
    setRecusa(textoDoErro(e));
    conferirJanela(e);
  };
  const receberEnviada = (m: MensagemDaConversa) => setPagina((p) => p && { ...p, mensagens: juntarMensagens(p.mensagens, [m]) });
  const despachar = (envio: EnvioNoAparelho) => {
    setRecusa(null);
    enviarNaFila(id, envio, (fim) => {
      if ('mensagem' in fim) receberEnviada(fim.mensagem);
      else if (viva.current) recusar(fim.recusa);
    });
  };

  return {
    conversa,
    pagina,
    linhas: linhasDaConversa(pagina?.mensagens ?? [], envios, hojeEmBrasilia(new Date(agora))),
    erro,
    /** O servidor não mostra mais esta conversa a quem está lendo. */
    indisponivel: erro instanceof ErroApi && (erro.status === 403 || erro.status === 404),
    tentarAbrir: () => { setErro(null); void consultar(); },
    haAntigas: !!pagina?.antes,
    antigas,
    carregarAntigas: () => void carregarAntigas(),
    novas,
    agora,
    aoRolar: (fim: boolean) => {
      if (fim === noFim.current) return;
      noFim.current = fim;
      if (!fim) return;
      setNovas(0);
      if (conversa.naoLidas) marcarLida(conversa).catch(() => undefined);
    },
    rascunho,
    recusa,
    vincular: async (inscricaoId: string) => receber(await vincularConversa(id, inscricaoId)),
    reler: () => conversaDoWhatsApp(id).then(receber, () => undefined),
    /** O modelo já saiu pela API: entra na conversa sem esperar a próxima consulta. */
    aoEnviarModelo: receberEnviada,
    /** O fim do envio da mensagem de voz: o erro já aparece no painel dela. */
    aoTerminarVoz: (fim: FimDaVoz) => { if ('mensagem' in fim) receberEnviada(fim.mensagem); else conferirJanela(fim.recusa); },
    escrever: (texto: string) => { guardarRascunho(id, texto); setRecusa(null); },
    enviar: () => {
      const texto = rascunho.trim();
      if (!texto) return;
      guardarRascunho(id, '');
      despachar({ idDoAparelho: novoUid(), texto, criadoEm: new Date().toISOString(), falhou: false });
    },
    /** O que não saiu do aparelho repete o envio com o mesmo id; o que o WhatsApp recusou, o servidor tenta de novo. */
    tentarDeNovo: (m: MensagemDaConversa, noAparelho: boolean) => {
      if (noAparelho) {
        despachar({ idDoAparelho: m.id, texto: m.texto ?? '', criadoEm: new Date().toISOString(), falhou: false });
        return;
      }
      setRecusa(null);
      reenviarMensagemDoWhatsApp(id, m.id).then(receberEnviada, recusar);
    },
  };
}

export type ConversaNaTela = ReturnType<typeof useConversa>;

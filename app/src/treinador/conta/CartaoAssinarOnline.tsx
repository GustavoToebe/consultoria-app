import { router, usePathname, type Href } from 'expo-router';
import { QrCode, RefreshCw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import { assinar, planosAssinaveis, type CobrancaDaAssinatura, type PlanoAssinavel } from '../../api/assinatura';
import { lerDetalhesAsaasMinhaConta } from '../../api/minhaContaAsaas';
import type { CobrancaDaConta, MinhaConta } from '../../api/tipos';
import {
  acessoAoAssinar, erroDaAssinatura, erroDoDocumento, limitesDoPlano, manterTentativa, mascaraDoDocumento, nomeDaFuncionalidade,
  pedidoDeAssinatura, precoDoPlano, tentativaPara, type ErroDaAssinatura, type Tentativa,
} from '../../dominio/assinatura';
import { plataformaDoApp } from '../../dominio/financeiro';
import { dataParaTela, moedaParaTela, SEM_DADO } from '../../dominio/formatos';
import { competenciaParaTela } from '../../dominio/minhaConta';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaPagamentoCentralAsaas } from './FolhaPagamentoCentralAsaas';
import { BotaoPagarLinkExterno } from './BotaoPagarLinkExterno';

/** A cobrança que a tela oferece pagar: a que a assinatura acabou de gerar ou a que já estava em aberto. */
interface APagar {
  cobranca: CobrancaDaConta;
  descricao: string;
  origem: 'gerada' | 'pendente';
}

/** A resposta do `POST` não traz competência: a folha mostra a descrição que veio da API no lugar dela. */
function cobrancaDaResposta(r: CobrancaDaAssinatura): CobrancaDaConta {
  return {
    id: r.cobrancaId, competenciaInicio: r.vencimento, competenciaFim: r.vencimento, vencimento: r.vencimento, valor: r.valor,
    situacao: 'ABERTA', vencida: false, pagoEm: null,
  };
}

/**
 * "Escolha um plano" da seção Sua assinatura (teste em andamento, teste encerrado ou consultoria sem contratação): os planos da
 * Central (`GET /minha-conta/planos`), o aceite dos termos e "Assinar e pagar", que cria a assinatura e a primeira cobrança e
 * abre o pagamento pelos fluxos que a Minha conta já tem (Pix no app com o Asaas; senão a página de pagamento). O CPF/CNPJ só
 * aparece quando a API pede. A chave de idempotência vive numa ref e só é reusada quando o servidor não respondeu.
 */
export function CartaoAssinarOnline({ conta, recarregarConta }: { conta: MinhaConta | null; recarregarConta: () => void }) {
  const { perfilEquipe, suporte, pagarNoIos, pagarNoAndroid, overtrainingPayHabilitado, recarregarPerfil } = useSessao();
  const acesso = acessoAoAssinar({
    administrador: perfilEquipe?.acessoTotal === true, suporte: !!suporte, plataforma: plataformaDoApp(Platform.OS),
    chaves: { pagarNoIos, pagarNoAndroid },
  });
  if (!acesso.pode) {
    return (
      <Cartao titulo="Escolha um plano">
        <Texto variante="suave">{acesso.motivo}</Texto>
      </Cartao>
    );
  }
  const transparente = conta !== null && lerDetalhesAsaasMinhaConta(conta).suportaCheckoutTransparente && overtrainingPayHabilitado;
  return <FormularioDaAssinatura conta={conta} transparente={transparente} recarregarConta={recarregarConta} recarregarPerfil={recarregarPerfil} />;
}

function FormularioDaAssinatura({ conta, transparente, recarregarConta, recarregarPerfil }: {
  conta: MinhaConta | null; transparente: boolean; recarregarConta: () => void; recarregarPerfil: () => Promise<void>;
}) {
  const planos = useCarregar('minha-conta-planos', () => planosAssinaveis());
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [aceite, setAceite] = useState(false);
  const [pedirDocumento, setPedirDocumento] = useState(false);
  const [documento, setDocumento] = useState(conta?.cliente.documento ? mascaraDoDocumento(conta.cliente.documento) : '');
  const [erros, setErros] = useState<{ plano?: string; aceite?: string; documento?: string }>({});
  const [erroDoEnvio, setErroDoEnvio] = useState<ErroDaAssinatura | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aPagar, setAPagar] = useState<APagar | null>(null);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [pago, setPago] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const tentativa = useRef<Tentativa | null>(null);
  const trava = useRef(false);
  const refPlano = useRef<{ focus: () => void } | null>(null);
  const refDocumento = useRef<TextInput>(null);
  const caminho = usePathname();

  if (planos.carregando && !planos.dados) return <Cartao titulo="Escolha um plano"><Esqueleto /></Cartao>;
  if (planos.erro && !planos.dados) {
    const textoDoErroDosPlanos = erroDaAssinatura(planos.erro);
    return (
      <Cartao titulo="Escolha um plano">
        <MensagemErro texto={textoDoErroDosPlanos.tipo === 'geral' ? textoDoErro(planos.erro) : textoDoErroDosPlanos.texto}
          erro={planos.erro} tentarDeNovo={planos.recarregar} />
      </Cartao>
    );
  }
  const lista: PlanoAssinavel[] = planos.dados ?? [];
  if (lista.length === 0) {
    return (
      <Cartao titulo="Escolha um plano">
        <Vazio titulo="Nenhum plano disponível agora" texto="Os planos para assinar não estão disponíveis no momento. Tente de novo mais tarde ou fale com o suporte."
          acao={{ rotulo: 'Tentar de novo', aoTocar: planos.recarregar }} nivel={3} />
      </Cartao>
    );
  }
  // Um plano só já vem escolhido; o escolhido que saiu da lista (recarregada) deixa de valer.
  const plano = lista.find((p) => p.codigo === escolhido) ?? (lista.length === 1 ? lista[0] : null);

  const abrirPagamento = (alvo: APagar) => {
    setAPagar(alvo);
    if (transparente) setFolhaAberta(true);
  };

  const pagarPendente = () => {
    const aberta = conta?.cobrancas.find((c) => c.situacao === 'ABERTA');
    if (aberta) abrirPagamento({ cobranca: aberta, descricao: competenciaParaTela(aberta.competenciaInicio, aberta.competenciaFim), origem: 'pendente' });
    else router.push(`${caminho}?aba=faturas` as Href);
  };

  const enviar = async () => {
    if (trava.current) return;
    const locais: typeof erros = {};
    if (!plano) locais.plano = 'Escolha um plano para assinar.';
    if (!aceite) locais.aceite = 'Para assinar, aceite os termos de uso.';
    const doc = pedirDocumento ? erroDoDocumento(documento) : null;
    if (doc) locais.documento = doc;
    setErros(locais);
    setErroDoEnvio(null);
    if (!plano || Object.keys(locais).length > 0) {
      if (locais.plano) refPlano.current?.focus();
      else if (locais.documento) refDocumento.current?.focus();
      return;
    }
    const pedido = pedidoDeAssinatura(plano.codigo, pedirDocumento ? documento : null);
    const atual = tentativaPara(tentativa.current, pedido, novoUid);
    tentativa.current = atual;
    trava.current = true;
    setEnviando(true);
    try {
      const cobranca = await assinar(pedido, atual.chave);
      tentativa.current = null;
      recarregarConta();
      abrirPagamento({ cobranca: cobrancaDaResposta(cobranca), descricao: cobranca.descricao, origem: 'gerada' });
    } catch (e) {
      if (!manterTentativa(e)) tentativa.current = null;
      const erro = erroDaAssinatura(e);
      if (erro.tipo === 'documento') {
        setPedirDocumento(true);
        setErros({ documento: erro.texto });
        refDocumento.current?.focus();
      } else {
        setErroDoEnvio(erro);
        if (erro.tipo === 'planos') planos.recarregar();
        if (erro.tipo === 'conta' || erro.tipo === 'pendente') {
          recarregarConta();
          void recarregarPerfil().catch(() => undefined);
        }
      }
    } finally {
      trava.current = false;
      setEnviando(false);
    }
  };

  const aoConfirmarPagamento = () => {
    setPago(true);
    recarregarConta();
    // Sem o `bloqueio` no `/eu`, o layout volta ao app inteiro (e avisa); com ele ainda, fica o "Verificar meu acesso".
    void recarregarPerfil().catch(() => undefined);
  };

  const verificarAcesso = () => {
    setVerificando(true);
    recarregarPerfil().catch(() => undefined).finally(() => setVerificando(false));
  };

  const folha = (
    <FolhaPagamentoCentralAsaas
      cobranca={folhaAberta && aPagar ? aPagar.cobranca : null}
      descricao={aPagar?.descricao}
      documentoPadrao={conta?.cliente.documento ?? (pedirDocumento ? documento : null)}
      aoFechar={() => setFolhaAberta(false)}
      aoConfirmarPagamento={aoConfirmarPagamento}
    />
  );

  if (aPagar) {
    return (
      <>
        <BlocoDoPagamento alvo={aPagar} transparente={transparente} pago={pago} verificando={verificando}
          aoPagarNoApp={() => setFolhaAberta(true)} aoVerificar={verificarAcesso} />
        {folha}
      </>
    );
  }

  return (
    <Cartao titulo="Escolha um plano" descricao="Cobrança mensal. Depois de assinar, você paga por Pix ou cartão.">
      <View style={estilos.formulario}>
        <View style={estilos.grupo}>
          <EscolhaEmCartoes ref={refPlano} rotulo="Plano" valor={plano?.codigo ?? null}
            aoMudar={(v) => { setEscolhido(v); if (erros.plano) setErros((atual) => ({ ...atual, plano: undefined })); }}
            opcoes={lista.map((p) => ({
              valor: p.codigo,
              titulo: p.nome,
              descricao: `${precoDoPlano(p)}\n${limitesDoPlano(p)}`,
              conteudo: p.funcionalidades.length > 0 ? <Funcionalidades nomes={p.funcionalidades.map(nomeDaFuncionalidade)} /> : undefined,
            }))} />
          {erros.plano ? <MensagemDeErro erro={erros.plano} /> : null}
        </View>

        {pedirDocumento ? (
          <Campo ref={refDocumento} rotulo="CPF ou CNPJ de quem paga" valor={documento}
            aoMudar={(t) => { setDocumento(mascaraDoDocumento(t)); if (erros.documento) setErros((atual) => ({ ...atual, documento: undefined })); }}
            onBlur={() => { if (documento) setErros((atual) => ({ ...atual, documento: erroDoDocumento(documento) ?? undefined })); }}
            erro={erros.documento} ajuda="Vai na cobrança e na nota. Só números, ou o CNPJ com letras." autoCapitalize="characters"
            autoCorrect={false} autoComplete="off" maxLength={18} numerico returnKeyType="done" onSubmitEditing={() => void enviar()} />
        ) : null}

        <View style={estilos.grupo}>
          <CaixaSelecao rotulo="Li e aceito os termos de uso do Overtraining" marcado={aceite}
            aoMudar={(v) => { setAceite(v); if (v && erros.aceite) setErros((atual) => ({ ...atual, aceite: undefined })); }} />
          {erros.aceite ? <MensagemDeErro erro={erros.aceite} /> : null}
          <View style={estilos.link}><LinkTexto href="/termos-de-uso" texto="Ler os termos de uso" /></View>
        </View>

        {erroDoEnvio ? <ErroDoEnvio erro={erroDoEnvio} aoPagarPendente={pagarPendente} /> : null}

        <LinhaDeAcoes alinhar="inicio">
          <Botao rotulo="Assinar e pagar" tipo="primario" carregando={enviando} aoTocar={() => void enviar()} />
        </LinhaDeAcoes>
      </View>
      {folha}
    </Cartao>
  );
}

function Funcionalidades({ nomes }: { nomes: string[] }) {
  return (
    <View style={estilos.funcionalidades}>
      <Texto variante="rotulo">Inclui</Texto>
      {nomes.map((n) => <Texto key={n} variante="suave">{`• ${n}`}</Texto>)}
    </View>
  );
}

/** Um aviso por vez, junto do botão: a cobrança já aberta ganha a ação de pagá-la; o resto, só o texto. */
function ErroDoEnvio({ erro, aoPagarPendente }: { erro: ErroDaAssinatura; aoPagarPendente: () => void }) {
  if (erro.tipo === 'pendente') {
    return (
      <Alerta tom="atencao" texto={erro.texto}>
        <LinhaDeAcoes alinhar="inicio">
          <Botao rotulo="Pagar a cobrança em aberto" tipo="secundario" aoTocar={aoPagarPendente} />
        </LinhaDeAcoes>
      </Alerta>
    );
  }
  return (
    <View accessibilityLiveRegion="polite" aria-live="polite">
      <Alerta tom={erro.tipo === 'tentarDeNovo' ? 'atencao' : 'perigo'} texto={erro.texto} />
    </View>
  );
}

/**
 * Depois de assinar (ou com a cobrança já aberta): a cobrança e como pagar. Com o Asaas, a folha do Pix abre sozinha e o botão
 * a reabre; sem ele, "Pagar" abre a página de pagamento no toque (no navegador a aba só abre dentro do clique).
 */
function BlocoDoPagamento({ alvo, transparente, pago, verificando, aoPagarNoApp, aoVerificar }: {
  alvo: APagar; transparente: boolean; pago: boolean; verificando: boolean; aoPagarNoApp: () => void; aoVerificar: () => void;
}) {
  const { cores } = useTema();
  const { cobranca } = alvo;
  if (pago) {
    return (
      <Cartao titulo="Pagamento confirmado">
        <View style={estilos.formulario}>
          <Alerta tom="sucesso" texto="Recebemos o pagamento. O acesso da consultoria é liberado assim que a assinatura for confirmada, em instantes." />
          <LinhaDeAcoes alinhar="inicio">
            <Botao rotulo="Verificar meu acesso" Icone={RefreshCw} tipo="secundario" carregando={verificando} aoTocar={aoVerificar} />
          </LinhaDeAcoes>
        </View>
      </Cartao>
    );
  }
  return (
    <Cartao titulo={alvo.origem === 'gerada' ? 'Assinatura criada. Falta pagar' : 'Cobrança em aberto'}
      descricao={alvo.origem === 'gerada' ? 'O acesso é liberado assim que o pagamento for confirmado.' : undefined}>
      <View style={estilos.formulario}>
        <View style={[estilos.resumo, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
          <Texto variante="bloco">{alvo.descricao}</Texto>
          <Texto variante="titulo" numerico>{moedaParaTela(cobranca.valor)}</Texto>
          <Texto variante="suave" numerico>{`Vencimento: ${dataParaTela(cobranca.vencimento) || SEM_DADO}`}</Texto>
        </View>
        <LinhaDeAcoes alinhar="inicio">
          {transparente
            ? <Botao rotulo="Pagar no app" Icone={QrCode} tipo="primario" aoTocar={aoPagarNoApp} />
            : <BotaoPagarLinkExterno cobrancaId={cobranca.id} tipo="primario" />}
        </LinhaDeAcoes>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  formulario: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  link: { alignItems: 'flex-start' },
  funcionalidades: { gap: 2 },
  resumo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.5) },
});

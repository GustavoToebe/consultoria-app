import { LogOut, RefreshCw } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { CobrancaDoAluno, FinanceiroDoAluno } from '../../api/financeiroTipos';
import {
  acaoPrincipalDoPausado, cobrancasDoAcessoPausado, mensagemDoAcessoPausado, seloDaProxima, seloDaVencida, textoDaQuantidadeDeVencidas,
  type AcaoDeLink,
} from '../../dominio/acessoPausado';
import { contatoDoAcessoPausado } from '../../dominio/contatoDaConsultoria';
import { referenciaDaCobranca } from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useHojeEmBrasilia } from '../useDiaDeHoje';
import { AcoesDaCobranca, BotaoPagar, ICONE_DA_ACAO } from './CartaoMeuPlano';
import { ContatoDoAcessoPausado } from './ContatoDoAcessoPausado';
import type { PagamentoDoAluno } from './pagamentoDoAluno';
import { LinhaDoAcessoPausado, TotalParaLiberar } from './PecasDoAcessoPausado';

const TEXTO_SEM_LINK = 'Seu treinador combina a forma de pagamento com você e registra quando receber.';
const TEXTO_SEM_VENCIDA = 'Não encontramos cobrança vencida em aberto. Verifique de novo para liberar o acesso.';

/**
 * O que a tela "Seu acesso está pausado" mostra (redesenho de 21/12, `docs/planos/acesso-pausado-do-aluno-21-12.md`). Sem sessão
 * nem busca, para a prévia da aba Recebimento do treinador desenhar esta mesma tela com dados de exemplo (22/12). Ordem: o total
 * para liberar (só as vencidas que seguram a pausa, `cobrancasDoAcessoPausado`) com a ação principal (`acaoPrincipalDoPausado`:
 * "Pagar agora" pelo link da cobrança, ou "Falar com meu treinador" sem link ou no celular sem o "Pagar" da loja) e o "Já paguei ·
 * verificar"; as Vencidas e, mais discretas, as Próximas, que não bloqueiam; o "Sair" por último.
 */
export function ConteudoDoAcessoPausado({
  dados, falha, carregando, podePagar, acoesDaCobranca, whatsapp, email, verificando, avisoPendente, saindo, aoVerificar, aoMudar, aoAbrirCheckout, aoSair,
}: {
  dados: FinanceiroDoAluno | undefined;
  /** Sem internet ou com a lista em erro: a mensagem no lugar das cobranças. */
  falha?: ReactNode;
  carregando?: boolean;
  /** O "Pagar" existe nesta plataforma (`pagarPermitidoNaPlataforma`). */
  podePagar: boolean;
  acoesDaCobranca: PagamentoDoAluno['acoesDaCobranca'];
  whatsapp: string | null | undefined;
  email: string | null | undefined;
  verificando?: boolean;
  avisoPendente?: string | null;
  saindo?: boolean;
  aoVerificar: () => void;
  aoMudar: () => void;
  aoAbrirCheckout: (c: CobrancaDoAluno) => void;
  aoSair: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const linkProprio = dados?.plano?.linkDePagamento ?? null;
  const { vencidas, proximas, totalCentavos } = cobrancasDoAcessoPausado(dados?.abertas ?? []);
  const acoesDasVencidas = vencidas.map((c) => ({ id: c.id, acoes: acoesDaCobranca(c) }));
  const acoesDoCartao = [...new Set(acoesDasVencidas.flatMap((c) => c.acoes))];
  const principal = acaoPrincipalDoPausado(acoesDasVencidas);
  const mensagem = mensagemDoAcessoPausado(vencidas);
  const contato = contatoDoAcessoPausado(whatsapp, email, mensagem);
  // A cor da marca fica num botão só: o de pagar (o da mais antiga), o WhatsApp sem link, ou o verificar quando nada mais cabe.
  const contatoEhPrincipal = principal.tipo === 'contato' && contato?.tipo === 'whatsapp';
  const verificarEhPrincipal = !falha && principal.tipo !== 'pagar' && !contatoEhPrincipal;

  const botaoVerificar = (
    <Botao
      // No celular sem o "Pagar" da loja nada fala de pagamento (D16).
      rotulo={podePagar ? 'Já paguei · verificar' : 'Verificar meu acesso'}
      tipo={verificarEhPrincipal ? 'primario' : 'secundario'}
      Icone={RefreshCw}
      carregando={verificando}
      cheio={verificarEhPrincipal || undefined}
      aoTocar={aoVerificar}
    />
  );

  const botaoDePagar = (c: CobrancaDoAluno, acao: AcaoDeLink, primeiro: boolean, unico: boolean) => {
    const rotulo = unico ? 'Pagar agora' : `Pagar ${centavosParaTela(c.valorCentavos)}`;
    const tipo = primeiro ? 'primario' : 'secundario';
    if (acao === 'PAGAR_OVERTRAINING_PAY') {
      return (
        <Botao key={c.id} rotulo={rotulo} tipo={tipo} Icone={ICONE_DA_ACAO[acao]} cheio
          rotuloAcessivel={`${rotulo}: ${referenciaDaCobranca(c)}, ${centavosParaTela(c.valorCentavos)}`}
          aoTocar={() => aoAbrirCheckout(c)} />
      );
    }
    return <BotaoPagar key={c.id} cobranca={c} acao={acao} rotulo={rotulo} tipo={tipo} cheio linkProprio={linkProprio} aoMudar={aoMudar} />;
  };

  const acaoPrincipal = () => {
    if (principal.tipo === 'pagar') {
      const unico = principal.porCobranca.length === 1;
      return (
        <View style={estilos.acoes}>
          {principal.porCobranca.map(({ id, acao }, i) => {
            const c = vencidas.find((v) => v.id === id)!;
            return botaoDePagar(c, acao, i === 0, unico);
          })}
        </View>
      );
    }
    if (principal.tipo === 'contato') {
      return (
        <View style={estilos.acoes}>
          <ContatoDoAcessoPausado whatsapp={whatsapp} email={email} mensagem={mensagem} principal />
          {/* Com o Pix na linha da cobrança, a forma já está na tela: a frase de "combinar" o contradiria. */}
          {podePagar && acoesDoCartao.length === 0 ? <Texto variante="suave">{TEXTO_SEM_LINK}</Texto> : null}
        </View>
      );
    }
    return <Texto variante="suave">{TEXTO_SEM_VENCIDA}</Texto>;
  };

  const subtitulo = !podePagar
    ? 'Ele volta assim que o seu treinador confirmar a regularização.'
    : vencidas.length > 1 ? 'Ele volta assim que as cobranças vencidas forem pagas.' : 'Ele volta assim que a cobrança vencida for paga.';

  return (
    <>
      <View style={estilos.cabecalho}>
        <Texto variante="titulo" nivel={1}>Seu acesso está pausado</Texto>
        <Texto variante="suave">{subtitulo}</Texto>
      </View>

      {falha ? falha : !dados && carregando ? (
        <Esqueleto />
      ) : (
        <>
          <Cartao>
            <View style={estilos.cartaoDoTotal}>
              {vencidas.length > 0 ? <TotalParaLiberar totalCentavos={totalCentavos} quantidade={textoDaQuantidadeDeVencidas(vencidas.length)} /> : null}
              {acaoPrincipal()}
              <View style={estilos.acoes}>
                {botaoVerificar}
                {avisoPendente ? <Texto variante="suave" accessibilityLiveRegion="polite" aria-live="polite">{avisoPendente}</Texto> : null}
              </View>
            </View>
          </Cartao>

          {vencidas.length > 0 ? (
            <Cartao titulo="Vencidas">
              <View style={estilos.lista}>
                {vencidas.map((c) => {
                  const preferida = principal.tipo === 'pagar' ? principal.porCobranca.find((p) => p.id === c.id)?.acao : undefined;
                  const outras = (acoesDasVencidas.find((a) => a.id === c.id)?.acoes ?? []).filter((a) => a !== preferida);
                  return (
                    <LinhaDoAcessoPausado key={c.id} cobranca={c} selo={seloDaVencida(c.vencimento, hoje)} bloqueia>
                      {outras.length > 0 ? (
                        <AcoesDaCobranca cobranca={c} acoes={outras} doCartao={acoesDoCartao} linkProprio={linkProprio}
                          aoMudar={aoMudar} aoAbrirCheckout={aoAbrirCheckout} />
                      ) : null}
                    </LinhaDoAcessoPausado>
                  );
                })}
              </View>
            </Cartao>
          ) : null}

          {proximas.length > 0 ? (
            <Cartao titulo="Próximas" descricao="Não bloqueia seu acesso.">
              <View style={estilos.lista}>
                {proximas.map((c) => (
                  <LinhaDoAcessoPausado key={c.id} cobranca={c} selo={seloDaProxima(c, hoje, podePagar)} bloqueia={false} />
                ))}
              </View>
            </Cartao>
          ) : null}
        </>
      )}

      {/* Do perfil (`GET /eu`), não das cobranças: aparece também sem internet ou com a lista em erro, e como apoio quando a principal é pagar. */}
      {falha ? (
        <View style={estilos.acoes}>
          <ContatoDoAcessoPausado whatsapp={whatsapp} email={email} mensagem={mensagem} />
          <LinhaDeAcoes alinhar="inicio">{botaoVerificar}</LinhaDeAcoes>
        </View>
      ) : principal.tipo !== 'contato' && dados ? (
        <ContatoDoAcessoPausado whatsapp={whatsapp} email={email} mensagem={mensagem} />
      ) : null}

      <LinhaDeAcoes alinhar="inicio">
        <Botao rotulo="Sair" tipo="fantasma" Icone={LogOut} carregando={saindo} aoTocar={aoSair} />
      </LinhaDeAcoes>
    </>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { gap: espaco(1) },
  cartaoDoTotal: { gap: espaco(2) },
  acoes: { gap: espaco(1) },
  lista: { gap: espaco(1) },
});

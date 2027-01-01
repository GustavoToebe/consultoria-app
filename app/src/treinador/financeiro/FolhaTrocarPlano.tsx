import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ContratacaoResponse, EfeitoDaTroca, TrocaDePlanoResponse, TrocarPlanoRequest } from '../../api/financeiroTipos';
import { ErroApi } from '../../api/cliente';
import { listarPlanosComerciais, previaDaTrocaDePlano, trocarPlanoDaContratacao } from '../../api/rotas';
import { LIMITES, rotuloDaPeriodicidade, validarContratacao } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, centavosParaTela } from '../../dominio/formatos';
import { textoDoValorDoPlano } from '../../dominio/planosComerciais';
import { AVISO_DAS_INTOCADAS, AVISO_DO_ACESSO, avisoDaPrimeiraDistante, EFEITOS_DA_TROCA, trocaParaTela } from '../../dominio/trocaDePlano';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_EDITOR } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoNumerico } from '../../ui/Campos';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, errosPorCampo, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { OpcaoCartao } from '../../ui/OpcaoCartao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { CampoMoeda, ehConflito } from './comum';

/** A partir desta largura do corpo, o formulário e o antes e depois ficam lado a lado. */
const LARGURA_LADO_A_LADO = 820;
const LARGURA_DO_FORMULARIO = 340;
const CALCULANDO = 'Calculando o antes e o depois…';
/** O pedido repetido (segundo toque, resposta perdida) também cai aqui: a troca pode ser a nossa. */
const MENSAGEM_DO_CONFLITO = 'A contratação mudou desde que você abriu esta janela, talvez pela sua própria troca. Confira o plano e as cobranças antes de trocar de novo.';

const PRECO_MUDOU = 'O valor do plano mudou enquanto você conferia. Nada foi trocado: confira o antes e depois com o valor novo.';

/** Rede caiu ou o proxy respondeu no lugar da API (5xx sem `codigo`): a troca pode ter sido feita. O resto é recusa: nada mudou. */
const semResposta = (e: unknown) => !(e instanceof ErroApi) || erroDeConexao(e) || (e.status >= 500 && codigoApi(e) === null);

/**
 * Trocar o plano comercial sem encerrar a contratação (01/01/2027, `docs/planos/financeiro-24-1-troca-de-plano.md`). Tudo o
 * que é dinheiro vem da prévia da API, que roda a própria troca sem gravar: ela usa as travas da troca, então só sai 400 ms
 * depois da última mudança (o texto do motivo não a refaz). A confirmação manda o valor que a prévia mostrou, e a folha passa
 * a mostrar o que a troca devolveu. Conflito e falta de resposta nunca reenviam: a pessoa confere o cartão antes.
 */
export function FolhaTrocarPlano({ contratacao, aoFechar, aoMudar }: {
  contratacao: ContratacaoResponse;
  aoFechar: () => void;
  /** Recarrega o cartão (contratações e cobranças). */
  aoMudar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const planos = useCarregar('planos-comerciais|troca', () => listarPlanosComerciais(false));
  const [planoId, setPlanoId] = useState<string | null>(null);
  // Nulo = segue o plano, inclusive quando a lista recarregada traz outro preço.
  const [valorDigitado, setValorDigitado] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  // Ausente = o atual: um dia que outra pessoa mudou não volta ao antigo.
  const [diaDigitado, setDiaDigitado] = useState<number | null>();
  const [efeito, setEfeito] = useState<EfeitoDaTroca>('PROXIMO_CICLO');
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [perdida, setPerdida] = useState(false);
  const [feita, setFeita] = useState<TrocaDePlanoResponse | null>(null);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos.
  const ocupado = useRef(false);
  // Confirmar desabilita o botão que tinha o foco, e quem abriu a confirmação pode ter saído da tela: o foco vai para a
  // resposta, depois (`setTimeout`) que a trava de foco da confirmação sai.
  const destinoDoFoco = useRef<View>(null);
  const respondeu = !enviando && (!!feita || perdida || !!recusa);
  useEffect(() => {
    if (!respondeu || Platform.OS !== 'web') return;
    const espera = setTimeout(() => destinoDoFoco.current?.focus(), 0);
    return () => clearTimeout(espera);
  }, [respondeu]);
  const { largura, aoMedir } = useFaixaDeLargura();
  const janela = useWindowDimensions().width;
  // Antes da primeira medida, a largura que a folha terá: sem isto ela abria empilhada e pulava para duas colunas.
  const aoLado = (largura || Math.min(janela, LARGURA_EDITOR)) >= LARGURA_LADO_A_LADO;

  // Só o que a API aceita: outro plano, recorrente (os arquivados já não vêm).
  const opcoes = (planos.dados ?? []).filter((p) => p.periodicidade !== 'PARCELA_UNICA' && p.id !== contratacao.planoComercialId);
  const plano = opcoes.find((p) => p.id === planoId);
  const valor = valorDigitado ?? centavosParaCampo(plano?.valorCentavos);
  const dia = diaDigitado === undefined ? contratacao.diaVencimento : diaDigitado;
  /** A recusa fica até a pessoa mudar algo: a recarga dos planos depois dela não a apaga. */
  const editar = <T,>(definir: (v: T) => void) => (v: T) => { setRecusa(null); definir(v); };
  const escolherPlano = (id: string | null) => {
    const digitado = centavosDaTela(valor);
    if (digitado === null || digitado === plano?.valorCentavos) setValorDigitado(null);
    setPlanoId(id);
  };

  const centavos = centavosDaTela(valor);
  const diferente = !!plano && centavos !== null && centavos !== plano.valorCentavos;
  const problema = validarContratacao({
    planoId: plano?.id ?? null, valorCentavos: centavos, valorDoPlanoCentavos: plano?.valorCentavos ?? null,
    motivoValor: diferente ? motivo : '', inicio: contratacao.inicio, diaVencimento: dia,
  });
  const corpo: TrocarPlanoRequest | null = !problema && plano && dia !== null
    ? { planoComercialId: plano.id, ...(diferente ? { valorCentavos: centavos } : null), ...(diaDigitado === undefined ? null : { diaVencimento: dia }), efeito, versao: contratacao.versao }
    : null;
  const comMotivo = (c: TrocarPlanoRequest): TrocarPlanoRequest => (diferente ? { ...c, motivoValor: motivo.trim() } : c);

  const chavePedida = corpo && !feita && !perdida ? JSON.stringify(corpo) : null;
  const chaveDaPrevia = useAtrasado(chavePedida, 400);
  const previa = useCarregar(chaveDaPrevia, (chave) => {
    const daChave: TrocarPlanoRequest = JSON.parse(chave);
    return previaDaTrocaDePlano(contratacao.id, comMotivo(daChave));
  });
  // Enquanto a espera não passou ou a resposta é de outro corpo, a tela diz "calculando" (nunca o número velho).
  const emDia = chavePedida !== null && chaveDaPrevia === chavePedida && !previa.carregando;
  const calculada = emDia ? previa.dados : undefined;
  const erroDaPrevia = emDia ? previa.erro : undefined;
  const distante = calculada ? avisoDaPrimeiraDistante(calculada, hoje) : null;

  const conferir = () => { aoMudar(); aoFechar(); };
  // Recusada, a contratação pode ter mudado de situação: o cartão precisa mostrar o que a mensagem manda fazer.
  const fechar = () => { if (erroDaPrevia || recusa) aoMudar(); aoFechar(); };
  const textoDaPrevia = erroDaPrevia ? separarErros(erroDaPrevia, []).geral ?? textoDoErro(erroDaPrevia) : undefined;
  // O preço mudou entre a lista e a prévia: sem recarregar, o campo mostra um valor e a prévia outro.
  const precoVelho = !!calculada && !!plano && !diferente && calculada.depois.valorCentavos !== plano.valorCentavos;
  const recarregarPlanos = planos.recarregar;
  useEffect(() => { if (precoVelho) recarregarPlanos(); }, [precoVelho, recarregarPlanos]);

  const enviar = () => {
    if (!corpo || !calculada || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setRecusa(null);
    trocarPlanoDaContratacao(contratacao.id, { ...comMotivo(corpo), valorCentavos: calculada.depois.valorCentavos }).then(
      (resposta) => { setFeita(resposta); aoMudar(); },
      (e: unknown) => {
        if (ehConflito(e)) {
          avisar(MENSAGEM_DO_CONFLITO, 'neutro');
          conferir();
        } else if (semResposta(e)) {
          setPerdida(true);
          aoMudar();
        } else {
          // Algo mudou depois da prévia (preço, cobrança paga): a lista e a conta são refeitas.
          setRecusa(!diferente && errosPorCampo(e).motivoValor ? PRECO_MUDOU : separarErros(e, []).geral ?? textoDoErro(e));
          planos.recarregar();
          previa.recarregar();
          aoMudar();
        }
      },
    ).finally(() => { ocupado.current = false; setEnviando(false); setConfirmando(false); });
  };

  if (feita || perdida) {
    return (
      <Folha visivel titulo={feita ? 'Plano trocado' : 'Confira se a troca foi feita'} aoFechar={feita ? aoFechar : conferir} largura={feita ? undefined : 480}
        telaCheiaNoCelular={!!feita} rodape={<Botao ref={destinoDoFoco} rotulo={feita ? 'Fechar' : 'Fechar e conferir'} aoTocar={feita ? aoFechar : conferir} />}>
        {feita ? (
          <View style={estilos.bloco}>
            <View role="status" aria-live="polite">
              <Alerta tom="sucesso" texto={`O plano agora é ${feita.depois.planoNome}, ${centavosParaTela(feita.depois.valorCentavos)}. Foi isto que mudou:`} />
            </View>
            <AntesEDepois resposta={feita} hoje={hoje} />
          </View>
        ) : (
          <Alerta tom="atencao" texto="A resposta não chegou, e a troca pode ter sido feita. Feche e confira o plano e as cobranças do aluno antes de trocar de novo." />
        )}
      </Folha>
    );
  }

  const motivoDoBotao = problema ?? (erroDaPrevia ? 'Veja o aviso em “Antes e depois”.' : calculada ? undefined : CALCULANDO);
  const adiantadaNoImediato = codigoApi(erroDaPrevia) === 'CONTRATACAO_COM_COBRANCA_ADIANTADA' && efeito === 'IMEDIATO' && plano?.periodicidade === contratacao.periodicidade;

  return (
    <Folha visivel titulo="Trocar plano" aoFechar={fechar} largura={LARGURA_EDITOR} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}>{recusa === textoDaPrevia ? null : <MensagemErro texto={recusa} />}</View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <Botao rotulo="Trocar plano" aoTocar={() => setConfirmando(true)} desabilitado={!calculada} motivo={motivoDoBotao} />
        </>
      )}>
      <View onLayout={aoMedir} style={aoLado ? estilos.lado : estilos.bloco}>
        <View style={[estilos.bloco, aoLado ? estilos.colunaDoFormulario : null]}>
          <CampoLeitura rotulo="Plano atual" valor={`${contratacao.planoNome ?? 'Plano'} · ${textoDoValorDoPlano(contratacao.valorCentavos, contratacao.periodicidade)}`} numerico />
          {planos.erro ? <MensagemErro texto={textoDoErro(planos.erro)} erro={planos.erro} tentarDeNovo={planos.recarregar} /> : (
            <View style={estilos.inicio}>
              <EscolhaEmFolha rotulo="Plano novo" titulo="Escolha o plano novo" valor={planoId} carregando={planos.carregando && !planos.dados}
                textoVazio="Não há outro plano recorrente ativo. Crie um em Financeiro, na aba Planos."
                opcoes={opcoes.map((p) => ({ valor: p.id as string | null, rotulo: p.nome, detalhe: `${centavosParaTela(p.valorCentavos)} · ${rotuloDaPeriodicidade(p.periodicidade)}` }))}
                aoMudar={editar(escolherPlano)} rotuloDoValor="Escolher plano" />
            </View>
          )}
          <View style={estilos.grupo}>
            <Texto variante="rotulo" cor={cores.texto}>Quando o valor muda</Texto>
            <View role="radiogroup" aria-label="Quando o valor muda" style={estilos.opcoes}>
              {EFEITOS_DA_TROCA.map((e) => (
                <OpcaoCartao key={e.valor} titulo={e.rotulo} descricao={e.ajuda} selecionada={efeito === e.valor} aoEscolher={() => editar(setEfeito)(e.valor)} />
              ))}
            </View>
            <Texto variante="pequeno">{AVISO_DO_ACESSO}</Texto>
          </View>
          {/* De volta ao valor do plano, volta a segui-lo. */}
          <CampoMoeda mascara rotulo="Valor" texto={valor} aoMudar={editar((t: string) => setValorDigitado(plano && centavosDaTela(t) === plano.valorCentavos ? null : t))}
            ajuda={plano ? `Valor do plano: ${centavosParaTela(plano.valorCentavos)}. Mude só se combinou diferente com o aluno.` : undefined} />
          {diferente ? (
            <Campo rotulo="Motivo do valor diferente" valor={motivo} aoMudar={editar(setMotivo)} maxLength={LIMITES.motivoDoValor}
              ajuda="Obrigatório quando o valor não é o do plano." />
          ) : null}
          <CampoNumerico rotulo="Dia do vencimento" inteiro valor={dia} aoMudar={editar(setDiaDigitado)} ajuda="De 1 a 31. Em meses mais curtos, vale o último dia do mês." />
        </View>
        <View style={[estilos.bloco, aoLado ? estilos.colunaDaPrevia : null]} aria-busy={chavePedida !== null && !emDia}>
          <Texto variante="bloco" nivel={3}>Antes e depois</Texto>
          {calculada ? <AntesEDepois resposta={calculada} hoje={hoje} /> : erroDaPrevia ? (
            ehConflito(erroDaPrevia)
              ? <MensagemErro texto={MENSAGEM_DO_CONFLITO} acao={{ rotulo: 'Recarregar', aoTocar: aoMudar }} />
              : (
                <>
                  <MensagemErro texto={textoDaPrevia!} erro={erroDaPrevia} tentarDeNovo={previa.recarregar} />
                  {adiantadaNoImediato ? <Texto variante="suave">Com “No próximo ciclo”, o período já pago fica como está.</Texto> : null}
                </>
              )
          ) : chavePedida ? <><Texto variante="suave" role="status">{CALCULANDO}</Texto><Esqueleto /></> : (
            <Texto variante="suave">{plano ? 'Complete os campos para ver o que muda.' : 'Escolha o plano novo para ver o que muda na contratação e em cada cobrança. Nada é gravado até você confirmar.'}</Texto>
          )}
        </View>
      </View>
      <PainelConfirmacao visivel={confirmando && !!calculada} titulo="Trocar o plano deste aluno?" rotuloConfirmar="Confirmar troca" rotuloCancelar="Voltar" carregando={enviando}
        mensagem={calculada ? `De ${calculada.antes.planoNome} (${centavosParaTela(calculada.antes.valorCentavos)}) para ${calculada.depois.planoNome} (${centavosParaTela(calculada.depois.valorCentavos)}). ${EFEITOS_DA_TROCA.find((e) => e.valor === efeito)?.ajuda} ${AVISO_DO_ACESSO}` : undefined}
        aoConfirmar={enviar} aoCancelar={() => { if (!enviando) setConfirmando(false); }}>
        {distante ? <Alerta tom="atencao" texto={`${distante.titulo}.`} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}

/** Os termos e cada cobrança, antes e depois, do jeito que a API devolveu (prévia ou troca feita). */
function AntesEDepois({ resposta, hoje }: { resposta: TrocaDePlanoResponse; hoje: string }) {
  const { termos, cobrancas } = trocaParaTela(resposta);
  const distante = avisoDaPrimeiraDistante(resposta, hoje);
  return (
    <>
      {distante ? <Alerta tom="atencao" titulo={distante.titulo} texto={distante.texto} /> : null}
      <Tabela rotulo="Contratação, antes e depois" linhas={termos} chave={(t) => t.rotulo} larguraMinima={280} alinharLinhas="topo" colunas={[
        { chave: 'termo', titulo: 'Contratação', render: (t) => <Texto variante="suave">{t.rotulo}</Texto> },
        { chave: 'antes', titulo: 'Antes', render: (t) => <Texto variante="suave" numerico>{t.antes}</Texto> },
        { chave: 'depois', titulo: 'Depois', render: (t) => <Texto variante={t.mudou ? undefined : 'suave'} numerico style={t.mudou ? estilos.forte : null}>{t.depois}</Texto> },
      ]} />
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Cobranças em aberto</Texto>
        <Texto variante="pequeno">{AVISO_DAS_INTOCADAS}</Texto>
      </View>
      {cobrancas.length === 0 ? <Texto variante="suave">Nenhuma cobrança em aberto a vencer. As próximas já nascem com o plano novo.</Texto> : (
        <Tabela rotulo="Cobranças em aberto, antes e depois" linhas={cobrancas} chave={(c) => c.chave} larguraMinima={480} alinharLinhas="topo" colunas={[
          { chave: 'competencia', titulo: 'Competência', principal: true, largura: 104, render: (c) => <Texto numerico style={estilos.forte}>{c.competencia}</Texto> },
          { chave: 'acao', titulo: 'O que acontece', flex: 1, render: (c) => <Texto>{c.acao}</Texto> },
          { chave: 'antes', titulo: 'Antes', flex: 1.3, render: (c) => <Texto variante="suave" numerico>{c.antes}</Texto> },
          { chave: 'depois', titulo: 'Depois', flex: 1.3, render: (c) => <Texto numerico>{c.depois}</Texto> },
        ]} detalhe={(c) => (c.detalhe ? <Texto variante="pequeno">{c.detalhe}</Texto> : null)} />
      )}
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  grupo: { gap: espaco(0.75) },
  opcoes: { gap: espaco(1) },
  inicio: { alignItems: 'flex-start' },
  forte: { fontFamily: fontes.monoSemi },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaDoFormulario: { width: LARGURA_DO_FORMULARIO },
  colunaDaPrevia: { flex: 1, minWidth: 0 },
});

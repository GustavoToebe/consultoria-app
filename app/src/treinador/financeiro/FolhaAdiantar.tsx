import { CalendarX, CirclePause, LogOut, Repeat } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AdiantamentoResponse, AdiantarRequest, ContratacaoResponse } from '../../api/financeiroTipos';
import { adiantarMensalidades, previaDoAdiantamento } from '../../api/rotas';
import {
  adiantamentoParaTela, AVISO_DO_ADIANTAMENTO, AVISOS_DEPOIS_DE_ADIANTAR, confirmacaoDoAdiantamento, QUANTIDADES_PARA_ADIANTAR,
} from '../../dominio/renovarEAdiantar';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { ehConflito, semResposta, useFocoNaResposta } from './comum';

const CALCULANDO = 'Calculando as próximas mensalidades…';
const MENSAGEM_DO_CONFLITO = 'A contratação mudou desde que você abriu esta janela. Confira o plano e as cobranças antes de adiantar.';
const AVISOS = comIcones(AVISOS_DEPOIS_DE_ADIANTAR, [CalendarX, CirclePause, LogOut, Repeat]);
const opcoes = QUANTIDADES_PARA_ADIANTAR.map((n) => ({ valor: n as number, rotulo: String(n) }));
const mensalidades = (n: number) => `${n} ${n === 1 ? 'mensalidade' : 'mensalidades'}`;

/**
 * Gerar as próximas 1 a 6 mensalidades antes da hora (01/01/2027, `docs/planos/financeiro-24-2-renovar-e-adiantar.md`). A
 * própria folha é a confirmação (como no Encerrar): a prévia da API mostra o antes e o depois e o botão diz quantas nascem.
 * Sem resposta, o corpo enviado fica guardado e é ele que se reenvia (a API devolve as mesmas, `repetido`); uma prévia nova
 * nessa hora traria as competências seguintes e confirmá-la geraria mensalidades a mais.
 */
export function FolhaAdiantar({ contratacao, aoFechar, aoMudar }: {
  contratacao: ContratacaoResponse;
  aoFechar: () => void;
  /** Recarrega o cartão (contratações e cobranças). */
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const [quantidade, setQuantidade] = useState<number>(1);
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [semRetorno, setSemRetorno] = useState<AdiantarRequest | null>(null);
  const [feita, setFeita] = useState<AdiantamentoResponse | null>(null);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos.
  const ocupado = useRef(false);
  const destinoDoFoco = useFocoNaResposta(!enviando && (!!feita || !!semRetorno || !!recusa));

  const chavePedida = feita || semRetorno ? null : JSON.stringify({ quantidade, versao: contratacao.versao } satisfies AdiantarRequest);
  const chaveDaPrevia = useAtrasado(chavePedida, 400);
  const previa = useCarregar(chaveDaPrevia, (chave) => previaDoAdiantamento(contratacao.id, JSON.parse(chave)));
  // Enquanto a espera não passou ou a resposta é de outra quantidade, a tela diz "calculando" (nunca o número velho).
  const emDia = chavePedida !== null && chaveDaPrevia === chavePedida && !previa.carregando;
  const calculada = emDia ? previa.dados : undefined;
  const erroDaPrevia = emDia ? previa.erro : undefined;
  const textoDaPrevia = erroDaPrevia ? textoDoErro(erroDaPrevia) : undefined;

  const conferir = () => { aoMudar(); aoFechar(); };
  const fechar = () => {
    if (enviando) return;
    // Recusada, a contratação pode ter mudado de situação: o cartão precisa mostrar o que a mensagem manda fazer.
    if (erroDaPrevia || recusa || semRetorno) aoMudar();
    aoFechar();
  };

  const enviar = (corpo: AdiantarRequest) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setRecusa(null);
    adiantarMensalidades(contratacao.id, corpo).then(
      (resposta) => { setFeita(resposta); aoMudar(); },
      (e: unknown) => {
        if (ehConflito(e)) {
          avisar(MENSAGEM_DO_CONFLITO, 'neutro');
          conferir();
        } else if (semResposta(e)) {
          setSemRetorno(corpo);
          aoMudar();
        } else {
          setSemRetorno(null);
          setRecusa(textoDoErro(e));
          previa.recarregar();
          aoMudar();
        }
      },
    ).finally(() => { ocupado.current = false; setEnviando(false); });
  };

  if (feita) {
    const { novas, total } = adiantamentoParaTela(feita);
    return (
      <Folha visivel titulo={feita.repetido ? 'Mensalidades já geradas' : 'Mensalidades adiantadas'} aoFechar={aoFechar}
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar" aoTocar={aoFechar} />}>
        <View style={estilos.bloco}>
          <View role="status" aria-live="polite">
            <Alerta tom="sucesso" texto={feita.repetido
              ? 'Estas mensalidades já estavam geradas. Nada foi criado de novo.'
              : `${mensalidades(novas.length)} em aberto, no total de ${total}. Nada foi cobrado nem enviado.`} />
          </View>
          {/* Repetido: a API devolve antes igual a depois, com estas já contadas; só a lista diz algo. */}
          {feita.repetido ? <Mensalidades rotulo="Mensalidades já geradas" linhas={novas} /> : <Resumo resposta={feita} />}
        </View>
      </Folha>
    );
  }

  if (semRetorno) {
    return (
      <Folha visivel titulo="Confira se as mensalidades foram geradas" aoFechar={fechar} largura={480}
        rodape={(
          <>
            <Botao rotulo="Fechar e conferir" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
            <Botao ref={destinoDoFoco} rotulo="Tentar de novo" aoTocar={() => enviar(semRetorno)} carregando={enviando} />
          </>
        )}>
        <Alerta tom="atencao" texto={`A resposta não chegou, e ${semRetorno.quantidade === 1 ? 'a mensalidade pode ter sido gerada' : `as ${semRetorno.quantidade} mensalidades podem ter sido geradas`}. Tentar de novo repete o mesmo pedido: o que já foi gerado não é gerado outra vez.`} />
      </Folha>
    );
  }

  return (
    <Folha visivel titulo="Adiantar mensalidade" aoFechar={fechar} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}>{recusa === textoDaPrevia ? null : <MensagemErro texto={recusa} />}</View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={`Adiantar ${mensalidades(quantidade)}`} carregando={enviando} desabilitado={!calculada}
            motivo={erroDaPrevia ? 'Veja o aviso acima.' : CALCULANDO}
            aoTocar={() => { if (calculada) enviar(confirmacaoDoAdiantamento({ quantidade, versao: contratacao.versao }, calculada)); }} />
        </>
      )}>
      <View style={estilos.bloco}>
        <Texto variante="suave">{AVISO_DO_ADIANTAMENTO}</Texto>
        <Escolha rotulo="Quantas mensalidades" opcoes={opcoes} valor={quantidade}
          aoMudar={(n) => { if (enviando) return; setRecusa(null); setQuantidade(n); }} />
        <View style={estilos.bloco} aria-busy={!emDia}>
          {calculada ? (
            <>
              <Resumo resposta={calculada} />
              <ListaComIcones titulo="Antes de adiantar" itens={AVISOS} tom="aviso" compacta />
              <JaEmAberto resposta={calculada} />
            </>
          ) : erroDaPrevia ? (
            ehConflito(erroDaPrevia)
              ? <MensagemErro texto={MENSAGEM_DO_CONFLITO} acao={{ rotulo: 'Recarregar', aoTocar: aoMudar }} />
              : <MensagemErro texto={textoDaPrevia!} erro={erroDaPrevia} tentarDeNovo={previa.recarregar} />
          ) : <><Texto variante="suave" role="status">{CALCULANDO}</Texto><Esqueleto /></>}
        </View>
      </View>
    </Folha>
  );
}

type Linha = ReturnType<typeof adiantamentoParaTela>['novas'][number];

function Mensalidades({ rotulo, linhas }: { rotulo: string; linhas: readonly Linha[] }) {
  return (
    <Tabela rotulo={rotulo} linhas={linhas} chave={(l) => l.chave} larguraMinima={280} colunas={[
      { chave: 'competencia', titulo: 'Competência', principal: true, largura: 104, render: (l) => <Texto numerico style={estilos.forte}>{l.competencia}</Texto> },
      { chave: 'parcela', titulo: 'Valor e vencimento', flex: 1, render: (l) => <Texto numerico>{l.parcela}</Texto> },
    ]} />
  );
}

/** As novas, o total delas e o total em aberto antes e depois, como a API devolveu (prévia ou feito). */
function Resumo({ resposta }: { resposta: AdiantamentoResponse }) {
  const r = adiantamentoParaTela(resposta);
  return (
    <>
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Mensalidades novas</Texto>
        <Mensalidades rotulo="Mensalidades novas" linhas={r.novas} />
        <Texto variante="suave" numerico>{`Total das novas: ${r.total}`}</Texto>
      </View>
      <CamposEmLinha>
        <CampoLeitura rotulo="Total antes" valor={r.antes} numerico />
        <CampoLeitura rotulo="Total depois" valor={r.depois} numerico />
      </CamposEmLinha>
    </>
  );
}

function JaEmAberto({ resposta }: { resposta: AdiantamentoResponse }) {
  const { jaEmAberto } = adiantamentoParaTela(resposta);
  return (
    <View style={estilos.grupo}>
      <Texto variante="secao" nivel={3}>Já em aberto</Texto>
      {jaEmAberto.length === 0 ? <Texto variante="suave">Nenhuma mensalidade em aberto.</Texto> : <Mensalidades rotulo="Já em aberto" linhas={jaEmAberto} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
  forte: { fontFamily: fontes.monoSemi },
});

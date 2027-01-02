import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { RenovacaoResponse } from '../../api/financeiroTipos';
import { listarContratacoesDoAluno, previaDaRenovacao, renovarContratacao } from '../../api/rotas';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { AVISO_DA_RENOVACAO, AVISO_DA_RENOVACAO_PAGA, confirmacaoDaRenovacao, renovacaoParaTela } from '../../dominio/renovarEAdiantar';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ehConflito, semResposta, useFocoNaResposta } from './comum';
import { TermosAntesEDepois } from './TermosAntesEDepois';

const CALCULANDO = 'Calculando o antes e o depois…';
/** O pedido repetido (outra aba, resposta perdida) encontra a contratação encerrada: a renovação pode ser a nossa. */
const MENSAGEM_DO_CONFLITO = 'A contratação mudou desde que você abriu esta janela, talvez pela sua própria renovação. Confira o plano e as cobranças do aluno antes de renovar de novo.';
const jaMudou = (e: unknown) => ehConflito(e) || codigoApi(e) === 'CONTRATACAO_ENCERRADA';

/**
 * Renovar a parcela única (01/01/2027, `docs/planos/financeiro-24-2-renovar-e-adiantar.md`), no cartão do plano contratado e
 * em "Encerraram sem renovar"; a já paga renova pela contratação que o pagamento encerrou. A própria folha é a confirmação (como no Encerrar). A versão sai da leitura das contratações
 * feita junto com a prévia, nunca de quem abriu (a lista da Visão geral não a tem). Renovar não é idempotente: sem resposta,
 * nada é reenviado; a pessoa confere antes.
 */
export function FolhaRenovar({ alunoId, alunoNome, contratacaoId, aoFechar, aoMudar }: {
  alunoId: string;
  alunoNome: string;
  contratacaoId: string;
  aoFechar: () => void;
  /** Recarrega a tela de quem abriu. */
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [perdida, setPerdida] = useState(false);
  const [feita, setFeita] = useState<RenovacaoResponse | null>(null);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos.
  const ocupado = useRef(false);
  const destinoDoFoco = useFocoNaResposta(!enviando && (!!feita || perdida || !!recusa));

  const leitura = useCarregar(`renovacao|${contratacaoId}`, async () => {
    const contratacao = (await listarContratacoesDoAluno(alunoId)).find((c) => c.id === contratacaoId);
    if (!contratacao) return null;
    const pedido = { versao: contratacao.versao };
    return { pedido, paga: contratacao.situacao === 'ENCERRADA', previa: await previaDaRenovacao(contratacaoId, pedido) };
  });
  const pronta = leitura.carregando || leitura.erro ? undefined : leitura.dados;
  const textoDaPrevia = pronta === null ? 'Esta contratação não está mais na ficha do aluno.' : leitura.erro ? textoDoErro(leitura.erro) : undefined;

  const conferir = () => { aoMudar(); aoFechar(); };
  const fechar = () => {
    if (enviando) return;
    if (textoDaPrevia || recusa) aoMudar();
    aoFechar();
  };

  const enviar = () => {
    if (!pronta || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setRecusa(null);
    renovarContratacao(contratacaoId, confirmacaoDaRenovacao(pronta.pedido, pronta.previa)).then(
      (resposta) => { setFeita(resposta); aoMudar(); },
      (e: unknown) => {
        if (jaMudou(e)) {
          avisar(MENSAGEM_DO_CONFLITO, 'neutro');
          conferir();
        } else if (semResposta(e)) {
          setPerdida(true);
          aoMudar();
        } else {
          setRecusa(textoDoErro(e));
          leitura.recarregar();
          aoMudar();
        }
      },
    ).finally(() => { ocupado.current = false; setEnviando(false); });
  };

  if (perdida) {
    return (
      <Folha visivel titulo="Confira se a renovação foi feita" aoFechar={conferir} largura={480}
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar e conferir" aoTocar={conferir} />}>
        <Alerta tom="atencao" texto="A resposta não chegou, e a renovação pode ter sido feita. Feche e confira o plano e as cobranças do aluno antes de renovar de novo." />
      </Folha>
    );
  }

  if (feita) {
    return (
      <Folha visivel titulo="Plano renovado" subtitulo={alunoNome} aoFechar={aoFechar} telaCheiaNoCelular
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar" aoTocar={aoFechar} />}>
        <View style={estilos.bloco}>
          <View role="status" aria-live="polite">
            <Alerta tom="sucesso" texto={`O ciclo novo vai de ${dataParaTela(feita.depois.inicio)} a ${dataParaTela(feita.depois.terminoVigencia)}. Nada foi cobrado nem enviado.`} />
          </View>
          <Renovacao resposta={feita} />
        </View>
      </Folha>
    );
  }

  return (
    <Folha visivel titulo="Renovar plano" subtitulo={alunoNome} aoFechar={fechar} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}>{recusa === textoDaPrevia ? null : <MensagemErro texto={recusa} />}</View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo="Renovar plano" aoTocar={enviar} carregando={enviando} desabilitado={!pronta} motivo={textoDaPrevia ? 'Veja o aviso acima.' : CALCULANDO} />
        </>
      )}>
      <View style={estilos.bloco} aria-busy={leitura.carregando}>
        {pronta ? <><Texto variante="suave">{pronta.paga ? AVISO_DA_RENOVACAO_PAGA : AVISO_DA_RENOVACAO}</Texto><Renovacao resposta={pronta.previa} /></>
          : textoDaPrevia ? <MensagemErro texto={textoDaPrevia} erro={leitura.erro} tentarDeNovo={leitura.erro ? leitura.recarregar : undefined} />
            : <><Texto variante="suave" role="status">{CALCULANDO}</Texto><Esqueleto /></>}
      </View>
    </Folha>
  );
}

/** A cobrança do ciclo novo, as que continuam e os termos, como a API devolveu (prévia ou feito). */
function Renovacao({ resposta }: { resposta: RenovacaoResponse }) {
  const hoje = useHojeEmBrasilia();
  const { termos, cobranca, abertas } = renovacaoParaTela(resposta);
  const { vencimento, valorCentavos } = resposta.cobranca;
  return (
    <>
      <View role="group" style={estilos.grupo} accessibilityLabel={`Cobrança do ciclo novo: ${cobranca}`}>
        <Texto variante="rotulo">{vencimento === hoje ? 'A cobrança nova vence hoje' : 'A cobrança nova vence em'}</Texto>
        <View style={estilos.cobranca}>
          <Texto variante="destaque" numerico>{dataParaTela(vencimento)}</Texto>
          <Texto variante="suave" numerico>{centavosParaTela(valorCentavos)}</Texto>
        </View>
      </View>
      {abertas ? <Alerta tom="atencao" texto={abertas} /> : null}
      <TermosAntesEDepois termos={termos} />
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  grupo: { gap: espaco(0.5) },
  cobranca: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
});

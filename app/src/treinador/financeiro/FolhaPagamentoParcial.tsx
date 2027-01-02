import { CalendarClock, Link2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CobrancaResponse, FormaDePagamento, ParcialRequest } from '../../api/financeiroTipos';
import { previaDoPagamentoParcial, registrarPagamentoParcial } from '../../api/rotas';
import { parcialParaTela } from '../../dominio/descontoEParcial';
import { FORMAS_MANUAIS, LIMITES, referenciaDaCobranca, validarBaixa } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaTela, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { novoUid } from '../../dominio/uid';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CampoData } from '../../ui/Campos';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useContaDaBaixa } from './CampoDaConta';
import { avisoDeConflito, CampoMoeda, ehConflito, useEnvioRepetivel } from './comum';

const CALCULANDO = 'Calculando o que fica em aberto…';
/** A cobrança já não é a que está na tela: recarrega e fecha. */
const MUDOU = ['AJUSTE_INDISPONIVEL', 'PEDIDO_JA_USADO', 'NAO_ENCONTRADO'];

/**
 * Entrou só parte de uma cobrança (02/01/2027, `docs/planos/financeiro-24-3-desconto-e-parcial.md`): a prévia da API mostra o
 * antes e o depois e a própria folha é a confirmação. O `pedidoId` nasce ao abrir: sem resposta, tentar de novo reenvia o mesmo
 * corpo e a API não lança outra vez. A lista só recarrega ao fechar, porque a versão nova remonta o modal por baixo.
 */
export function FolhaPagamentoParcial({ cobranca, aoVoltar, aoFechar, aoMudar }: {
  cobranca: CobrancaResponse;
  /** Volta ao modal da cobrança. */
  aoVoltar: () => void;
  /** Fecha tudo. */
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const [pedidoId] = useState(novoUid);
  const [valor, setValor] = useState('');
  const [data, setData] = useState(() => dataParaTela(hoje));
  const [forma, setForma] = useState<FormaDePagamento>('PIX_DIRETO');
  const [observacao, setObservacao] = useState('');
  const [tentou, setTentou] = useState(false);
  const [doServidor, setDoServidor] = useState<Record<string, string>>({});
  const conta = useContaDaBaixa(forma);
  const refValor = useRef<TextInput>(null);
  const refData = useRef<TextInput>(null);

  const { enviar, enviando, recusa, limparRecusa, semRetorno, feita, destinoDoFoco } = useEnvioRepetivel((corpo: ParcialRequest) => registrarPagamentoParcial(cobranca.id, corpo));
  const mandar = (corpo: ParcialRequest) => enviar(corpo, (e) => {
    if (ehConflito(e) || MUDOU.includes(codigoApi(e) ?? '')) {
      avisar(ehConflito(e) ? avisoDeConflito('A cobrança foi alterada') : textoDoErro(e), 'neutro');
      aoMudar();
      aoFechar();
      return null;
    }
    const { campos, geral } = separarErros(e, ['valorCentavos', 'data']);
    setDoServidor(campos);
    focarPrimeiroComErro(campos, [['valorCentavos', refValor], ['data', refData]]);
    return geral;
  });

  const centavos = centavosDaTela(valor);
  const chavePedida = centavos === null || feita || semRetorno ? null : String(centavos);
  const chaveDaPrevia = useAtrasado(chavePedida, 400);
  const previa = useCarregar(chaveDaPrevia, (chave) => previaDoPagamentoParcial(cobranca.id, Number(chave)));
  // Enquanto a espera não passou ou a resposta é de outro valor, a tela diz "calculando" (nunca o número velho).
  const emDia = chavePedida !== null && chaveDaPrevia === chavePedida && !previa.carregando;
  const calculada = emDia && previa.dados ? parcialParaTela(previa.dados) : undefined;
  const erroDaPrevia = emDia && previa.erro ? separarErros(previa.erro, ['valorCentavos']) : undefined;
  const erroDoValor = doServidor.valorCentavos ?? erroDaPrevia?.campos.valorCentavos ?? null;

  const iso = dataDaTela(data);
  const problemaDaBaixa = validarBaixa({ data: iso, forma }, hoje);
  const editar = <T,>(definir: (v: T) => void) => (v: T) => { limparRecusa(); setDoServidor({}); definir(v); };

  const registrar = () => {
    setTentou(true);
    if (problemaDaBaixa || !iso) return refData.current?.focus();
    if (!calculada || centavos === null) return;
    mandar({ pedidoId, versao: cobranca.versao, valorCentavos: centavos, data: iso, forma, observacao: observacao.trim() || null, ...conta.noPedido });
  };
  const concluir = () => { aoMudar(); aoFechar(); };
  const voltar = () => {
    if (enviando) return;
    // Recusada ou sem resposta, a cobrança pode ter mudado: o modal por baixo precisa mostrar a de agora.
    if (erroDaPrevia?.geral || recusa || semRetorno) aoMudar();
    aoVoltar();
  };

  if (feita) {
    return (
      <Folha visivel titulo="Pagamento parcial registrado" aoFechar={concluir}
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar" aoTocar={concluir} />}>
        <View role="status" aria-live="polite">
          <Alerta tom="sucesso" texto={`${centavosParaTela(feita.recebimento.valorCentavos)} recebidos em ${dataParaTela(feita.recebimento.pagoEm)}. Nada foi cobrado nem enviado.`} />
        </View>
        <AntesEDepois antes={`${centavosParaTela(cobranca.valorCentavos)} em aberto`}
          depois={`${centavosParaTela(feita.cobranca.valorCentavos)} em aberto, vence ${dataParaTela(feita.cobranca.vencimento)}`} />
        <Texto variante="suave">{`Para desfazer, abra “${referenciaDaCobranca(feita.recebimento)}” nas cobranças pagas e escolha Desfazer baixa.`}</Texto>
      </Folha>
    );
  }

  if (semRetorno) {
    return (
      <Folha visivel titulo="Confira se o pagamento foi registrado" aoFechar={voltar} largura={480}
        rodape={(
          <>
            <Botao rotulo="Fechar e conferir" tipo="secundario" aoTocar={voltar} desabilitado={enviando} />
            <Botao ref={destinoDoFoco} rotulo="Tentar de novo" aoTocar={() => mandar(semRetorno)} carregando={enviando} />
          </>
        )}>
        <Alerta tom="atencao" texto={`A resposta não chegou, e os ${centavosParaTela(semRetorno.valorCentavos)} podem ter sido registrados. Tentar de novo repete o mesmo pedido: o que já foi registrado não entra outra vez.`} />
      </Folha>
    );
  }

  return (
    <Folha visivel titulo="Pagamento parcial" subtitulo={`${cobranca.alunoNome ?? '—'} · ${referenciaDaCobranca(cobranca)}`} aoFechar={voltar} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}><MensagemErro texto={recusa} /></View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Voltar" tipo="secundario" aoTocar={voltar} desabilitado={enviando} />
          <Botao rotulo="Registrar pagamento parcial" aoTocar={registrar} carregando={enviando} desabilitado={!calculada || !!erroDoValor}
            motivo={centavos === null ? 'Informe o valor recebido.' : erroDoValor ? 'Corrija o valor recebido.' : erroDaPrevia ? 'Veja o aviso acima.' : CALCULANDO} />
        </>
      )}>
      <CampoMoeda ref={refValor} mascara rotulo="Valor recebido" texto={valor} aoMudar={editar(setValor)} erro={erroDoValor}
        ajuda={`Parte dos ${centavosParaTela(cobranca.valorCentavos)} em aberto.`} />
      {chavePedida ? (
        <View style={estilos.bloco} aria-live="polite" aria-busy={!emDia}>
          {calculada ? (
            <>
              <AntesEDepois antes={calculada.antes} depois={calculada.depois} />
              {calculada.jaRecebido ? <Texto variante="suave">{calculada.jaRecebido}</Texto> : null}
              <ListaComIcones itens={comIcones(calculada.avisos, [CalendarClock, Link2])} compacta />
            </>
          ) : erroDaPrevia?.geral ? <MensagemErro texto={erroDaPrevia.geral} erro={previa.erro} tentarDeNovo={previa.recarregar} />
            : erroDaPrevia ? null : <Texto variante="suave">{CALCULANDO}</Texto>}
        </View>
      ) : null}
      <CampoData ref={refData} rotulo="Data do pagamento" valor={data} aoMudar={editar(setData)} erro={doServidor.data ?? (tentou ? problemaDaBaixa : null)} />
      <Escolha rotulo="Forma de pagamento" opcoes={FORMAS_MANUAIS.map((f) => ({ valor: f.valor, rotulo: f.rotulo }))} valor={forma} aoMudar={editar(setForma)} />
      {conta.campo}
      <Campo rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} linhas={3} maxLength={LIMITES.observacao} ajuda="Só a equipe vê; o aluno não." />
    </Folha>
  );
}

function AntesEDepois({ antes, depois }: { antes: string; depois: string }) {
  return (
    <CamposEmLinha>
      <CampoLeitura rotulo="Antes" valor={antes} numerico />
      <CampoLeitura rotulo="Depois" valor={depois} numerico />
    </CamposEmLinha>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1.5) } });

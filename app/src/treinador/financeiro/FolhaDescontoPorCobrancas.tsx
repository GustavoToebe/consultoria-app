import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ContratacaoResponse, DescontoPorNRequest, DescontoPorNResponse } from '../../api/financeiroTipos';
import { darDescontoPorCobrancas, previaDoDescontoPorCobrancas } from '../../api/rotas';
import { descontoDigitado, LIMITE_DO_MOTIVO_DO_AJUSTE, motivoParaEnvio, OPCOES_DO_MODO, type ModoDoDesconto } from '../../dominio/ajusteDeCobranca';
import {
  AVISO_DO_DESCONTO, confirmacaoDoDesconto, DESCONTO_REPETIDO, descontoParaTela, QUANTIDADES_DO_DESCONTO, textoDoDescontoPendente,
} from '../../dominio/descontoEParcial';
import { mascaraDeNumero } from '../../dominio/formatos';
import { novoUid } from '../../dominio/uid';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { CampoMoeda, ehConflito, useEnvioRepetivel } from './comum';

const CALCULANDO = 'Calculando o antes e o depois…';
const MENSAGEM_DO_CONFLITO = 'A contratação mudou desde que você abriu esta janela. Confira o plano e as cobranças antes de dar o desconto.';
const CAMPOS = ['valorCentavos', 'percentual'];
const opcoes = QUANTIDADES_DO_DESCONTO.map((n) => ({ valor: n as number, rotulo: String(n) }));

/**
 * Desconto nas próximas 1 a 12 mensalidades (02/01/2027, `docs/planos/financeiro-24-3-desconto-e-parcial.md`). A própria folha é
 * a confirmação: a prévia da API mostra cada mensalidade antes e depois, inclusive as que ainda vão ser geradas, e o que ela
 * mostrou vai junto no pedido. O `pedidoId` nasce ao abrir: sem resposta, tentar de novo reenvia o mesmo corpo.
 */
export function FolhaDescontoPorCobrancas({ contratacao, aoFechar, aoMudar }: {
  contratacao: ContratacaoResponse;
  aoFechar: () => void;
  /** Recarrega o cartão (contratações e cobranças). */
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const [pedidoId] = useState(novoUid);
  const [quantidade, setQuantidade] = useState(1);
  const [modo, setModo] = useState<ModoDoDesconto>('VALOR');
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');

  const { enviar, enviando, recusa, limparRecusa, semRetorno, feita, destinoDoFoco } = useEnvioRepetivel(
    (corpo: DescontoPorNRequest) => darDescontoPorCobrancas(contratacao.id, corpo).then((r) => { aoMudar(); return r; }),
  );

  const digitado = descontoDigitado(modo, texto);
  const pedido: DescontoPorNRequest | null = digitado.corpo ? { quantidade, ...digitado.corpo, versao: contratacao.versao } : null;
  const chavePedida = pedido && !feita && !semRetorno ? JSON.stringify(pedido) : null;
  const chaveDaPrevia = useAtrasado(chavePedida, 400);
  const previa = useCarregar(chaveDaPrevia, (chave) => previaDoDescontoPorCobrancas(contratacao.id, JSON.parse(chave)));
  // Enquanto a espera não passou ou a resposta é de outro desconto, a tela diz "calculando" (nunca o número velho).
  const emDia = chavePedida !== null && chaveDaPrevia === chavePedida && !previa.carregando;
  const calculada = emDia ? previa.dados : undefined;
  const erroDaPrevia = emDia ? previa.erro : undefined;
  const erros = erroDaPrevia ? separarErros(erroDaPrevia, CAMPOS) : undefined;
  const erroDoCampo = digitado.erro ?? erros?.campos.valorCentavos ?? erros?.campos.percentual ?? null;

  const editar = <T,>(definir: (v: T) => void) => (v: T) => { if (enviando) return; limparRecusa(); definir(v); };
  const mandar = (corpo: DescontoPorNRequest) => enviar(corpo, (e) => {
    aoMudar();
    if (ehConflito(e) || codigoApi(e) === 'DESCONTO_JA_EM_ANDAMENTO' || codigoApi(e) === 'PEDIDO_JA_USADO') {
      avisar(ehConflito(e) ? MENSAGEM_DO_CONFLITO : textoDoErro(e), 'neutro');
      aoFechar();
      return null;
    }
    // Algo mudou depois da prévia (uma cobrança paga, por exemplo): a conta é refeita.
    previa.recarregar();
    return separarErros(e, []).geral;
  });
  const fechar = () => {
    if (enviando) return;
    // Recusada, a contratação pode ter mudado de situação: o cartão precisa mostrar o que a mensagem manda fazer.
    if (erros?.geral || recusa || semRetorno) aoMudar();
    aoFechar();
  };

  if (feita) {
    const pendente = feita.contratacao?.desconto;
    return (
      <Folha visivel titulo={feita.repetido ? 'Desconto já aplicado' : 'Desconto dado'} aoFechar={aoFechar}
        rodape={<Botao ref={destinoDoFoco} rotulo="Fechar" aoTocar={aoFechar} />}>
        <View style={estilos.bloco}>
          <View role="status" aria-live="polite">
            <Alerta tom="sucesso" texto={feita.repetido ? `${DESCONTO_REPETIDO} Nada foi aplicado de novo.` : 'Desconto registrado. Nada foi cobrado nem enviado.'} />
          </View>
          {/* Sem o total: ao gravar, a API devolve só as já geradas, e a soma não bateria com a da prévia. */}
          {feita.cobrancas.length > 0 ? <AntesEDepois resposta={feita} semTotal /> : null}
          {pendente ? <Texto>{textoDoDescontoPendente(pendente)}</Texto> : null}
        </View>
      </Folha>
    );
  }

  if (semRetorno) {
    return (
      <Folha visivel titulo="Confira se o desconto foi dado" aoFechar={fechar} largura={480}
        rodape={(
          <>
            <Botao rotulo="Fechar e conferir" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
            <Botao ref={destinoDoFoco} rotulo="Tentar de novo" aoTocar={() => mandar(semRetorno)} carregando={enviando} />
          </>
        )}>
        <Alerta tom="atencao" texto="A resposta não chegou, e o desconto pode ter sido dado. Tentar de novo repete o mesmo pedido: o desconto não entra duas vezes." />
      </Folha>
    );
  }

  const motivoDoBotao = !texto.trim() ? 'Informe o desconto para ver o antes e o depois.' : erroDoCampo ? 'Corrija o desconto.' : erroDaPrevia ? 'Veja o aviso acima.' : CALCULANDO;
  return (
    <Folha visivel titulo="Desconto nas próximas mensalidades" aoFechar={fechar} telaCheiaNoCelular
      statusDoRodape={recusa ? <View ref={destinoDoFoco} tabIndex={-1}>{recusa === erros?.geral ? null : <MensagemErro texto={recusa} />}</View> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} desabilitado={enviando} />
          <Botao rotulo={`Dar desconto em ${quantidade} ${quantidade === 1 ? 'mensalidade' : 'mensalidades'}`} carregando={enviando} desabilitado={!calculada} motivo={motivoDoBotao}
            aoTocar={() => { if (calculada && pedido) mandar(confirmacaoDoDesconto({ ...pedido, ...motivoParaEnvio(motivo) }, calculada, pedidoId)); }} />
        </>
      )}>
      <View style={estilos.bloco}>
        <Texto variante="suave">{AVISO_DO_DESCONTO}</Texto>
        <Escolha rotulo="Quantas mensalidades" opcoes={opcoes} valor={quantidade} aoMudar={editar(setQuantidade)} />
        <Escolha rotulo="Desconto em" opcoes={[...OPCOES_DO_MODO]} valor={modo} distribuida aoMudar={editar((m: ModoDoDesconto) => { setModo(m); setTexto(''); })} />
        {modo === 'VALOR' ? (
          <CampoMoeda rotulo="Valor do desconto" texto={texto} mascara erro={erroDoCampo} aoMudar={editar(setTexto)} ajuda="Em cada mensalidade." />
        ) : (
          <Campo numerico rotulo="Percentual do desconto" valor={texto} aoMudar={editar((t: string) => setTexto(mascaraDeNumero(t, 2)))} sufixo="%" placeholder="0,00"
            keyboardType="decimal-pad" inputMode="decimal" maxLength={6} erro={erroDoCampo} ajuda="Em cada mensalidade. De 0,01 a 100, com até 2 casas." />
        )}
        {chavePedida ? (
          <View style={estilos.bloco} aria-busy={!emDia}>
            {calculada ? <AntesEDepois resposta={calculada} /> : erroDaPrevia ? (
              ehConflito(erroDaPrevia) ? <MensagemErro texto={MENSAGEM_DO_CONFLITO} acao={{ rotulo: 'Recarregar', aoTocar: aoMudar }} />
                : erros?.geral ? <MensagemErro texto={erros.geral} erro={erroDaPrevia} tentarDeNovo={previa.recarregar} /> : null
            ) : <><Texto variante="suave" role="status">{CALCULANDO}</Texto><Esqueleto /></>}
          </View>
        ) : null}
        <Campo rotulo="Motivo (opcional)" valor={motivo} linhas={3} maxLength={LIMITE_DO_MOTIVO_DO_AJUSTE} aoMudar={editar(setMotivo)} ajuda="Só a equipe vê; o aluno não." />
      </View>
    </Folha>
  );
}

/** Cada mensalidade e o total, antes e depois, como a API devolveu (prévia ou feito). */
function AntesEDepois({ resposta, semTotal }: { resposta: DescontoPorNResponse; semTotal?: boolean }) {
  const { linhas, totalAntes, totalDepois } = descontoParaTela(resposta);
  return (
    <>
      <View style={estilos.grupo}>
        <Texto variante="secao" nivel={3}>Antes e depois</Texto>
        <Tabela rotulo="Mensalidades, antes e depois" linhas={linhas} chave={(l) => l.chave} larguraMinima={280} colunas={[
          { chave: 'competencia', titulo: 'Competência', principal: true, largura: 104, render: (l) => <Texto numerico style={estilos.forte}>{l.competencia}</Texto> },
          { chave: 'antes', titulo: 'Antes', flex: 1, alinhar: 'direita', render: (l) => <Texto variante="suave" numerico>{l.antes}</Texto> },
          { chave: 'depois', titulo: 'Depois', flex: 1, alinhar: 'direita', render: (l) => <Texto numerico>{l.depois}</Texto> },
        ]} detalhe={(l) => <Texto variante="pequeno">{[`Vence ${l.vencimento}.`, l.aindaVaiSerGerada ? 'Ainda vai ser gerada.' : null, l.aviso].filter(Boolean).join(' ')}</Texto>} />
      </View>
      {semTotal ? null : (
        <CamposEmLinha>
          <CampoLeitura rotulo="Total antes" valor={totalAntes} numerico />
          <CampoLeitura rotulo="Total depois" valor={totalDepois} numerico />
        </CamposEmLinha>
      )}
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
  forte: { fontFamily: fontes.monoSemi },
});

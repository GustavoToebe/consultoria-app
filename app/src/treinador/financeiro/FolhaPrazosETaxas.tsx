import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { buscarTaxasOvertrainingPay, type TaxasOvertrainingPayResponse } from '../../api/financeiroOvertrainingPay';
import { formatarPercentualBps } from '../../dominio/checkoutTransparente';
import { centavosDaTela, centavosParaCampo, centavosParaTela, dataHoraParaTela } from '../../dominio/formatos';
import {
  prazoParaTela, simularForma, taxaDaForma, taxaParaTela, type FormaDeRecebimento, type TaxaDoAsaas,
} from '../../dominio/simulacaoDeTaxasAsaas';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Divisor } from '../../ui/Divisor';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { LinhaDeDado, ListaDeDados, SubtituloDeDados } from '../../ui/ListaDeDados';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CampoMoeda } from './comum';

/** Exemplo de partida da simulação (R$ 100,00): é o valor da cobrança, nunca uma taxa. */
const VALOR_DE_EXEMPLO = 10_000;

/** Como o aluno paga. O cartão é só o crédito à vista: a cobrança do app não tem parcelas (`AsaasCliente.criarCobranca`). */
const FORMAS: readonly { titulo: string; forma: FormaDeRecebimento; nota?: string }[] = [
  { titulo: 'Cartão', forma: 'CREDITO_1X', nota: 'Crédito à vista, na página de pagamento do Asaas. A cobrança do app não é parcelada.' },
  { titulo: 'Pix', forma: 'PIX' },
  { titulo: 'Boleto', forma: 'BOLETO' },
];

/** Como o saldo sai da conta Asaas; o código é o da linha da Central. */
const TRANSFERENCIAS = [{ titulo: 'Por Pix', codigo: 'PIX_SAIDA' }, { titulo: 'Por TED', codigo: 'TED' }] as const;

const taxaComUnidade = (taxa: TaxaDoAsaas) => [taxaParaTela(taxa), taxa.unidade].filter(Boolean).join(' ');

/**
 * Folha "Prazos e taxas" do Overtraining Pay: quanto sobra de cada cobrança e em quantos dias cai, por forma de pagamento.
 * Tudo vem da Central pela API; o que ela não trouxe aparece como "—" (`docs/planos/overtraining-pay-taxas-21-12.md`).
 */
export function FolhaPrazosETaxas({ visivel, aoFechar }: { visivel: boolean; aoFechar: () => void }) {
  // Busca a cada abertura: a taxa pode ter mudado na Central.
  const { dados, erro, carregando, recarregar } = useCarregar(visivel ? 'taxas-overtraining-pay' : null, buscarTaxasOvertrainingPay);
  return (
    <Folha visivel={visivel} titulo="Prazos e taxas" subtitulo="Overtraining Pay, processado pelo Asaas" aoFechar={aoFechar} largura={LARGURA_FOLHA}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto texto="Carregando prazos e taxas" cartoes={2} /> : null}
      {dados ? <Simulacao dados={dados} carregando={carregando} aoTentarDeNovo={recarregar} /> : null}
    </Folha>
  );
}

function Simulacao({ dados, carregando, aoTentarDeNovo }: { dados: TaxasOvertrainingPayResponse; carregando: boolean; aoTentarDeNovo: () => void }) {
  const [texto, setTexto] = useState(() => centavosParaCampo(VALOR_DE_EXEMPLO));
  const valor = centavosDaTela(texto) ?? 0;
  const { taxas, split } = dados;
  const simulacoes = FORMAS.map((f) => ({ ...f, taxa: taxaDaForma(taxas, f.forma), conta: simularForma(valor, f.forma, taxas, split) }));
  const abate = simulacoes.some((s) => s.conta?.abatimentoNaMensalidade);

  return (
    <View style={estilos.corpo}>
      {dados.disponivel ? null : (
        <Alerta tom="atencao" texto={dados.aviso ?? 'Não foi possível ler as taxas agora.'}>
          <LinhaDeAcoes style={estilos.acaoDoAviso}>
            <Botao rotulo="Tentar de novo" tipo="secundario" carregando={carregando} aoTocar={aoTentarDeNovo} />
          </LinhaDeAcoes>
        </Alerta>
      )}
      <CampoMoeda rotulo="Quanto o aluno paga" texto={texto} aoMudar={setTexto} mascara
        ajuda={valor > 0 ? 'Mude o valor para simular outra cobrança.' : 'Informe um valor para ver quanto você recebe.'} />

      <View>
        {simulacoes.map(({ titulo, forma, nota, taxa, conta }) => {
          const recebe = centavosParaTela(conta?.voceRecebeCentavos);
          return (
            <View key={forma}>
              <SecaoRecolhivel titulo={titulo} seta="na-borda" rotuloAcessivel={`${titulo}, você recebe ${recebe}`}
                aoLadoDoTitulo={<Texto variante="suave">você recebe <Texto variante="subtitulo" numerico>{recebe}</Texto></Texto>}>
                <View style={estilos.secao}>
                  {nota ? <Texto variante="suave">{nota}</Texto> : null}
                  <ListaDeDados>
                    <LinhaDeDado rotulo="Taxa do Asaas" valor={centavosParaTela(conta?.taxaDoAsaasCentavos)} numerico nota={taxa ? taxaComUnidade(taxa) : undefined} />
                    {conta && conta.retencaoCentavos > 0 ? (
                      <LinhaDeDado rotulo="Taxa da plataforma" valor={centavosParaTela(conta.retencaoCentavos)} numerico nota={`${formatarPercentualBps(split.percentualBps)} por cobrança`} />
                    ) : null}
                    <LinhaDeDado rotulo="Prazo para receber" valor={prazoParaTela(taxa?.prazoDias)} numerico />
                  </ListaDeDados>
                </View>
              </SecaoRecolhivel>
              <Divisor />
            </View>
          );
        })}
        <SecaoRecolhivel titulo="Transferência" seta="na-borda">
          <View style={estilos.secao}>
            <Texto variante="suave">Custo para enviar o saldo da sua conta Asaas para o seu banco. Não entra na simulação acima.</Texto>
            <ListaDeDados>
              {TRANSFERENCIAS.flatMap(({ titulo, codigo }) => {
                const taxa = taxas.find((t) => t.codigo === codigo) ?? null;
                return [
                  <SubtituloDeDados key={codigo}>{titulo}</SubtituloDeDados>,
                  <LinhaDeDado key={`${codigo}-custo`} rotulo="Custo" valor={taxa ? taxaComUnidade(taxa) : null} numerico
                    nota={taxa?.franquiaMensal ? `As primeiras ${taxa.franquiaMensal} do mês são grátis.` : undefined} />,
                  <LinhaDeDado key={`${codigo}-prazo`} rotulo="Prazo para cair no banco" valor={prazoParaTela(taxa?.prazoDias)} numerico />,
                ];
              })}
            </ListaDeDados>
          </View>
        </SecaoRecolhivel>
      </View>

      {abate ? (
        <Texto variante="suave">A mensalidade da sua consultoria também é abatida das cobranças. Esse desconto depende da fatura do mês e não entra na simulação.</Texto>
      ) : null}
      {dados.disponivel ? (
        <Texto variante="pequeno">
          {[dados.aviso, dados.atualizadoEm ? `Atualizado em ${dataHoraParaTela(dados.atualizadoEm)}.` : null].filter(Boolean).join(' ')}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  secao: { gap: espaco(1.5), paddingBottom: espaco(2) },
  acaoDoAviso: { paddingTop: espaco(1) },
});

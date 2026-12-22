import * as Clipboard from 'expo-clipboard';
import { Copy, Link } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { InscricaoDetalhe, ProvedorDoLink } from '../../api/inscricoesTipos';
import { cancelarLinkDaInscricao, gerarLinkDaInscricao } from '../../api/rotas';
import { erroCpfPagador, mascaraCpf, somenteDigitos } from '../../dominio/checkoutTransparente';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { motivoSemValor, propostaMudouDepoisDoLink, PROVEDORES_DO_LINK, seloDoLink, valorDoLink } from '../../dominio/linkDoInteressado';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import type { Executar } from './executar';

/**
 * Link de pagamento antes do aceite: gerar, copiar e cancelar. O valor é o da proposta (ou o do plano), decidido no servidor, e
 * quem confirma o pagamento é o provedor. Some quando a consultoria não recebe online e nunca houve link.
 */
export function LinkDePagamento({ dados, executar, ocupado }: { dados: InscricaoDetalhe; executar: Executar; ocupado: string | null }) {
  const { pode } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [painel, setPainel] = useState<'gerar' | 'cancelar' | null>(null);
  const [escolhido, setEscolhido] = useState<ProvedorDoLink | null>(null);
  const [cpf, setCpf] = useState('');
  const link = dados.cobrancaOnline;
  const provedores = dados.provedoresDoLink;
  const aberto = link?.situacao === 'ABERTA';
  if (!link && provedores.length === 0) return null;

  const provedor = escolhido && provedores.includes(escolhido) ? escolhido : provedores[0];
  const pedeCpf = provedor === 'ASAAS';
  const semValor = motivoSemValor(dados);
  const erroDoCpf = pedeCpf ? erroCpfPagador(cpf) : null;
  const selo = link ? seloDoLink(link.situacao) : null;

  const gerar = () => {
    setPainel(null);
    executar('link', () => gerarLinkDaInscricao(dados.id, { versao: dados.versao, provedor, cpfPagador: pedeCpf ? somenteDigitos(cpf) : null }),
      'Link de pagamento gerado. Copie e envie para a pessoa.', () => setCpf(''));
  };
  const cancelar = () => {
    setPainel(null);
    if (link) executar('link', () => cancelarLinkDaInscricao(dados.id, link.id), 'Link cancelado.');
  };
  const copiar = () => {
    Clipboard.setStringAsync(link?.urlPagamento ?? '').then(
      () => avisar('Link copiado.', 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  return (
    <View style={[estilos.bloco, { borderTopColor: cores.divisor }]}>
      <View style={estilos.titulo}>
        <Texto variante="secao" nivel={3}>Pagamento online</Texto>
        {selo ? <Selo texto={selo.texto} tipo={selo.tipo} /> : null}
      </View>
      {link && link.situacao === 'PAGA' ? (
        <Texto variante="pequeno">
          {`${centavosParaTela(link.valorCentavos)} pagos em ${dataParaTela(link.pagaEm)}, pela ${PROVEDORES_DO_LINK[link.provedor]}.`}
        </Texto>
      ) : null}
      {link && aberto ? (
        <>
          <Texto variante="pequeno">
            {`Link de ${centavosParaTela(link.valorCentavos)}, pela ${PROVEDORES_DO_LINK[link.provedor]}. Quando a pessoa pagar, esta inscrição muda sozinha para Pago online.`}
          </Texto>
          <View style={[estilos.caixa, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
            <Texto selectable variante="pequeno" cor={cores.texto} accessibilityLabel="Link de pagamento">{link.urlPagamento}</Texto>
          </View>
          {propostaMudouDepoisDoLink(dados) ? (
            <Texto variante="pequeno" cor={cores.atencao}>
              {`A proposta agora é de ${centavosParaTela(dados.proposta.valorCentavos)}. O link não muda: cancele e gere outro.`}
            </Texto>
          ) : null}
        </>
      ) : null}
      {link?.paraConferir ? (
        <Texto variante="pequeno" cor={cores.atencao}>Um pagamento desta pessoa precisa de conferência. Veja em Financeiro, Para conferir.</Texto>
      ) : null}
      {aberto ? (
        <LinhaDeAcoes>
          {pode('INSCRICAO_ALTERAR') && pode('FINANCEIRO_ALTERAR') ? (
            <Botao rotulo="Cancelar link" tipo="perigoTexto" aoTocar={() => setPainel('cancelar')} desabilitado={!!ocupado} />
          ) : null}
          <Botao rotulo="Copiar link" tipo="secundario" Icone={Copy} aoTocar={copiar} />
        </LinhaDeAcoes>
      ) : provedores.length > 0 ? (
        <>
          {semValor ? <Texto variante="pequeno">{semValor}</Texto> : null}
          <LinhaDeAcoes>
            <Botao rotulo="Gerar link de pagamento" tipo="secundario" Icone={Link} aoTocar={() => setPainel('gerar')}
              carregando={ocupado === 'link'} desabilitado={!!semValor || !!ocupado} motivo={semValor ?? undefined} />
          </LinhaDeAcoes>
        </>
      ) : null}

      <PainelConfirmacao visivel={painel === 'gerar'} titulo="Gerar link de pagamento?"
        mensagem={`Um link para a pessoa pagar ${valorDoLink(dados)}. O app não envia nada: você copia e manda.`}
        rotuloConfirmar="Gerar link" aoConfirmar={gerar} aoCancelar={() => setPainel(null)} desabilitado={!!erroDoCpf} motivo={erroDoCpf ?? undefined}>
        {provedores.length > 1 ? (
          <Escolha rotulo="Receber por" opcoes={provedores.map((p) => ({ valor: p, rotulo: PROVEDORES_DO_LINK[p] }))} valor={provedor} aoMudar={setEscolhido} />
        ) : null}
        {pedeCpf ? (
          <Campo rotulo="CPF de quem vai pagar" valor={cpf} aoMudar={(t) => setCpf(mascaraCpf(t))} erro={somenteDigitos(cpf).length === 11 ? erroDoCpf : null}
            ajuda="O Overtraining Pay exige o CPF para emitir a cobrança. Ele não fica guardado na inscrição." placeholder="000.000.000-00"
            keyboardType="number-pad" autoComplete="off" />
        ) : null}
      </PainelConfirmacao>
      <PainelConfirmacao visivel={painel === 'cancelar' && aberto} titulo="Cancelar o link?" perigo
        mensagem={link?.provedor === 'INFINITEPAY'
          ? 'A InfinitePay não desativa um link já criado. Se a pessoa pagar por ele mesmo assim, o valor fica em Para conferir, no Financeiro. Avise a pessoa.'
          : 'A cobrança é apagada e a pessoa não consegue mais pagar por este link.'}
        rotuloConfirmar="Cancelar link" rotuloCancelar="Voltar" aoConfirmar={cancelar} aoCancelar={() => setPainel(null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1), borderTopWidth: 1, paddingTop: espaco(1.5) },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  caixa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
});

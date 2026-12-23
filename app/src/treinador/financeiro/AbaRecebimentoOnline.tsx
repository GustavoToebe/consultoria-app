import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { buscarOvertrainingPay } from '../../api/financeiroOvertrainingPay';
import type { RecebimentoOnline } from '../../api/financeiroTipos';
import { buscarRecebimentoOnline } from '../../api/rotas';
import { validarRecebimentoOnline } from '../../dominio/financeiro';
import { arranjoDoRecebimento, descricaoDasIntegracoes, type LugarDaAba } from '../../dominio/recebimento';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { AvisoDaChaveGravada, useChaveConferida } from './AvisoDaChave';
import { CartaoFormasDeRecebimento } from './CartaoFormasDeRecebimento';
import { PREENCHER_A_COLUNA } from './ColunasDoRecebimento';
import { HomologacaoOvertrainingPay } from './HomologacaoOvertrainingPay';
import { InfinitePayConfiguracao } from './InfinitePayConfiguracao';
import { estiloDoCartaoDaIntegracao, IntegracoesExternas } from './IntegracoesExternas';
import { KiwifyConfiguracao } from './KiwifyConfiguracao';
import { ProvedorDoSalvar, RodapeDoRecebimento } from './SalvarDoRecebimento';

/**
 * Aba Recebimento (pedido do Gustavo, 28/11; mesma altura em 30/11; sem faixa vazia em 08/12): da faixa larga em diante, três
 * colunas, formas de recebimento (480) | o meio, com a homologação do Overtraining Pay em cima e as integrações
 * externas embaixo (as que estão na instalação, lado a lado quando cabem dois cartões de 480) | "O que o aluno vê" (400), as integrações na altura do conteúdo (15/12); abaixo,
 * uma coluna na ordem formas, homologação, integrações, prévia (`arranjoDoRecebimento`; dentro de Configurações,
 * `lugar="configuracoes"`, as três colunas entram sempre que a largura útil as comporta). As integrações só recolhem no celular.
 * Aqui moram as buscas das integrações (cada uma com o próprio endpoint) e o rodapé único: qualquer alteração faz aparecer
 * "Alterações não salvas · Descartar · Salvar", que salva em sequência só o que mudou (`SalvarDoRecebimento`).
 */
export function AbaRecebimentoOnline({ podeAlterar, lugar = 'financeiro' }: { podeAlterar: boolean; lugar?: LugarDaAba }) {
  const { recebimentoOnlineHabilitado, overtrainingPayHabilitado, kiwifyHabilitada } = useSessao();
  const { faixa, largura } = useAreaDaTela();
  const arranjo = arranjoDoRecebimento(faixa, largura, lugar);
  const carga = useCarregar(recebimentoOnlineHabilitado ? 'recebimento-online' : null, () => buscarRecebimentoOnline());
  const cargaOvertrainingPay = useCarregar(overtrainingPayHabilitado ? 'overtraining-pay' : null, () => buscarOvertrainingPay());
  const { dados } = carga;
  const otDados = cargaOvertrainingPay.dados;
  const refDaTag = useRef<TextInput>(null);
  // A InfiniteTag no campo, para "O que o aluno vê" mudar antes de salvar. Só em memória; salvar, remover ou recarregar a esquece.
  const [tagNaTela, setTagNaTela] = useState<string | null>(null);
  const tagNaoSalva = tagNaTela !== null && tagNaTela !== (dados?.infiniteTag ?? '')
    ? { valida: validarRecebimentoOnline({ infiniteTag: tagNaTela }).infiniteTag === null } : null;
  // Só vale no celular, onde as integrações recolhem (nascem recolhidas).
  const [integracoesAbertas, setIntegracoesAbertas] = useState(false);
  // Defeito de 28/11 (o navegador gravava a senha do login como API Key): com chave gravada, o aviso de conferir fica à vista,
  // fora do que recolhe, até "Já conferi" ou até salvar uma chave nova.
  const chaveDaInfinitePay = useChaveConferida('infinitepay');
  const doCartao = estiloDoCartaoDaIntegracao(arranjo.integracoesLadoALado);
  // O aviso é da InfinitePay: no topo do cartão dela, sem atravessar a linha dos dois cartões nem empurrar a Kiwify. No celular,
  // onde as integrações recolhem, fica fora delas, à vista com a seção fechada.
  const avisoDaChave = recebimentoOnlineHabilitado ? (
    <AvisoDaChaveGravada integracao="infinitepay" podeAlterar={podeAlterar} chaveGravada={dados?.apiKeyConfigurada === true}
      conferido={chaveDaInfinitePay.conferido} aoConferir={chaveDaInfinitePay.conferir} />
  ) : null;

  const temIntegracoes = recebimentoOnlineHabilitado || kiwifyHabilitada;
  const homologacao = overtrainingPayHabilitado ? (
    <>
      {cargaOvertrainingPay.erro ? (
        <MensagemErro
          texto={codigoApi(cargaOvertrainingPay.erro) === 'OVERTRAINING_PAY_INDISPONIVEL'
            ? 'O Overtraining Pay não está disponível agora.'
            : textoDoErro(cargaOvertrainingPay.erro)}
          erro={cargaOvertrainingPay.erro}
          tentarDeNovo={cargaOvertrainingPay.recarregar}
        />
      ) : null}
      {!otDados && cargaOvertrainingPay.carregando ? <Esqueleto /> : null}
      {otDados ? (
        <HomologacaoOvertrainingPay
          key={otDados.versao ?? 'novo'}
          // Sem integrações embaixo, é o último cartão da coluna do meio: estica até o fim da linha nas três colunas.
          style={temIntegracoes ? undefined : PREENCHER_A_COLUNA}
          preencher={!temIntegracoes}
          abreColunas={arranjo.tresColunas}
          dados={otDados}
          podeAlterar={podeAlterar}
          aoMudar={cargaOvertrainingPay.definir}
          aoRecarregar={cargaOvertrainingPay.recarregar}
        />
      ) : null}
    </>
  ) : undefined;

  const integracoes = temIntegracoes ? (
    <IntegracoesExternas
      recolhem={arranjo.integracoesRecolhem}
      aberta={integracoesAbertas}
      aoAlternar={() => setIntegracoesAbertas((v) => !v)}
      ladoALado={arranjo.integracoesLadoALado}
      descricao={descricaoDasIntegracoes({ infinitePay: recebimentoOnlineHabilitado, kiwify: kiwifyHabilitada, overtrainingPay: overtrainingPayHabilitado })}
      aviso={arranjo.integracoesRecolhem ? avisoDaChave : null}
    >
      {recebimentoOnlineHabilitado ? (
        <InfinitePayConfiguracao dados={dados} erro={carga.erro} carregando={carga.carregando}
          recarregar={() => { setTagNaTela(null); carga.recarregar(); }} definir={(novo: RecebimentoOnline) => { setTagNaTela(null); carga.definir(novo); }}
          podeAlterar={podeAlterar} refDaTag={refDaTag} aoMudarTag={setTagNaTela} aoSalvarChaveNova={chaveDaInfinitePay.conferir}
          aviso={arranjo.integracoesRecolhem ? null : avisoDaChave} style={doCartao} abreColunas={arranjo.tresColunas} />
      ) : null}
      {/* Só com a Kiwify ligada na plataforma (o próprio cartão ainda confere e some com o 503). */}
      <KiwifyConfiguracao podeAlterar={podeAlterar} style={doCartao} abreColunas={arranjo.tresColunas} />
    </IntegracoesExternas>
  ) : null;

  return (
    <ProvedorDoSalvar>
      <View style={estilos.coluna}>
        <CartaoFormasDeRecebimento
          podeAlterar={podeAlterar}
          comInfinitePay={recebimentoOnlineHabilitado}
          infinitePayConfigurada={dados?.configurado}
          tagNaoSalva={tagNaoSalva}
          comOvertrainingPay={overtrainingPayHabilitado}
          overtrainingPayAtivo={otDados?.situacao === 'ATIVA'}
          overtrainingPaySituacao={otDados?.situacao}
          homologacao={homologacao}
          integracoes={integracoes}
          tresColunas={arranjo.tresColunas}
          // Ligar a InfinitePay sem a InfiniteTag, ou o link da prévia, leva o foco ao campo que falta (no celular, abre antes as integrações).
          aoIrParaATag={() => {
            setIntegracoesAbertas(true);
            requestAnimationFrame(() => refDaTag.current?.focus());
          }}
        />
        {podeAlterar ? <RodapeDoRecebimento /> : null}
      </View>
    </ProvedorDoSalvar>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2), width: '100%' },
});

import { router } from 'expo-router';
import { CreditCard, LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { resumoDaConta, type ResumoDaConta } from '../../api/assinatura';
import { LINK_TESTE_JA_USADO, TEXTO_TESTE_JA_USADO, TITULO_TESTE_JA_USADO } from '../../dominio/cadastroDeTreinador';
import { pagarPermitidoNaPlataforma, plataformaDoApp } from '../../dominio/financeiro';
import { CONTATO_DO_SUPORTE } from '../../dominio/produto';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { LARGURA_PUBLICA, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CONTRATAR_E_PAGAR_NO_APP } from './CartaoAssinar';
import { BotaoDoSuporte, EscolhaDePlano } from './EscolhaDePlano';

/** Os três planos lado a lado. */
const LARGURA_COM_PLANOS = 880;

/**
 * Tela cheia do Administrador quando o teste de 7 dias acabou (`GET /eu` com `bloqueio.motivo = TESTE_ENCERRADO`): sem menu,
 * no lugar de qualquer tela do treinador, com o que ele montou (só contagem, `GET /minha-conta/resumo`; falhou, sem números),
 * os planos, "Contratar pelo WhatsApp", o suporte e o Sair. No celular sem a chave de pagamento da plataforma (regra das
 * lojas), sem plano nem preço: só o suporte. Com o fluxo online ligado, o botão leva à Minha conta, onde se assina e paga.
 * Quando a Central disse que o e-mail já tinha usado o teste grátis (`bloqueio.testeJaUsado`, decisão 8 de
 * `docs/planos/cadastro-em-teste.md`), a tela diz isso e o suporte vira o WhatsApp da equipe com a mensagem pronta.
 * A mesma tela vale para a assinatura em atraso (`ATRASO_PAGAMENTO`), com o texto e o botão do pagamento.
 */
export function TelaTesteEncerrado() {
  const { marca, sair, testeJaUsado, pagamentoAtrasado, pagarNoIos, pagarNoAndroid } = useSessao();
  const { avisar } = useAviso();
  const [saindo, setSaindo] = useState(false);
  const acabou = !pagamentoAtrasado && !testeJaUsado;
  const aqui = pagarPermitidoNaPlataforma(plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid });
  const comPlanos = acabou && aqui && !CONTRATAR_E_PAGAR_NO_APP;
  // Só no fim do teste: no atraso a API não abre a rota.
  const resumo = useCarregar(acabou ? 'resumo-da-conta' : null, () => resumoDaConta());

  const falarPeloWhatsApp = () => {
    void Linking.openURL(LINK_TESTE_JA_USADO).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  const sairDaConta = () => {
    setSaindo(true);
    void sair().finally(() => setSaindo(false));
  };

  const titulo = pagamentoAtrasado ? 'Pagamento em atraso' : testeJaUsado ? TITULO_TESTE_JA_USADO
    : 'Seu teste acabou. Tudo que você montou está guardado.';
  const subtitulo = pagamentoAtrasado ? 'Regularize a fatura vencida para liberar o acesso. Seus alunos e dados continuam guardados.'
    : testeJaUsado ? TEXTO_TESTE_JA_USADO
      : aqui ? 'Escolha um plano para voltar de onde parou.' : 'Fale com o suporte para voltar de onde parou.';
  const contato = CONTATO_DO_SUPORTE ? (
    <Texto variante="pequeno" style={comPlanos ? undefined : estilos.centro} selectable>{`Suporte: ${CONTATO_DO_SUPORTE}`}</Texto>
  ) : null;

  return (
    <TelaPublica marca={marca} titulo={titulo} subtitulo={subtitulo} largura={comPlanos ? LARGURA_COM_PLANOS : LARGURA_PUBLICA}>
      {acabou && resumo.dados && resumo.dados.alunos !== null ? <Montado resumo={resumo.dados} /> : null}
      {comPlanos ? (
        <EscolhaDePlano resumo={resumo.dados ?? null} outraAcao={(cheio) => <BotaoDoSuporte cheio={cheio} />} />
      ) : (
        <Cartao>
          <View style={estilos.acoes}>
            {pagamentoAtrasado || (acabou && aqui) ? (
              <Botao rotulo={pagamentoAtrasado ? 'Ver faturas' : 'Escolher um plano'} Icone={CreditCard} tipo="secundario" cheio
                aoTocar={() => router.push('/treinador/minha-conta')} />
            ) : null}
            {testeJaUsado ? (
              <Botao rotulo="Falar com a gente" rotuloAcessivel="Falar com a gente pelo WhatsApp" Icone={IconeWhatsApp} tipo="secundario" cheio
                aoTocar={falarPeloWhatsApp} />
            ) : <BotaoDoSuporte cheio />}
          </View>
          {contato}
        </Cartao>
      )}
      {comPlanos ? contato : null}
      <View style={comPlanos ? estilos.sairAEsquerda : estilos.sair}>
        <Botao rotulo="Sair" Icone={LogOut} tipo="fantasma" carregando={saindo} aoTocar={sairDaConta} />
      </View>
    </TelaPublica>
  );
}

/** O que a consultoria já montou. */
function Montado({ resumo }: { resumo: ResumoDaConta }) {
  return (
    <GradeDeIndicadores minimo={96} vao={espaco(1)}>
      {resumo.alunos === null ? null : <CartaoDeIndicador rotulo="Alunos" valor={String(resumo.alunos)} tamanho="medio" tabular />}
      {resumo.treinos === null ? null : <CartaoDeIndicador rotulo="Treinos" valor={String(resumo.treinos)} tamanho="medio" tabular />}
      {resumo.dietas === null ? null : <CartaoDeIndicador rotulo="Dietas" valor={String(resumo.dietas)} tamanho="medio" tabular />}
    </GradeDeIndicadores>
  );
}

const estilos = StyleSheet.create({
  acoes: { gap: espaco(1.5) },
  centro: { textAlign: 'center' },
  sair: { alignItems: 'center' },
  sairAEsquerda: { alignItems: 'flex-start' },
});

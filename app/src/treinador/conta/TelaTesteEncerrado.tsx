import { router } from 'expo-router';
import { CreditCard, LogOut, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { LINK_TESTE_JA_USADO, TEXTO_TESTE_JA_USADO, TITULO_TESTE_JA_USADO } from '../../dominio/cadastroDeTreinador';

import { avisoSemEmail } from '../../dominio/emailDeEntrada';
import { CONTATO_DO_SUPORTE } from '../../dominio/produto';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { abrirEmailDoSuporte } from '../../ui/abrirEmailDoSuporte';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { IconeWhatsApp } from '../../ui/IconeWhatsApp';
import { TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';

/**
 * Tela cheia do Administrador quando o teste de 7 dias acabou (`GET /eu` com `bloqueio.motivo = TESTE_ENCERRADO`): sem menu,
 * no lugar de qualquer tela do treinador, com dois caminhos do mesmo peso (assinar pela Minha conta, a única área que a API
 * ainda abre, ou falar com o suporte por e-mail) e o Sair. Nada de cobrança ou valor aqui. No celular sem a chave de pagamento
 * da plataforma (regra das lojas), fica só o suporte. Quando a Central disse que o e-mail já tinha usado o teste grátis
 * (`bloqueio.testeJaUsado`, decisão 8 de `docs/planos/cadastro-em-teste.md`), a tela diz isso e o suporte vira o WhatsApp da
 * equipe com a mensagem pronta.
 * A mesma tela vale para a assinatura em atraso (`ATRASO_PAGAMENTO`), com o texto e o botão do pagamento.
 */
export function TelaTesteEncerrado() {
  const { marca, sair, testeJaUsado, pagamentoAtrasado } = useSessao();
  const { avisar } = useAviso();
  const [saindo, setSaindo] = useState(false);

  const falarComOSuporte = () => {
    void abrirEmailDoSuporte().then((abriu) => {
      if (!abriu && CONTATO_DO_SUPORTE) avisar(avisoSemEmail(CONTATO_DO_SUPORTE), 'neutro');
    });
  };
  const falarPeloWhatsApp = () => {
    void Linking.openURL(LINK_TESTE_JA_USADO).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  const sairDaConta = () => {
    setSaindo(true);
    void sair().finally(() => setSaindo(false));
  };

  return (
    <TelaPublica marca={marca} titulo={pagamentoAtrasado ? 'Pagamento em atraso' : testeJaUsado ? TITULO_TESTE_JA_USADO : 'Seu teste acabou'}
      subtitulo={pagamentoAtrasado ? 'Regularize a fatura vencida para liberar o acesso. Seus alunos e dados continuam guardados.'
        : testeJaUsado ? TEXTO_TESTE_JA_USADO : 'Assine um plano para continuar usando o Overtraining. Seus alunos e dados continuam guardados.'}>
      <Cartao>
        <View style={estilos.acoes}>
          {!testeJaUsado ? (
            <Botao rotulo={pagamentoAtrasado ? 'Ver faturas' : 'Escolher um plano'} Icone={CreditCard} tipo="secundario" cheio
              aoTocar={() => router.push('/treinador/minha-conta')} />
          ) : null}
          {testeJaUsado ? (
            <Botao rotulo="Falar com a gente" rotuloAcessivel="Falar com a gente pelo WhatsApp" Icone={IconeWhatsApp} tipo="secundario" cheio
              aoTocar={falarPeloWhatsApp} />
          ) : <Botao rotulo="Falar com o suporte" Icone={Mail} tipo="secundario" cheio aoTocar={falarComOSuporte} />}
        </View>
        {CONTATO_DO_SUPORTE ? (
          <Texto variante="pequeno" style={estilos.centro} selectable>{`Suporte: ${CONTATO_DO_SUPORTE}`}</Texto>
        ) : null}
      </Cartao>
      <View style={estilos.sair}>
        <Botao rotulo="Sair" Icone={LogOut} tipo="fantasma" carregando={saindo} aoTocar={sairDaConta} />
      </View>
    </TelaPublica>
  );
}

const estilos = StyleSheet.create({
  acoes: { gap: espaco(1.5) },
  centro: { textAlign: 'center' },
  sair: { alignItems: 'center' },
});

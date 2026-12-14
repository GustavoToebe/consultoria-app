import { router } from 'expo-router';
import { CreditCard, LogOut, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { avisoSemEmail } from '../../dominio/emailDeEntrada';
import { pagarPermitidoNaPlataforma, plataformaDoApp } from '../../dominio/financeiro';
import { CONTATO_DO_SUPORTE } from '../../dominio/produto';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { abrirEmailDoSuporte } from '../../ui/abrirEmailDoSuporte';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';

/**
 * Tela cheia do Administrador quando o teste de 7 dias acabou (`GET /eu` com `bloqueio.motivo = TESTE_ENCERRADO`): sem menu,
 * no lugar de qualquer tela do treinador, com dois caminhos do mesmo peso (assinar pela Minha conta, a única área que a API
 * ainda abre, ou falar com o suporte por e-mail) e o Sair. Nada de cobrança ou valor aqui. No celular sem a chave de pagamento
 * da plataforma (regra das lojas), fica só o suporte.
 */
export function TelaTesteEncerrado() {
  const { marca, sair, pagarNoIos, pagarNoAndroid } = useSessao();
  const { avisar } = useAviso();
  const [saindo, setSaindo] = useState(false);
  const podeAssinarAqui = pagarPermitidoNaPlataforma(plataformaDoApp(Platform.OS), { pagarNoIos, pagarNoAndroid });

  const falarComOSuporte = () => {
    void abrirEmailDoSuporte().then((abriu) => {
      if (!abriu && CONTATO_DO_SUPORTE) avisar(avisoSemEmail(CONTATO_DO_SUPORTE), 'neutro');
    });
  };
  const sairDaConta = () => {
    setSaindo(true);
    void sair().finally(() => setSaindo(false));
  };

  return (
    <TelaPublica marca={marca} titulo="Seu teste acabou"
      subtitulo="Assine um plano para continuar usando o Overtraining. Seus alunos e dados continuam guardados.">
      <Cartao>
        <View style={estilos.acoes}>
          {podeAssinarAqui ? (
            <Botao rotulo="Escolher um plano e pagar" Icone={CreditCard} tipo="secundario" cheio
              aoTocar={() => router.push('/treinador/minha-conta?aba=assinatura')} />
          ) : null}
          <Botao rotulo="Falar com o suporte" Icone={Mail} tipo="secundario" cheio aoTocar={falarComOSuporte} />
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

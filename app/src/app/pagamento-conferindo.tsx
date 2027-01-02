import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useSessao } from '../sessao/SessaoProvider';
import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';

/**
 * Para onde a página de pagamento do Asaas volta (o endereço é montado pela API). Rota pública, que não lê o endereço nem
 * chama a API: abrir isto não prova pagamento nenhum, quem dá a baixa é o conciliador do servidor. Fecha a janela que o app
 * abriu por cima; se o navegador não deixar, o botão leva à Conta. Só fecha depois de a sessão abrir: fechar no meio da
 * renovação perderia o cookie novo e derrubaria a sessão da aba do app.
 */
export default function PagamentoConferindo() {
  const { situacao } = useSessao();
  useEffect(() => {
    if (Platform.OS === 'web' && situacao !== 'carregando') window.close();
  }, [situacao]);
  return (
    <TelaPublica titulo="Conferindo o pagamento" subtitulo="A confirmação aparece no app. Pode fechar esta janela e voltar para ele." comFundo>
      <BotaoPublico rotulo="Ir para a minha conta" aoTocar={() => router.replace('/aluno/conta')} />
    </TelaPublica>
  );
}

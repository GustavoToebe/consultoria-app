import { router } from 'expo-router';

import { BotaoPublico, TelaPublica } from '../ui/TelaPublica';

/**
 * Para onde a página de pagamento do Asaas volta (o endereço é montado pela API). Rota pública, que não lê o endereço nem
 * chama a API: abrir isto não prova pagamento nenhum, quem dá a baixa é o conciliador do servidor. Também não se fecha
 * sozinha: quem fecha a janela é o app, quando a API confirma o pagamento (`fecharPagamento`).
 */
export default function PagamentoConferindo() {
  return (
    <TelaPublica titulo="Conferindo o pagamento" subtitulo="A confirmação aparece no app. Pode fechar esta janela e voltar para ele." comFundo>
      <BotaoPublico rotulo="Ir para a minha conta" aoTocar={() => router.replace('/aluno/conta')} />
    </TelaPublica>
  );
}

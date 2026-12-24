import type { SituacaoGoogleAgenda } from '../api/tipos';

/** O que o cartão da conta mostra em cada situação: selo, texto e a única ação (ou nenhuma, enquanto desliga). */
export function cartaoDaSituacao(situacao: SituacaoGoogleAgenda): {
  selo: string;
  tipo: 'neutro' | 'sucesso' | 'atencao';
  texto: string;
  acao: 'conectar' | 'desconectar' | null;
} {
  switch (situacao) {
    case 'CONECTADA':
      return { selo: 'Conectada', tipo: 'sucesso', texto: 'Seus compromissos, eventos pessoais e retornos de interessados vão para a agenda “Overtraining” da sua conta do Google.', acao: 'desconectar' };
    case 'DESCONECTANDO':
      return { selo: 'Desconectando', tipo: 'neutro', texto: 'Já paramos de enviar. Falta o Google confirmar; depois disso você pode conectar de novo.', acao: null };
    case 'FALHA_NO_ENVIO':
      return { selo: 'Com falha', tipo: 'atencao', texto: 'Algum item da sua agenda não chegou ao Google depois de várias tentativas. Desconecte e conecte de novo para reenviar.', acao: 'desconectar' };
    case 'REVOGADO':
      return { selo: 'Parou de sincronizar', tipo: 'atencao', texto: 'O acesso foi retirado no Google. Conecte de novo para voltar a sincronizar.', acao: 'conectar' };
    case 'AGENDA_APAGADA':
      return { selo: 'Parou de sincronizar', tipo: 'atencao', texto: 'A agenda “Overtraining” foi apagada no Google. Conecte de novo para criá-la outra vez.', acao: 'conectar' };
    default:
      return { selo: 'Não conectada', tipo: 'neutro', texto: 'Ligue a sua conta para ver no Google seus compromissos, eventos pessoais e retornos de interessados.', acao: 'conectar' };
  }
}

type Parametro = string | string[] | undefined;
const um = (v: Parametro) => (Array.isArray(v) ? v[0] : v) || undefined;

/** O que o Google devolveu no endereço: o pedido a concluir, a recusa da pessoa ou nada. */
export function retornoDoGoogle(p: { code?: Parametro; state?: Parametro; error?: Parametro }): { codigo: string; estado: string } | 'recusado' | null {
  if (um(p.error)) return 'recusado';
  const codigo = um(p.code);
  const estado = um(p.state);
  return codigo && estado ? { codigo, estado } : null;
}

import { resumoDoAviso } from '../../dominio/avisosEnviados';
import { ehWhatsAppIndisponivel } from '../../dominio/whatsapp';
import { obterAvisosDaFicha } from '../../servicos/whatsapp';
import { useSessao } from '../../sessao/SessaoProvider';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeDado } from '../../ui/ListaDeDados';
import { useCarregarDaFicha } from '../cacheDaFicha';

/**
 * Linha "Avisos pelo WhatsApp" do Contato, na ficha: a escolha do aluno e o último aviso. Só com a chave da plataforma
 * ligada e as permissões da rota (`WHATSAPP_ALTERAR` e `ALUNO_LER`); sem elas não aparece nem consulta. "Desligados" não
 * diz que o aluno desligou: quem nunca ligou também está assim.
 */
export function LinhaDosAvisosNaFicha({ alunoId }: { alunoId: string }) {
  const { pode, whatsappHabilitado } = useSessao();
  const ver = whatsappHabilitado && pode('WHATSAPP_ALTERAR') && pode('ALUNO_LER');
  const { dados, erro, recarregar } = useCarregarDaFicha(ver ? `avisos-whatsapp:${alunoId}` : null, () => obterAvisosDaFicha(alunoId));
  if (!ver || (erro && ehWhatsAppIndisponivel(erro))) return null;
  // Sem o financeiro a API não manda os de cobrança: "nenhum aviso" seria falso.
  const nenhum = pode('FINANCEIRO_LER') ? 'Nenhum aviso nos últimos 180 dias.' : 'Nenhum aviso de compromisso nos últimos 180 dias.';
  return (
    <LinhaDeDado rotulo="Avisos pelo WhatsApp"
      valor={dados ? (dados.ligado ? 'Ligados pelo aluno' : 'Desligados; só o aluno pode ligar, na Conta dele') : erro ? null : 'Carregando…'}
      nota={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
        : dados ? (dados.ultimoAviso ? `Último: ${resumoDoAviso(dados.ultimoAviso)}` : nenhum) : undefined} />
  );
}

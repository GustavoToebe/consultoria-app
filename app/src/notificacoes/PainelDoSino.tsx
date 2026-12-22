import { router, type Href } from 'expo-router';

import { useSessao } from '../sessao/SessaoProvider';
import { Botao } from '../ui/Botao';
import { Folha } from '../ui/Folha';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { ConteudoDoSino } from './ConteudoDoSino';
import { useSino } from './sino';
import { useListaDoSino } from './useListaDoSino';

/** As Novidades completas (filtros, vídeos): o treinador chega pelo rodapé do painel e pela Ajuda. */
const PAGINA_DAS_NOVIDADES = '/treinador/novidades';

/**
 * O painel do sino: folha lateral à direita no PC e folha de baixo no celular (`Folha lateral`). Rodapé: "Ver todas as
 * novidades" (treinador) ou "Ver histórico" (aluno, `historico`). Navegar fecha o painel antes, pela guarda de saída.
 */
export function PainelDoSino({ historico }: { historico?: string }) {
  const sino = useSino();
  const { usuario } = useSessao();
  const lista = useListaDoSino(true);
  const { confirmar } = useSaidaGuardada();
  const irPara = (destino: string) => {
    sino.fechar();
    confirmar(() => router.navigate(destino as Href));
  };
  const rodape = usuario?.papel === 'TREINADOR'
    ? <Botao rotulo="Ver todas as novidades" tipo="secundario" aoTocar={() => irPara(PAGINA_DAS_NOVIDADES)} />
    : historico ? <Botao rotulo="Ver histórico" tipo="secundario" aoTocar={() => irPara(historico)} /> : undefined;
  return (
    <Folha visivel lateral titulo="Notificações" aoFechar={sino.fechar} rodape={rodape}>
      <ConteudoDoSino lista={lista} irPara={irPara} aoFecharTudo={sino.fechar} />
    </Folha>
  );
}

import type { GeracaoDoPost } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { quantosNumeros, tituloDaFalha } from '../../dominio/geracaoDoPost';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';

/** O último pedido não deu certo: por quê, e o que fazer. `aoTentar` ausente: o assistente saiu do ar para esta pessoa. */
export function AvisoDaFalha({ geracao, aoTentar, aoDispensar }: { geracao: GeracaoDoPost; aoTentar?: () => void; aoDispensar: () => void }) {
  const recusada = geracao.situacao === 'RECUSADA';
  return (
    <Alerta tom={recusada ? 'atencao' : 'perigo'} titulo={tituloDaFalha(geracao)} texto={geracao.mensagem ?? undefined}>
      <LinhaDeAcoes>
        {aoTentar ? <Botao rotulo={recusada && geracao.pagina === null ? 'Mudar a ideia' : 'Tentar de novo'} tipo="secundario" aoTocar={aoTentar} /> : null}
        <Botao rotulo="Fechar aviso" tipo="fantasma" aoTocar={aoDispensar} />
      </LinhaDeAcoes>
    </Alerta>
  );
}

/** Texto da IA que ninguém conferiu: baixar e copiar a legenda esperam por isto. */
export function AvisoDeConferir({ numeros, carregando, aoConferir }: { numeros: number; carregando: boolean; aoConferir: () => void }) {
  return (
    <Alerta tom="atencao" titulo={`Confira o texto do ${NOME_DO_AGENTE}`}
      texto={numeros ? `Há ${quantosNumeros(numeros)}: edite ou tire antes de baixar.` : 'Baixar e copiar a legenda ficam liberados depois que você conferir.'}>
      <LinhaDeAcoes><Botao rotulo="Conferir texto" tipo="secundario" carregando={carregando} aoTocar={aoConferir} /></LinhaDeAcoes>
    </Alerta>
  );
}

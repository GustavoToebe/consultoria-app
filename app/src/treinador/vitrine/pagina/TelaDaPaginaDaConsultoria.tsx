import { paginaDaEquipe } from '../../../api/paginaDaConsultoria';
import { recursoDesligado, TEXTO_DO_DESLIGADO } from '../../../dominio/paginaDaConsultoria';
import { useSessao } from '../../../sessao/SessaoProvider';
import { LARGURA_FORMULARIO } from '../../../tema/tokens';
import { Cabecalho } from '../../../ui/Cabecalho';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, ModuloDesligado } from '../../../ui/Estados';
import { Tela } from '../../../ui/Tela';
import { useCarregar } from '../../../ui/useCarregar';
import { AvaliacoesDaPagina } from './AvaliacoesDaPagina';
import { EditorDaPagina } from './EditorDaPagina';
import { ResultadosDaPagina } from './ResultadosDaPagina';

/**
 * Página pública da consultoria, dentro da Vitrine: os dados (com "Salvar"), as avaliações escolhidas e o antes e depois (na hora).
 * Cada bloco lê o seu: a falha de um não esconde os outros.
 */
export function TelaDaPaginaDaConsultoria() {
  const { pode } = useSessao();
  const pagina = useCarregar('pagina-da-consultoria', paginaDaEquipe);
  const podeAlterar = pode('VITRINE_ALTERAR');
  if (recursoDesligado(codigoApi(pagina.erro))) return <Tela><ModuloDesligado {...TEXTO_DO_DESLIGADO} /></Tela>;
  return (
    <Tela largura={LARGURA_FORMULARIO}>
      <Cabecalho titulo="Página da consultoria" voltar="/treinador/vitrine"
        descricao="O que qualquer pessoa vê ao abrir a sua consultoria na busca. Nada aparece antes de você publicar." />
      {pagina.erro && !pagina.dados ? <MensagemErro texto={textoDoErro(pagina.erro)} erro={pagina.erro} tentarDeNovo={pagina.recarregar} /> : null}
      {!pagina.dados && pagina.carregando ? <Esqueleto texto="Carregando a página" /> : null}
      {pagina.dados ? <EditorDaPagina pagina={pagina.dados} definir={pagina.definir} podeAlterar={podeAlterar} /> : null}
      <AvaliacoesDaPagina podeAlterar={podeAlterar} />
      {pode('ALUNO_LER') ? <ResultadosDaPagina podeAlterar={podeAlterar} /> : null}
    </Tela>
  );
}

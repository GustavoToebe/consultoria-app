import { usePathname, type Href } from 'expo-router';

import { aluno as buscarAluno } from '../../api/rotas';
import type { PublicacaoDoAgente } from '../../api/tipos';
import { situacaoDaPublicacao, tipoDoPlano, type MensagemNaTela } from '../../dominio/agente';
import { ROTULO_DO_TIPO } from '../../dominio/editorDaPasta';
import { abrirPlano, PERMISSOES_DO_PLANO } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { Botao } from '../../ui/Botao';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Cartao } from '../../ui/Cartao';
import { Alerta } from '../../ui/Estados';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { chaveDoAluno } from '../plano/cacheDosPlanos';
import { seloDaPublicacao } from './CartaoAlteracaoRascunho';
import { useIrPara } from './useIrPara';
import { usePublicarDoChat } from './usePublicarDoChat';

/**
 * Um plano que o assistente deixou pronto para publicar, a pedido: nada foi publicado, e só o clique em Publicar publica. O nome
 * do aluno vem da ficha, não do texto da resposta: é o que a pessoa confere antes de confirmar. `bloqueio`: por que não dá agora.
 */
export function CartaoPublicacao({ mensagem, publicacao: p, bloqueio }: { mensagem: MensagemNaTela; publicacao: PublicacaoDoAgente; bloqueio: string | null }) {
  const { pode } = useSessao();
  const irPara = useIrPara();
  const caminho = usePathname();
  const aluno = useCarregarDaSessao(pode('ALUNO_LER') ? chaveDoAluno(p.alunoId) : null, () => buscarAluno(p.alunoId)).dados;
  const nome = aluno?.id === p.alunoId ? aluno.nome : null;
  const tipo = tipoDoPlano(p);
  const situacao = situacaoDaPublicacao(mensagem, p);
  const destino = abrirPlano(tipo, p.planoId, pode).href;
  const nestaTela = caminho === destino;
  const { perguntar, conflito, painel } = usePublicarDoChat({
    tipo, planoId: p.planoId, mensagemId: mensagem.id, versao: p.versao, destino, nestaTela,
    pergunta: `${nome ?? 'O aluno'} passa a ver o rascunho inteiro de “${p.titulo}”.`,
  });
  const oferece = situacao === 'aPublicar' && !conflito && pode(PERMISSOES_DO_PLANO[tipo].publicar);
  return (
    <Cartao titulo={p.titulo} nivel={3} aoLadoDoTitulo={seloDaPublicacao(situacao)}>
      <Texto>{ROTULO_DO_TIPO[tipo]}{nome ? ` de ${nome}` : ''}</Texto>
      {conflito ? <Alerta tom="atencao" texto="Nada foi publicado: o plano mudou depois deste cartão. Confira o rascunho ou peça de novo ao assistente." /> : null}
      {oferece || !nestaTela ? (
        <LinhaDeAcoes>
          {oferece ? (
            <Botao rotulo="Publicar" rotuloAcessivel={`Publicar ${tipo}: ${p.titulo}`} tamanho="pequeno" desabilitado={bloqueio !== null} motivo={bloqueio ?? undefined} aoTocar={perguntar} />
          ) : null}
          {nestaTela ? null : <Botao rotulo="Abrir rascunho" rotuloAcessivel={`Abrir rascunho: ${p.titulo}`} tipo="secundario" tamanho="pequeno" aoTocar={() => irPara(destino as Href)} />}
        </LinhaDeAcoes>
      ) : null}
      {painel}
    </Cartao>
  );
}

import { ListaDeComprasDoAluno, type ListaParaPdf } from '../../aluno/ListaDeComprasDoAluno';
import { type DietaSalva, useDietaDoAluno } from '../../aluno/useDietaDoAluno';
import { ErroApi } from '../../api/cliente';
import type { ConteudoDieta, VersaoDetalhe } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { tituloDoPlano } from '../../dominio/tituloDoPlano';
import { useAluno } from '../../offline/AlunoProvider';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoListaDeCompras } from '../../pdf/pdfListaDeCompras';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Selo } from '../../ui/Selo';
import { useContatoDoPdf } from '../../aluno/useContatoDoPdf';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { Texto } from '../../ui/Texto';

/**
 * Lista de compras da dieta que o aluno está vendo (a do plano escolhido no topo da Dieta, ou a vigente), calculada no
 * aparelho com os fatores que a versão publicada já traz: funciona sem internet com a dieta salva. Comprados, ajustes,
 * itens do aluno, período e opções ficam só neste aparelho (`aluno/ListaDeComprasDoAluno`).
 */
export default function ListaDeComprasAluno() {
  const { escolhida } = useAluno();
  const { dados, erro, carregando, recarregar } = useDietaDoAluno();
  const versao = escolhida ? escolhida.planos.dieta : dados?.dieta;
  return (
    <TelaDoAluno bordas={['top']}>
      <Cabecalho titulo="Lista de compras" voltar="/aluno/dieta" />
      {!escolhida && erro && !dados ? (
        <MensagemErro
          texto={erro instanceof ErroApi && erro.semConexao ? 'Sem conexão e a dieta ainda não foi aberta neste aparelho.' : textoDoErro(erro)}
          tentarDeNovo={recarregar}
        />
      ) : null}
      {!escolhida && !dados && carregando ? <Esqueleto /> : null}
      {(escolhida || dados) && !versao ? <Vazio titulo="Sem dieta" texto="Seu treinador ainda não publicou a dieta deste plano." /> : null}
      {versao ? <Lista versao={versao} salva={(!escolhida && dados?.salva) || false} /> : null}
    </TelaDoAluno>
  );
}

function Lista({ versao, salva }: { versao: VersaoDetalhe<ConteudoDieta>; salva: DietaSalva }) {
  const { pacote } = useAluno();
  const contato = useContatoDoPdf();
  const pdf = async ({ periodo, opcoes, linhas, itens }: ListaParaPdf) => {
    if (!pacote) return;
    const marca = pacote.pacote.marca;
    await imprimir(
      documentoListaDeCompras({
        marca,
        logoDataUri: await logoComoDataUri(marca),
        aluno: pacote.pacote.aluno.nome,
        titulo: versao.titulo,
        versao: versao.numero,
        periodo,
        opcoes,
        linhas,
        itensDoAluno: itens,
        emitidoEm: new Date(),
        contato,
      }),
    );
  };

  return (
    <>
      {salva ? <Selo texto={salva === 'servidorFora' ? 'Servidor indisponível — usando a última dieta salva' : 'Sem conexão — usando a última dieta salva'} tipo="neutro" /> : null}
      <Texto variante="suave">
        {tituloDoPlano(versao.titulo, 'dieta', pacote?.pacote.aluno.nome)}
      </Texto>
      <ListaDeComprasDoAluno conteudo={normalizarDieta(versao.conteudo)} versaoId={versao.id} aoGerarPdf={pdf} />
    </>
  );
}

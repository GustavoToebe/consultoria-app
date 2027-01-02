import type { ReactNode } from 'react';

import { CartaoAguaDoDia } from '../../aluno/CartaoAguaDoDia';
import { SeletorDoDia, useDiaDaDieta } from '../../aluno/dieta/DiaDaDieta';
import { DietaDoAluno } from '../../aluno/DietaDoAluno';
import { SeletorPlano } from '../../aluno/SeletorPlano';
import { useContatoDoPdf } from '../../aluno/useContatoDoPdf';
import { type DietaSalva, useDietaDoAluno } from '../../aluno/useDietaDoAluno';
import { ErroApi } from '../../api/cliente';
import { pesosAluno } from '../../api/rotas';
import type { AlergenosDaDieta, ConteudoDieta, VersaoDetalhe } from '../../api/tipos';
import { dietaDoPlanoAnterior, normalizarDieta } from '../../dominio/dieta';
import { useAluno } from '../../offline/AlunoProvider';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoDieta, type DadosPdfDieta } from '../../pdf/pdfDieta';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';

/**
 * Dieta publicada (só leitura). Busca online; sem conexão mostra a última vista neste aparelho, avisando que pode
 * estar desatualizada.
 */
export default function DietaAluno() {
  const { escolhida } = useAluno();
  const { dados, erro, carregando, recarregar } = useDietaDoAluno({ aoVoltar: true });
  // A água marcada é por dia, contra a meta da dieta em uso (a pasta escolhida para consulta não muda o registro); sem ela,
  // a meta do aluno (18/12). O cartão espera a dieta ser lida (do servidor ou a salva), para a meta não trocar na tela.
  const meta = dados?.dieta?.conteudo.aguaLitros ?? null;
  // Um dia só para a tela inteira (água e refeições), escolhido no topo.
  const dia = useDiaDaDieta();
  const agua = (noApoio: boolean) => (dados ? <CartaoAguaDoDia metaLitros={meta} botoesCheios={noApoio} data={dia.data} /> : null);
  // Com a dieta na tela, a água vai com ela (`lado`: no apoio ao lado das refeições, ou no topo no celular); sem dieta, fica aqui.
  const temDieta = escolhida ? !!escolhida.planos.dieta : !!dados?.dieta;

  return (
    <TelaDoAluno bordas={['top']}>
      {/* A explicação vai no ⓘ do cabeçalho, como nas telas do treinador (nunca texto solto abaixo do título). */}
      <Cabecalho titulo="Dieta" descricao="A dieta que o seu treinador publicou, só para consulta." />
      <SeletorPlano rotulo={null} />
      {/* A dieta em uso é de uma pasta concluída que já não é a atual (o treinador publicou o plano novo sem a dieta): diz
          isso, em vez de mostrar a dieta antiga como se fosse a do plano novo. */}
      {!escolhida && dietaDoPlanoAnterior(dados?.dieta) ? (
        <Alerta tom="atencao" texto="Esta é a dieta do plano anterior. O treinador ainda não publicou a dieta nova." />
      ) : null}
      {dados || temDieta ? <SeletorDoDia {...dia} /> : null}
      {temDieta ? null : agua(false)}
      {escolhida ? (
        escolhida.planos.dieta ? (
          <Dieta data={dia.data} versao={escolhida.planos.dieta} alergenos={escolhida.planos.alergenos} salva={false} aguaNoCartao={!!dados?.dieta?.conteudo.aguaLitros && dados.dieta.id === escolhida.planos.dieta.id}
            lado={agua} />
        ) : (
          <Vazio titulo="Sem dieta neste plano" texto="Este plano só tem treino publicado." />
        )
      ) : null}
      {escolhida ? null : erro ? (
        <MensagemErro
          texto={erro instanceof ErroApi && erro.semConexao ? 'Sem conexão e a dieta ainda não foi aberta neste aparelho.' : textoDoErro(erro)}
          tentarDeNovo={recarregar}
        />
      ) : null}
      {escolhida ? null : !dados && carregando ? <Esqueleto /> : null}
      {escolhida ? null : dados && !dados.dieta ? <Vazio titulo="Sem plano de dieta" texto="Seu treinador ainda não publicou a dieta." /> : null}
      {!escolhida && dados?.dieta ? <Dieta data={dia.data} versao={dados.dieta} alergenos={dados.dieta.alergenos} salva={dados.salva} aguaNoCartao={!!dados.dieta.conteudo.aguaLitros} lado={agua} /> : null}
    </TelaDoAluno>
  );
}

/** A dieta do aluno com o PDF montado pelo pacote (marca e nome do aluno) e o peso dele, que só o servidor tem. */
function Dieta({ data, versao, alergenos, salva, aguaNoCartao, lado }: { data: string; versao: VersaoDetalhe<ConteudoDieta>; alergenos?: AlergenosDaDieta | null; salva: DietaSalva; aguaNoCartao: boolean; lado: (noApoio: boolean) => ReactNode }) {
  const { pacote } = useAluno();
  const contato = useContatoDoPdf();
  const { avisar } = useAviso();
  const pdf = async (lista?: DadosPdfDieta['lista'], variacaoUid: string | null = null) => {
    if (!pacote) return;
    const marca = pacote.pacote.marca;
    // Sem internet o PDF sai sem o acompanhamento de peso (que vem do servidor), e a tela diz isso.
    const pesos = await pesosAluno().catch(() => {
      avisar('O PDF saiu sem o histórico de peso: não foi possível buscá-lo.', 'atencao');
      return [];
    });
    await imprimir(
      documentoDieta({
        marca,
        logoDataUri: await logoComoDataUri(marca),
        aluno: pacote.pacote.aluno.nome,
        titulo: versao.titulo,
        versao: versao.numero,
        inicio: versao.inicio,
        conteudo: normalizarDieta(versao.conteudo),
        variacaoUid,
        pesos,
        rodapePdf: null,
        emitidoEm: new Date(),
        contato,
        lista,
      }),
    );
  };
  // `undefined` = guardada antes dos alertas (o servidor sempre manda o campo): não é o mesmo que "sem cuidado".
  return <DietaDoAluno data={data} versao={versao} alergenos={alergenos ?? null} semConferirAlergenos={alergenos === undefined} salva={salva} aguaNoCartao={aguaNoCartao} aoBaixarPdf={pdf} largo lado={lado} />;
}

import { router, useLocalSearchParams } from 'expo-router';
import { Layers, ShieldCheck, Smartphone } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type Svg from 'react-native-svg';

import { imagemDoCardio, linhaDoDia, linhasDoHoje, tituloDoHoje } from '../../dominio/cartaoDoCardio';
import { fundoNaTela, nomeDoArquivoDoCartao, PRIVACIDADE_DO_CARTAO, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { normalizarTreino } from '../../dominio/editorTreino';
import { dataParaTela } from '../../dominio/formatos';
import { fundosDoLayout, LAYOUTS_DO_CARDIO, motivoSemLayoutDeCardio, type LayoutDoCardio } from '../../dominio/layoutsDoCartao';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { mostrarViaOvertraining } from '../../dominio/viaOvertraining';
import { useAluno } from '../../offline/AlunoProvider';
import { logoComoDataUri } from '../../pdf/logo';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { Vazio } from '../../ui/Estados';
import { comIcones } from '../../ui/ListaComIcones';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDoCardio, ID_DO_CARTAO_DO_CARDIO, inicioDosTextosDoCardio, type DadosDoCartaoDoCardio } from '../cartao/CartaoDoCardio';
import { CompartilharCartao } from '../cartao/CompartilharCartao';
import { EscolhaDeLayout } from '../cartao/EscolhaDeLayout';
import { useFotoNoCartao } from '../cartao/useFotoNoCartao';
import { TelaDoAluno } from '../TelaDoAluno';
import { useSessaoDoDia } from '../useSessaoDoDia';

const HISTORICO = '/aluno/historico';
const NOTAS = comIcones([...PRIVACIDADE_DO_CARTAO, 'Fundo transparente: baixe a imagem e ponha por cima da sua foto.'], [ShieldCheck, Smartphone, Layers]);

/**
 * A imagem do cardio para compartilhar (`?data=&id=`): "Cardio" é o registro `id`; "Hoje teve" junta o treino e os cardios da
 * data. Tudo do aparelho: funciona sem internet. "Publicar na comunidade" não existe aqui (vira JPEG e perde o transparente).
 */
export function TelaImagemDoCardio() {
  const { data: dataDaRota, id } = useLocalSearchParams<{ data?: string; id?: string }>();
  const aluno = useAluno();
  const registro = aluno.cardios.find((c) => c.id === id) ?? null;
  // Sem sessão: só a data conferida, o treino e o que valeu no dia. A data do registro vence a do endereço (pode ter sido corrigida).
  const dia = useSessaoDoDia(undefined, registro?.data ?? dataDaRota);
  const unidade = useUnidadeDeCarga();
  const svg = useRef<Svg>(null);
  const [layoutEscolhido, setLayoutEscolhido] = useState<LayoutDoCardio>('cardio');
  const [fundoEscolhido, setFundoEscolhido] = useState<FundoDoCartao | null>(null);
  const [proporcao, setProporcao] = useState<Proporcao>('9:16');
  const marca = aluno.pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  const foto = useFotoNoCartao(null);
  const { data, treino } = dia;

  const cardio = imagemDoCardio(registro);
  const hoje = linhasDoHoje({
    data,
    treinos: treino ? todasAsSessoes(normalizarTreino(treino.conteudo)).map((s) => {
      const conclusao = aluno.sessaoConcluidaDe(treino.versaoId, s.uid, data);
      return {
        planoVersaoId: treino.versaoId, nome: conclusao?.nome?.trim() || s.nome, duracaoSegundos: conclusao?.concluida ? conclusao.duracaoSegundos : null,
        exercicios: s.exercicios.map((e) => dia.diaDe(e)), registroDe: dia.registroDe, metodologia: dia.config.metodologia,
      };
    }) : [],
    cardios: aluno.cardios,
    tiposDeCardio: aluno.pacote?.pacote.tiposDeCardio,
    unidade,
  });
  const tem = { cardio, hoje };
  const layout: LayoutDoCardio = motivoSemLayoutDeCardio(layoutEscolhido, tem) ? 'hoje' : layoutEscolhido;
  const cabecalho = <Cabecalho titulo="Imagem do cardio" subtitulo={[cardio?.nome, dataParaTela(data)].filter(Boolean).join(' · ')} voltar={HISTORICO} />;

  if (!cardio && aluno.carregando) return <TelaDoAluno bordas={['top']}>{cabecalho}<Esqueleto texto="Carregando seu cardio" cartoes={1} /></TelaDoAluno>;
  if (motivoSemLayoutDeCardio(layout, tem)) {
    return (
      <TelaDoAluno bordas={['top']}>
        {cabecalho}
        <Vazio titulo="Este cardio não está aqui" texto={aluno.online ? 'Ele pode ter sido excluído. Escolha outro no Histórico.' : 'Sem internet, só aparecem os cardios guardados neste aparelho.'}
          acao={{ rotulo: 'Ver histórico', aoTocar: () => router.replace(HISTORICO) }} />
      </TelaDoAluno>
    );
  }

  const dados: DadosDoCartaoDoCardio = {
    nomeDaConsultoria: marca?.nome ?? '', corPrimaria: marca?.corPrimaria ?? null, logo: logo.dados ?? null, foto: foto.atual, via: mostrarViaOvertraining(marca),
    cardio, hoje, tituloDoHoje: tituloDoHoje(data, dia.hoje), linhaDoDia: linhaDoDia(data),
  };
  const fundos = fundosDoLayout(layout, !!dados.foto);
  const fundo = fundoNaTela(fundoEscolhido, fundos);
  return (
    <TelaDoAluno bordas={['top']}>
      {cabecalho}
      <CompartilharCartao
        ladoALado
        svg={svg}
        desenho={(largura) => <CartaoDoCardio ref={svg} dados={dados} layout={layout} fundo={fundo} proporcao={proporcao} largura={largura} />}
        layouts={<EscolhaDeLayout atual={layout} aoMudar={setLayoutEscolhido} opcoes={LAYOUTS_DO_CARDIO} motivo={(l) => motivoSemLayoutDeCardio(l, tem)} />}
        fundos={fundos}
        fundo={fundo}
        aoMudarFundo={setFundoEscolhido}
        proporcao={proporcao}
        aoMudarProporcao={setProporcao}
        foto={foto}
        inicioDosTextos={inicioDosTextosDoCardio(dados, layout, proporcao)}
        nomeDoArquivo={nomeDoArquivoDoCartao(data, proporcao, 'cardio')}
        rotulo="imagem do cardio"
        outro={{ id: ID_DO_CARTAO_DO_CARDIO, titulo: 'Compartilhar cardio' }}
        notas={NOTAS}
      />
    </TelaDoAluno>
  );
}

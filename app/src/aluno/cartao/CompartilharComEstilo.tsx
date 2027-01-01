import { Layers, ShieldCheck, Smartphone } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import type Svg from 'react-native-svg';

import {
  fundoNaTela, fundosDisponiveis, nomeDoArquivoDoCartao, NOTA_DO_TRANSPARENTE, PRIVACIDADE_DO_CARTAO, type FundoDoCartao, type Proporcao,
} from '../../dominio/cartaoDoTreino';
import type { ConquistasDoTreino } from '../../dominio/conquistasDoCartao';
import { conteudoDoCartao, type ConteudoDoCartao } from '../../dominio/conteudoDoCartao';
import {
  ESTILOS_DO_CARTAO, guardarEstiloDoCartao, INICIO_DOS_TEXTOS_NA_FOTO, JANELA_DA_FOTO, lerEstiloDoCartao, type EstiloDoCartao,
} from '../../dominio/estilosDoCartao';
import { guardarLayoutDoCartao, layoutsDoTreino, lerLayoutDoCartao, motivoSemLayout, type LayoutDoCartao } from '../../dominio/layoutsDoCartao';
import { useSessao } from '../../sessao/SessaoProvider';
import { arteDoElo } from '../../ui/artesDoElo';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { comIcones } from '../../ui/ListaComIcones';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDoTreino, ID_DO_CARTAO, inicioDosTextosNaFoto, type DadosDoCartao } from '../CartaoDoTreino';
import { CompartilharCartao, type AcaoExtra } from './CompartilharCartao';
import { EscolhaDeLayout } from './EscolhaDeLayout';
import { CartaoEstilizado, pedidoDoEstilo } from './estilos/CartaoEstilizado';
import { carregarArteDoElo, carregarEstilo } from './estilos/carregarEstilo';
import { FaixaDeEstilos } from './FaixaDeEstilos';
import type { useFotoNoCartao } from './useFotoNoCartao';

const NOTAS = comIcones([...PRIVACIDADE_DO_CARTAO, NOTA_DO_TRANSPARENTE], [ShieldCheck, Smartphone, Layers]);
/** Um cartão de 360 sai com 1080 de largura. */
const ESCALA = 3;

/** O que está na tela, para as ações de quem usa. */
export interface ImagemNaTela { proporcao: Proporcao; comFoto: boolean; transparente: boolean }

/**
 * "Compartilhar" com os sete estilos: o Padrão (o cartão de sempre, com os cinco fundos) e os seis com arte própria. A mesma
 * imagem serve ao treino (`treino`, o nome dele) e a um emblema aberto em Conquistas (`treino` nulo: só o emblema aparece).
 * O último estilo e o último layout ficam lembrados no aparelho; a arte de um estilo só é baixada quando ele é escolhido.
 */
export function CompartilharComEstilo({ svg, dados, data, treino, conquistas, foto, rotulo, extras, aviso, ladoALado }: {
  svg: RefObject<Svg | null>;
  dados: Omit<DadosDoCartao, 'foto' | 'conteudo'>;
  data: string;
  treino: string | null;
  conquistas: ConquistasDoTreino;
  foto: ReturnType<typeof useFotoNoCartao>;
  /** "cartão do treino": o que o "Ajustar foto" diz que está ajustando. */
  rotulo: string;
  extras: (imagem: ImagemNaTela) => readonly AcaoExtra[];
  aviso: (imagem: ImagemNaTela) => string | null;
  ladoALado?: boolean;
}) {
  const usuarioId = useSessao().usuario?.id ?? null;
  const estiloLembrado = useCarregar(usuarioId, lerEstiloDoCartao);
  const layoutLembrado = useCarregar(treino === null ? null : usuarioId, lerLayoutDoCartao);
  const [estiloEscolhido, setEstiloEscolhido] = useState<EstiloDoCartao | null>(null);
  const [layoutEscolhido, setLayoutEscolhido] = useState<LayoutDoCartao | null>(null);
  const [fundoEscolhido, setFundoEscolhido] = useState<FundoDoCartao | null>(null);
  const [proporcao, setProporcao] = useState<Proporcao>('9:16');
  const [mostrarEmblema, setMostrarEmblema] = useState(true);

  const pedido = estiloEscolhido ?? estiloLembrado.dados ?? 'padrao';
  const tem = { ...dados, conquistas };
  const layoutPedido = layoutEscolhido ?? layoutLembrado.dados ?? 'classico';
  // O lembrado pode pedir dado que este treino não tem: aí vale o clássico, sem esquecer a escolha.
  const layout: LayoutDoCartao = treino === null ? 'conquistas' : motivoSemLayout(layoutPedido, tem) ? 'classico' : layoutPedido;
  const fundos = fundosDisponiveis(!!foto.atual);
  const fundo = fundoNaTela(fundoEscolhido, fundos);
  const comFoto = fundo === 'foto';
  const pronto = conquistas.estado === 'pronto' ? conquistas : null;
  const semArte = conteudoDoCartao({
    nomeDaConsultoria: dados.nomeDaConsultoria, via: dados.via, data, treino: treino === null ? null : { ...dados, nome: treino }, emblemas: pronto?.emblemas ?? [], elo: pronto?.elo ?? null,
  }, layout, mostrarEmblema);
  // O elo no estilo do aluno é uma imagem à parte. Se ela não abrir, o elo sai no Lapidado, com o aviso.
  const eloNoMeio = semArte.meio?.tipo === 'elo' ? semArte.meio : null;
  const arteDoMeio = eloNoMeio && arteDoElo(eloNoMeio.estilo, eloNoMeio.patente);
  const elo = useCarregar(arteDoMeio?.nome ?? null, () => carregarArteDoElo(arteDoMeio!));
  const imagemDoElo = elo.dadosDeOutraChave ? undefined : elo.dados;
  const conteudo: ConteudoDoCartao = !eloNoMeio || !arteDoMeio ? semArte
    : { ...semArte, meio: elo.erro ? { tipo: 'elo', patente: eloNoMeio.patente } : { ...eloNoMeio, imagem: imagemDoElo ?? null } };

  const imagem = pedido === 'padrao' ? null : { estilo: pedido, conteudo, proporcao, comFoto };
  const aCarregar = imagem ? pedidoDoEstilo(imagem) : null;
  const arte = useCarregar(aCarregar ? `${pedido}:${aCarregar.artes.join()}` : null, () => carregarEstilo(aCarregar!));
  // Sem a arte (sem internet, por exemplo) a imagem sai no Padrão; o estilo lembrado continua lembrado.
  const comEstilo = arte.erro ? null : imagem;
  const carregado = comEstilo && aCarregar?.artes.every((a) => arte.dados?.imagens[a] !== undefined) ? arte.dados! : null;
  const janela = comEstilo ? JANELA_DA_FOTO[comEstilo.estilo][proporcao] : null;
  const quadroDaFoto = janela ? { largura: janela.largura * ESCALA, altura: janela.altura * ESCALA } : null;

  const mudarEstilo = (e: EstiloDoCartao) => {
    setEstiloEscolhido(e);
    if (usuarioId) void guardarEstiloDoCartao(usuarioId, e);
  };
  const mudarLayout = (l: LayoutDoCartao) => {
    setLayoutEscolhido(l);
    if (usuarioId) void guardarLayoutDoCartao(usuarioId, l);
  };
  const doPadrao: DadosDoCartao = { ...dados, foto: foto.atual, conteudo };
  const naTela: ImagemNaTela = { proporcao, comFoto, transparente: !comEstilo && fundo === 'transparente' };

  return (
    <CompartilharCartao
      ladoALado={ladoALado}
      svg={svg}
      desenho={(largura) => (comEstilo && carregado
        ? <CartaoEstilizado ref={svg} id={ID_DO_CARTAO} largura={largura} {...comEstilo} carregado={carregado} foto={quadroDaFoto ? foto.noQuadro(quadroDaFoto) : null} />
        : <CartaoDoTreino ref={svg} dados={doPadrao} layout={layout} fundo={fundo} proporcao={proporcao} largura={largura} />)}
      estilo={(
        <>
          <FaixaDeEstilos atual={comEstilo?.estilo ?? 'padrao'} aoMudar={mudarEstilo} corPrimaria={dados.corPrimaria} />
          {arte.erro ? (
            <Alerta tom="atencao" texto={`O estilo ${ESTILOS_DO_CARTAO.find((e) => e.id === pedido)!.rotulo} não abriu. Confira a internet; por enquanto, a imagem está no Padrão.`}>
              <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={arte.recarregar} />
            </Alerta>
          ) : null}
          {arteDoMeio && elo.erro ? (
            <Alerta tom="atencao" texto="O desenho do seu elo não abriu. Confira a internet; por enquanto, ele sai no Lapidado.">
              <Botao rotulo="Tentar de novo" rotuloAcessivel="Tentar de novo abrir o desenho do elo" tipo="secundario" aoTocar={elo.recarregar} />
            </Alerta>
          ) : null}
        </>
      )}
      carregando={!!arteDoMeio && !elo.erro && !imagemDoElo}
      comArte={quadroDaFoto ? { carregando: !carregado, quadroDaFoto } : null}
      layouts={(
        <>
          {treino === null ? null : <EscolhaDeLayout titulo="O que mostrar" atual={layout} aoMudar={mudarLayout} opcoes={layoutsDoTreino(conquistas)} motivo={(l) => motivoSemLayout(l, tem)} />}
          {layout === 'conquistas' ? <InterruptorComMotivo rotulo="Mostrar emblema" valor={mostrarEmblema} aoMudar={setMostrarEmblema} /> : null}
        </>
      )}
      fundos={fundos}
      fundo={fundo}
      aoMudarFundo={setFundoEscolhido}
      proporcao={proporcao}
      aoMudarProporcao={setProporcao}
      foto={foto}
      inicioDosTextos={comEstilo ? INICIO_DOS_TEXTOS_NA_FOTO[comEstilo.estilo]?.[proporcao] : inicioDosTextosNaFoto(doPadrao, layout, proporcao)}
      nomeDoArquivo={nomeDoArquivoDoCartao(data, proporcao, treino === null ? 'conquista' : 'treino')}
      rotulo={rotulo}
      outro={treino === null ? { id: ID_DO_CARTAO, titulo: 'Compartilhar conquista' } : undefined}
      extras={extras(naTela)}
      aviso={aviso(naTela)}
      notas={comEstilo ? NOTAS.slice(0, -1) : NOTAS}
    />
  );
}

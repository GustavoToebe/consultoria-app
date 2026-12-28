import { ImageOff, ImagePlus, Plus, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  baixarArquivoDaFoto,
  baixarFotoDaAnamnese,
  baixarFotoDoAluno,
  baixarFotoAntiga,
  baixarFotoDoTreinador,
  excluirFotoDoAluno,
  fotosDoAluno,
  gerarComparacao,
  linhaDoTempoDeFotos,
  pesosDoAluno,
  removerFotoAntiga,
} from '../api/rotas';
import type { FotoDaLinha } from '../api/tipos';
import { avisoDasSemPeso, filtrarFotos, pesoDoDia } from '../dominio/blocosDeFotos';
import {
  MAXIMO_DATAS,
  MINIMO_DATAS,
  colunasNaTela,
  datasDaPosicao,
  fotoEmUso,
  fotosDaData,
  posicoesDe,
  primeiraEUltima,
  proximaFoto,
  rotuloDaData,
  textoDaDiferenca,
} from '../dominio/comparacaoDeFotos';
import { escolhaDoRascunho, RASCUNHO_NOVO } from '../dominio/criarImagem';
import { dataParaTela, numeroParaTela, SEM_DADO } from '../dominio/formatos';
import { periodoDesdeOPrimeiro } from '../dominio/historicoDoAluno';
import { chaveDoPeriodo, type Periodo } from '../dominio/periodoDaEvolucao';
import { alternarComLimite } from '../dominio/selecaoMultipla';
import { podeExcluirFoto } from '../dominio/visualizadorDeFotos';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import { MensagemErro, Vazio } from '../ui/Estados';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { useAviso } from '../ui/Aviso';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { baixarComparacao } from './baixarComparacao';
import { FolhaFotosAntigas } from './FolhaFotosAntigas';
import { filtroDoPeriodo, FiltrosDasFotos, regraDaEscolha, SEM_FILTRO } from './FiltrosDasFotos';
import { ListaDeFotos, type PesoNasFotos } from './ListaDeFotos';
import { FolhaPesoDoDia } from './PesoDoDia';
import { FolhaCriarImagem } from './criar/FolhaCriarImagem';
import type { EstadoDaFoto } from './QuadroAjustavel';
import { VisualizadorDeFotos } from './VisualizadorDeFotos';
import { useCarregarDaFicha } from '../treinador/cacheDaFicha';
import { FolhaDeAcoes } from '../treinador/FolhaDeAcoes';

/** Teto da largura de cada foto na comparação: em tela larga o par fica junto, em vez de espalhado pelo cartão. */
const LARGURA_MAXIMA_DA_FOTO = 280;
const ESPACO_ENTRE_FOTOS = espaco(1);
/** Mesma área para todas as fotos, em retrato (3:4, o formato comum da câmera do celular em pé). */
const PROPORCAO_DA_FOTO = 3 / 4;

const SOBRE_AS_FOTOS = 'Fotos enviadas na anamnese e nas atualizações, e as fotos antigas que a equipe adicionou.';

/**
 * Fotos do aluno: lista e comparação, que ficam na ficha. "Criar imagem" (só na ficha do treinador) é à parte: abre a folha que
 * monta o arquivo de divulgação. No Histórico do aluno é o mesmo cartão, sem ela. `style` vai ao `Cartao` (o Corpo do Histórico o estica até a
 * altura do Peso, ao lado).
 */
export function CartaoFotos({ alunoId, autorizadoEm, aoRecarregar, style, podeAdicionarAntigas = false, aoMudarPeso, periodo }: {
  alunoId?: string;
  autorizadoEm?: string | null;
  aoRecarregar?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Equipe com `FOTO_HISTORICA_ALTERAR`: "Adicionar fotos antigas", "Remover" nas antigas e "Excluir foto" na aberta (a enviada pelo aluno pede mais: `podeExcluirFoto`). Só na ficha do aluno. */
  podeAdicionarAntigas?: boolean;
  /** Só na ficha de quem pode registrar peso (`ALUNO_SENSIVEL_ALTERAR`): liga o "+ Peso" de cada data e roda depois de gravar. */
  aoMudarPeso?: () => void;
  /** O período que a pessoa escolheu no topo da aba Evolução: entra no filtro de datas das fotos (que ela ainda pode mudar aqui). */
  periodo?: Periodo;
}) {
  const doAluno = !alunoId;
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const [adicionando, setAdicionando] = useState(false);
  const [menu, setMenu] = useState<FotoDaLinha | null>(null);
  const [removendo, setRemovendo] = useState<FotoDaLinha | null>(null);
  const [apagando, setApagando] = useState(false);
  const [editandoPeso, setEditandoPeso] = useState<string | null>(null);
  const [filtro, setFiltro] = useState(() => (periodo ? filtroDoPeriodo(SEM_FILTRO, periodo) : SEM_FILTRO));
  // O período novo da aba passa a valer aqui também (o último escolhido ganha): estado derivado na renderização.
  const chaveDaAba = periodo ? chaveDoPeriodo(periodo) : '';
  const [periodoVisto, setPeriodoVisto] = useState(chaveDaAba);
  if (periodo && chaveDaAba !== periodoVisto) {
    setPeriodoVisto(chaveDaAba);
    setFiltro(filtroDoPeriodo(filtro, periodo));
  }
  const [criando, setCriando] = useState(false);
  // Rascunho de "Criar imagem" (fotos, título, enquadramento): sobrevive a fechar e reabrir a folha e some ao sair da ficha.
  const [rascunho, setRascunho] = useState(RASCUNHO_NOVO);
  // Tamanho natural de cada foto (ou erro), do `onLoad` da prévia: guardado aqui para o pedido prender o ajuste certo
  // mesmo se a folha reabrir e "Baixar" vier antes de a foto carregar de novo.
  const [estadosDasFotos, setEstadosDasFotos] = useState<Record<string, EstadoDaFoto>>({});
  const permiteAntigas = podeAdicionarAntigas && !!alunoId;
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(
    doAluno ? 'fotos:aluno' : `fotos:${alunoId}`,
    () => (doAluno ? linhaDoTempoDeFotos() : fotosDoAluno(alunoId)),
    !doAluno,
  );
  // O mesmo registro do cartão Peso: quem informou o peso de cada dia, e o menor e o maior para o filtro.
  const pesos = useCarregarDaFicha(alunoId ? `peso:${alunoId}` : null, () => pesosDoAluno(alunoId as string));
  const mudouPeso = () => { recarregar(); pesos.recarregar(); aoMudarPeso?.(); };
  const baixar = (foto: FotoDaLinha) => {
    if (doAluno) return baixarFotoDoAluno(foto.fotoId);
    if (foto.origem === 'HISTORICO') return baixarFotoAntiga(alunoId, foto.fotoId);
    return foto.origem === 'ANAMNESE'
      ? baixarFotoDaAnamnese(foto.origemId, foto.fotoId)
      : baixarFotoDoTreinador(foto.origemId, foto.fotoId);
  };
  const remover = () => {
    if (!removendo || !alunoId || apagando) return;
    setApagando(true);
    removerFotoAntiga(alunoId, removendo.fotoId).then(
      () => { setApagando(false); setRemovendo(null); avisar('Foto removida.', 'sucesso'); recarregar(); aoRecarregar?.(); },
      (e: unknown) => { setApagando(false); setRemovendo(null); avisar(textoDoErro(e), 'perigo'); },
    );
  };
  // Guardar e excluir a foto aberta: só a equipe. A API registra quem fez.
  const guardar = alunoId
    ? (foto: FotoDaLinha) => baixarArquivoDaFoto(alunoId, foto.fotoId)
      .then((blob) => baixarComparacao(blob, `foto-de-evolucao-${foto.data}.jpg`))
      .catch((e: unknown) => avisar(textoDoErro(e), 'perigo'))
    : undefined;
  const excluir = permiteAntigas
    ? (foto: FotoDaLinha) => (foto.origem === 'HISTORICO' ? removerFotoAntiga : excluirFotoDoAluno)(alunoId, foto.fotoId).then(
      () => { avisar('Foto excluída.', 'sucesso'); recarregar(); aoRecarregar?.(); return true; },
      (e: unknown) => { avisar(textoDoErro(e), 'perigo'); return false; },
    )
    : undefined;
  const filtradas = filtrarFotos(dados ?? [], regraDaEscolha(filtro));
  const semPeso = avisoDasSemPeso(filtradas.datasSemPeso);
  const temFoto = !!dados && dados.length > 0;
  const comparacao = useComparacao(filtradas.fotos);
  // Todas as fotos, sem o filtro da lista: ele é da leitura na ficha.
  const poses = posicoesDe(dados ?? []);
  const escolha = escolhaDoRascunho(poses, rascunho);
  const criarImagem = () => {
    // O que está no Comparar vai junto; sem nada marcado lá, vale o rascunho.
    if (comparacao.visao === 'comparar' && comparacao.grupo && comparacao.escolhidas.length >= MINIMO_DATAS) {
      const { grupo, escolhidas } = comparacao;
      setRascunho((atual) => ({ ...atual, pose: grupo.chave, fotoIds: escolhidas.map((f) => f.fotoId) }));
    }
    setCriando(true);
  };
  // Sem a lista de pesos (falhou ou ainda não chegou) não dá para saber se foi o aluno que informou: o lápis espera.
  const peso = aoMudarPeso && pesos.dados
    ? { podeEditar: (data: string) => !pesoDoDia(pesos.dados ?? [], data).soLeitura, aoEditar: setEditandoPeso } : undefined;
  return (
    <Cartao style={style} titulo="Fotos" periodo={temFoto && filtro.data === 'TUDO' ? periodoDesdeOPrimeiro(dados.map((f) => f.data)) : undefined}
      descricao={doAluno ? SOBRE_AS_FOTOS : undefined}
      aoLadoDoTitulo={doAluno ? undefined : temFoto ? <DicaDeTexto rotulo="Sobre as fotos" texto={SOBRE_AS_FOTOS} /> : null}
      acoes={!doAluno && (temFoto || permiteAntigas) ? (
        <>
          {temFoto ? <Botao rotulo="Criar imagem" tipo="acao" Icone={ImagePlus} desabilitado={!escolha} motivo={escolha ? undefined : 'Precisa de fotos da mesma pose em duas datas.'} aoTocar={criarImagem} /> : null}
          {permiteAntigas ? <Botao rotulo="Adicionar fotos antigas" tipo="acao" Icone={Plus} aoTocar={() => setAdicionando(true)} /> : null}
        </>
      ) : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && !temFoto ? <Texto variante="suave">{doAluno ? 'Nenhuma foto enviada ainda.' : 'Nenhuma foto ainda'}</Texto> : null}
      {temFoto ? (
        <Corpo
          fotos={filtradas.fotos}
          todas={dados}
          filtros={doAluno ? null : (
            <>
              <FiltrosDasFotos fotos={dados} pesos={(pesos.dados ?? dados).map((p) => p.pesoKg)} valor={filtro} aoMudar={setFiltro} filtradas={filtradas} />
              {semPeso ? <Texto variante="pequeno" role="status">{semPeso}</Texto> : null}
            </>
          )}
          aoLimpar={() => setFiltro(SEM_FILTRO)}
          baixar={baixar}
          comparacao={comparacao}
          daEquipe={!doAluno}
          aoAbrirMenu={permiteAntigas ? setMenu : undefined}
          peso={peso}
          guardar={guardar}
          excluir={excluir}
          podeExcluir={(f) => podeExcluirFoto(f.origem, pode)}
        />
      ) : null}
      {criando && alunoId && escolha ? (
        <FolhaCriarImagem poses={poses} escolha={escolha} rascunho={rascunho} aoMudar={setRascunho} estados={estadosDasFotos} aoMudarEstados={setEstadosDasFotos}
          baixar={baixar} gerar={(pedido) => gerarComparacao(alunoId, pedido)} autorizadoEm={autorizadoEm ?? null} aoFechar={() => setCriando(false)} aoRecarregar={aoRecarregar} />
      ) : null}
      {adicionando && alunoId ? (
        <FolhaFotosAntigas alunoId={alunoId} pesos={pesos.dados ?? []} podeInformarPeso={!!aoMudarPeso && !!pesos.dados} aoFechar={() => setAdicionando(false)}
          aoEnviar={(mudou) => { if (mudou.peso) mudouPeso(); else recarregar(); aoRecarregar?.(); }} />
      ) : null}
      {editandoPeso && alunoId ? (
        <FolhaPesoDoDia alunoId={alunoId} data={editandoPeso} registro={pesoDoDia(pesos.dados ?? [], editandoPeso).registro} aoFechar={() => setEditandoPeso(null)}
          aoSalvar={() => { setEditandoPeso(null); avisar('Peso salvo.', 'sucesso'); mudouPeso(); }} />
      ) : null}
      {menu ? (
        <FolhaDeAcoes titulo={`${menu.posicao || 'Foto'}, ${dataParaTela(menu.data)}`} aoFechar={() => setMenu(null)}
          acoes={[{ rotulo: 'Remover foto', Icone: Trash2, perigo: true, aoTocar: () => setRemovendo(menu) }]} />
      ) : null}
      <PainelConfirmacao visivel={!!removendo} perigo titulo="Remover esta foto antiga?"
        mensagem="A foto sai da linha do tempo e da comparação do aluno e não dá para desfazer. As fotos que ele mesmo enviou não mudam."
        rotuloConfirmar="Remover foto" carregando={apagando} aoConfirmar={remover} aoCancelar={() => setRemovendo(null)} />
    </Cartao>
  );
}

/** O Comparar da ficha: a posição, as datas marcadas e a foto de cada data. Mora no cartão porque "Criar imagem" parte dele. */
function useComparacao(fotos: FotoDaLinha[]) {
  const [visao, setVisao] = useState<'lista' | 'comparar'>('lista');
  const [posicaoEscolhida, setPosicaoEscolhida] = useState<string | null>(null);
  const [datasMarcadas, setDatasMarcadas] = useState<Set<string>>(new Set());
  const [posicaoDasDatas, setPosicaoDasDatas] = useState<string | null>(null);
  const [trocas, setTrocas] = useState<Record<string, string>>({});
  const grupos = posicoesDe(fotos);
  const grupo = grupos.find((g) => g.chave === posicaoEscolhida) ?? grupos.at(0);
  if (grupo && grupo.chave !== posicaoDasDatas) {
    setPosicaoDasDatas(grupo.chave);
    setDatasMarcadas(new Set());
    setTrocas({});
  }
  const datas = grupo ? datasDaPosicao(grupo.fotos) : [];
  const escolhidas = grupo ? datas.filter((d) => datasMarcadas.has(d)).flatMap((data) => fotoEmUso(grupo.fotos, data, trocas[data]) ?? []) : [];
  return { visao, setVisao, grupos, grupo, setPosicaoEscolhida, datas, datasMarcadas, setDatasMarcadas, setTrocas, escolhidas };
}

function Corpo({ fotos, todas, filtros, aoLimpar, baixar, comparacao, daEquipe, aoAbrirMenu, peso, guardar, excluir, podeExcluir }: {
  /** As que passam no filtro, na Lista e no Comparar. */
  fotos: FotoDaLinha[];
  todas: FotoDaLinha[];
  filtros: ReactNode;
  aoLimpar: () => void;
  aoAbrirMenu?: (foto: FotoDaLinha) => void;
  peso?: PesoNasFotos;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  comparacao: ReturnType<typeof useComparacao>;
  daEquipe: boolean;
  guardar?: (foto: FotoDaLinha) => Promise<void>;
  /** `true` = saiu; com erro a foto continua aberta. */
  excluir?: (foto: FotoDaLinha) => Promise<boolean>;
  podeExcluir: (foto: FotoDaLinha) => boolean;
}) {
  const { cores } = useTema();
  const [larguraDaFileira, setLarguraDaFileira] = useState(0);
  const [ampliada, setAmpliada] = useState<FotoDaLinha | null>(null);
  const { visao, setVisao, grupos, grupo, setPosicaoEscolhida, datas, datasMarcadas, setDatasMarcadas, setTrocas, escolhidas } = comparacao;
  const pontas = escolhidas.length >= MINIMO_DATAS ? textoDaDiferenca(escolhidas[0], escolhidas[escolhidas.length - 1]) : null;
  const colunas = colunasNaTela(escolhidas.length);
  // Largura de cada foto: a fileira dividida pelas fotos, até o teto (em tela larga o par fica junto, não espalhado).
  const foto = larguraDaFileira > 0
    ? Math.min(LARGURA_MAXIMA_DA_FOTO, Math.floor((larguraDaFileira - ESPACO_ENTRE_FOTOS * (colunas - 1)) / colunas))
    : 0;

  const alternarData = (data: string) => {
    const { marcados } = alternarComLimite(datasMarcadas, data, !datasMarcadas.has(data), MAXIMO_DATAS);
    setDatasMarcadas(marcados);
  };

  return (
    <View style={estilos.corpo}>
      <Abas
        abas={[{ valor: 'lista', rotulo: 'Lista' }, { valor: 'comparar', rotulo: 'Comparar' }]}
        ativa={visao}
        aoMudar={setVisao}
      />
      {filtros}
      {fotos.length === 0 ? <Vazio Icone={ImageOff} titulo="Nenhuma foto com estes filtros" texto="Mude ou limpe os filtros para ver as fotos." acao={{ rotulo: 'Limpar filtros', aoTocar: aoLimpar }} /> : null}
      {visao === 'lista' && fotos.length > 0 ? <ListaDeFotos fotos={fotos} todas={todas} baixar={baixar} aoAbrir={setAmpliada} aoAbrirMenu={aoAbrirMenu} peso={peso} /> : null}
      {visao === 'comparar' && grupo ? (
        <View style={estilos.corpo}>
          <View style={estilos.chips} accessibilityRole="radiogroup">
            {grupos.map((g) => (
              <Chip key={g.chave} rotulo={g.rotulo} marcado={g.chave === grupo.chave} aoTocar={() => setPosicaoEscolhida(g.chave)} />
            ))}
          </View>
          <View style={estilos.chips}>
            {datas.map((data) => (
              <Chip
                key={data}
                rotulo={rotuloDaData(grupo.fotos, data)}
                marcado={datasMarcadas.has(data)}
                aoTocar={() => alternarData(data)}
              />
            ))}
          </View>
          <Botao
            rotulo="Primeira × última"
            tipo="secundario"
            aoTocar={() => setDatasMarcadas(new Set(primeiraEUltima(datas)))}
          />
          {escolhidas.length >= MINIMO_DATAS ? (
            // O par e o resumo formam um bloco: o resumo fica colado embaixo das fotos, as ações vêm depois.
            <View style={estilos.par}>
              {/* A fileira ocupa a largura do cartão só para ser medida; as fotos têm largura fixa e ficam juntas à esquerda. */}
              <View style={estilos.fileira} role="group" accessibilityLabel="Prévia da comparação" onLayout={(e) => setLarguraDaFileira(e.nativeEvent.layout.width)}>
                {foto > 0 ? escolhidas.map((f) => {
                  const varias = fotosDaData(grupo.fotos, f.data).length > 1;
                  return (
                    <View key={f.fotoId} style={[estilos.celula, { width: foto }]}>
                      {/* Mesma área para todas e a foto inteira (`contain`): nada é cortado de um lado só. */}
                      <ImagemProtegida
                        chave={`comparar:${f.fotoId}`}
                        carregar={() => baixar(f)}
                        descricao={`${f.posicao} ${rotuloDaData(grupo.fotos, f.data)}`}
                        tamanho={foto}
                        altura={Math.round(foto / PROPORCAO_DA_FOTO)}
                        ajuste="contain"
                        aoTocar={varias ? () => setTrocas((atual) => ({ ...atual, [f.data]: proximaFoto(grupo.fotos, f.data, f.fotoId) })) : undefined}
                      />
                      <Texto numerico variante="rotulo" cor={cores.texto}>{rotuloDaData(grupo.fotos, f.data)}</Texto>
                      <Texto numerico>{f.pesoKg == null ? SEM_DADO : `${numeroParaTela(f.pesoKg)} kg`}</Texto>
                    </View>
                  );
                }) : null}
              </View>
              {/* Variação neutra: sem cor nem "melhorou", porque subir ou descer de peso só tem sentido com a meta. */}
              {pontas ? <Texto numerico>{pontas}</Texto> : null}
            </View>
          ) : (
            <Texto variante="suave">Escolha de 2 a 4 datas.</Texto>
          )}
          {daEquipe ? <Texto variante="pequeno">Esta comparação fica só na ficha, com data e peso. Para divulgar, use Criar imagem.</Texto> : null}
        </View>
      ) : null}
      {ampliada ? <VisualizadorDeFotos fotos={fotos} fotoInicialId={ampliada.fotoId} baixar={baixar} aoFechar={() => setAmpliada(null)}
        aoBaixar={guardar} podeExcluir={podeExcluir} aoExcluir={excluir ? (f) => excluir(f).then((saiu) => { if (saiu) setAmpliada(null); }) : undefined} /> : null}
    </View>
  );
}

function Chip({ rotulo, marcado, aoTocar }: { rotulo: string; marcado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: marcado }}
      aria-selected={marcado}
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      // Seleção invertida (fundo `texto`, letra `fundo`), como no `Escolha`: reconhecível sem depender só da borda.
      style={[estilos.chip, { borderColor: marcado ? cores.texto : cores.borda, backgroundColor: marcado ? cores.texto : cores.superficie }]}
    >
      <Texto cor={marcado ? cores.fundo : cores.texto}>{rotulo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  chip: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1), minHeight: 44, justifyContent: 'center' },
  par: { gap: espaco(1) },
  fileira: { flexDirection: 'row', gap: ESPACO_ENTRE_FOTOS },
  celula: { gap: 2 },
});

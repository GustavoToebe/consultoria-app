import { ImageOff, Plus, Trash2 } from 'lucide-react-native';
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
  paresNaOrdem,
  posicoesDe,
  type ImagemDaComparacao,
  primeiraEUltima,
  proximaFoto,
  rotuloDaData,
  textoDaDiferenca,
  type PedidoDeComparacao,
} from '../dominio/comparacaoDeFotos';
import type { Enquadramento } from '../dominio/enquadramento';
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
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { baixarComparacao } from './baixarComparacao';
import { FolhaFotosAntigas } from './FolhaFotosAntigas';
import { filtroDoPeriodo, FiltrosDasFotos, regraDaEscolha, SEM_FILTRO } from './FiltrosDasFotos';
import { ListaDeFotos, type PesoNasFotos } from './ListaDeFotos';
import { FolhaPesoDoDia } from './PesoDoDia';
import { FolhaGerar } from './FolhaGerar';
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
 * Fotos do aluno: lista e comparação. Na ficha do treinador também gera a imagem.
 * No Histórico do aluno é o mesmo cartão, sem "Gerar imagem". `style` vai ao `Cartao` (o Corpo do Histórico o estica até a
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
  // Sem a lista de pesos (falhou ou ainda não chegou) não dá para saber se foi o aluno que informou: o lápis espera.
  const peso = aoMudarPeso && pesos.dados
    ? { podeEditar: (data: string) => !pesoDoDia(pesos.dados ?? [], data).soLeitura, aoEditar: setEditandoPeso } : undefined;
  return (
    <Cartao style={style} titulo="Fotos" periodo={temFoto && filtro.data === 'TUDO' ? periodoDesdeOPrimeiro(dados.map((f) => f.data)) : undefined}
      descricao={doAluno ? SOBRE_AS_FOTOS : undefined}
      aoLadoDoTitulo={doAluno ? undefined : temFoto ? <DicaDeTexto rotulo="Sobre as fotos" texto={SOBRE_AS_FOTOS} /> : null}
      acoes={permiteAntigas ? <Botao rotulo="Adicionar fotos antigas" tipo="acao" Icone={Plus} aoTocar={() => setAdicionando(true)} /> : undefined}>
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
          gerar={alunoId ? (pedido) => gerarComparacao(alunoId, pedido) : undefined}
          autorizadoEm={autorizadoEm ?? null}
          aoRecarregar={aoRecarregar}
          aoAbrirMenu={permiteAntigas ? setMenu : undefined}
          peso={peso}
          guardar={guardar}
          excluir={excluir}
          podeExcluir={(f) => podeExcluirFoto(f.origem, pode)}
        />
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

function Corpo({ fotos, todas, filtros, aoLimpar, baixar, gerar, autorizadoEm, aoRecarregar, aoAbrirMenu, peso, guardar, excluir, podeExcluir }: {
  /** As que passam no filtro, na Lista e no Comparar. */
  fotos: FotoDaLinha[];
  todas: FotoDaLinha[];
  filtros: ReactNode;
  aoLimpar: () => void;
  aoAbrirMenu?: (foto: FotoDaLinha) => void;
  peso?: PesoNasFotos;
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar?: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  aoRecarregar?: () => void;
  guardar?: (foto: FotoDaLinha) => Promise<void>;
  /** `true` = saiu; com erro a foto continua aberta. */
  excluir?: (foto: FotoDaLinha) => Promise<boolean>;
  podeExcluir: (foto: FotoDaLinha) => boolean;
}) {
  const { cores } = useTema();
  const [larguraDaFileira, setLarguraDaFileira] = useState(0);
  const [visao, setVisao] = useState<'lista' | 'comparar'>('lista');
  const [posicaoEscolhida, setPosicaoEscolhida] = useState<string | null>(null);
  const [datasMarcadas, setDatasMarcadas] = useState<Set<string>>(new Set());
  const [posicaoDasDatas, setPosicaoDasDatas] = useState<string | null>(null);
  const [trocas, setTrocas] = useState<Record<string, string>>({});
  const [ampliada, setAmpliada] = useState<FotoDaLinha | null>(null);
  const [folha, setFolha] = useState<'imagem' | 'carrossel' | null>(null);
  // Rascunho do enquadramento por foto: sobrevive a fechar e reabrir a folha e some ao sair da ficha (nada salvo).
  const [ajustes, setAjustes] = useState<Record<string, Enquadramento>>({});
  // Tamanho natural de cada foto (ou erro), do `onLoad` da prévia: guardado aqui para o pedido prender o ajuste certo
  // mesmo se a folha reabrir e "Baixar" vier antes de a foto carregar de novo.
  const [estadosDasFotos, setEstadosDasFotos] = useState<Record<string, EstadoDaFoto>>({});
  const grupos = posicoesDe(fotos);
  const grupo = grupos.find((g) => g.chave === posicaoEscolhida) ?? grupos[0];
  if (grupo && grupo.chave !== posicaoDasDatas) {
    setPosicaoDasDatas(grupo.chave);
    setDatasMarcadas(new Set());
    setTrocas({});
  }
  const datas = grupo ? datasDaPosicao(grupo.fotos) : [];
  const marcadas = datas.filter((d) => datasMarcadas.has(d));
  const escolhidas = marcadas
    .map((data) => (grupo ? fotoEmUso(grupo.fotos, data, trocas[data]) : undefined))
    .filter((f): f is FotoDaLinha => !!f);
  const pontas = escolhidas.length >= MINIMO_DATAS ? textoDaDiferenca(escolhidas[0], escolhidas[escolhidas.length - 1]) : null;
  const colunas = colunasNaTela(escolhidas.length);
  // Largura de cada foto: a fileira dividida pelas fotos, até o teto (em tela larga o par fica junto, não espalhado).
  const foto = larguraDaFileira > 0
    ? Math.min(LARGURA_MAXIMA_DA_FOTO, Math.floor((larguraDaFileira - ESPACO_ENTRE_FOTOS * (colunas - 1)) / colunas))
    : 0;
  const carrossel = grupo && marcadas.length === 2 ? paresNaOrdem(grupo.fotos, marcadas[0], marcadas[1]) : [];
  const imagensDaFolha: ImagemDaComparacao[] = folha === 'carrossel'
    ? carrossel
    : (folha === 'imagem' && escolhidas.length >= MINIMO_DATAS
      ? [{ chave: 'tela', rotulo: grupo?.rotulo ?? 'Comparação', fotos: escolhidas }]
      : []);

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
          {gerar ? (
            <LinhaDeAcoes>
              <Botao
                rotulo="Gerar imagem"
                tipo="acao"
                desabilitado={escolhidas.length < MINIMO_DATAS}
                aoTocar={() => setFolha('imagem')}
              />
              {carrossel.length >= 2 ? (
                <Botao rotulo="Gerar carrossel" tipo="acao" aoTocar={() => setFolha('carrossel')} />
              ) : null}
            </LinhaDeAcoes>
          ) : null}
        </View>
      ) : null}
      {ampliada ? <VisualizadorDeFotos fotos={fotos} fotoInicialId={ampliada.fotoId} baixar={baixar} aoFechar={() => setAmpliada(null)}
        aoBaixar={guardar} podeExcluir={podeExcluir} aoExcluir={excluir ? (f) => excluir(f).then((saiu) => { if (saiu) setAmpliada(null); }) : undefined} /> : null}
      {gerar && folha ? (
        <FolhaGerar
          titulo={folha === 'carrossel' ? 'Gerar carrossel' : 'Gerar imagem'}
          imagens={imagensDaFolha}
          baixar={baixar}
          gerar={gerar}
          autorizadoEm={autorizadoEm}
          ajustes={ajustes}
          aoMudarAjustes={setAjustes}
          estados={estadosDasFotos}
          aoMudarEstados={setEstadosDasFotos}
          aoFechar={() => setFolha(null)}
          aoRecarregar={aoRecarregar}
        />
      ) : null}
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

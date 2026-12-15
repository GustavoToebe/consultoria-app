import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useState } from 'react';

import {
  baixarFotoDaAnamnese,
  baixarFotoDoAluno,
  baixarFotoDoTreinador,
  fotosDoAluno,
  gerarComparacao,
  linhaDoTempoDeFotos,
} from '../api/rotas';
import type { FotoDaLinha } from '../api/tipos';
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
import { enviosDasFotos, gradeDasMiniaturas } from '../dominio/gradeDeFotos';
import { periodoDesdeOPrimeiro } from '../dominio/historicoDoAluno';
import { alternarComLimite } from '../dominio/selecaoMultipla';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { FolhaGerar } from './FolhaGerar';
import type { EstadoDaFoto } from './QuadroAjustavel';
import { VisualizadorDeFotos } from './VisualizadorDeFotos';
import { useCarregarDaFicha } from '../treinador/cacheDaFicha';

/** Teto da largura de cada foto na comparação: em tela larga o par fica junto, em vez de espalhado pelo cartão. */
const LARGURA_MAXIMA_DA_FOTO = 280;
const ESPACO_ENTRE_FOTOS = espaco(1);
/** Mesma área para todas as fotos, em retrato (3:4, o formato comum da câmera do celular em pé). */
const PROPORCAO_DA_FOTO = 3 / 4;

/**
 * Fotos do aluno: lista e comparação. Na ficha do treinador também gera a imagem.
 * No Histórico do aluno é o mesmo cartão, sem "Gerar imagem". `style` vai ao `Cartao` (o Corpo do Histórico o estica até a
 * altura do Peso, ao lado).
 */
export function CartaoFotos({ alunoId, autorizadoEm, aoRecarregar, style }: {
  alunoId?: string;
  autorizadoEm?: string | null;
  aoRecarregar?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const doAluno = !alunoId;
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(
    doAluno ? 'fotos:aluno' : `fotos:${alunoId}`,
    () => (doAluno ? linhaDoTempoDeFotos() : fotosDoAluno(alunoId)),
    !doAluno,
  );
  const baixar = (foto: FotoDaLinha) => {
    if (doAluno) return baixarFotoDoAluno(foto.fotoId);
    return foto.origem === 'ANAMNESE'
      ? baixarFotoDaAnamnese(foto.origemId, foto.fotoId)
      : baixarFotoDoTreinador(foto.origemId, foto.fotoId);
  };
  return (
    <Cartao style={style} titulo="Fotos" periodo={dados ? periodoDesdeOPrimeiro(dados.map((f) => f.data)) : undefined} descricao="Fotos enviadas na anamnese e nas atualizações.">
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {!dados && carregando ? <Esqueleto /> : null}
      {dados && dados.length === 0 ? <Texto variante="suave">Nenhuma foto enviada ainda.</Texto> : null}
      {dados && dados.length > 0 ? (
        <Corpo
          fotos={dados}
          baixar={baixar}
          gerar={alunoId ? (pedido) => gerarComparacao(alunoId, pedido) : undefined}
          autorizadoEm={autorizadoEm ?? null}
          aoRecarregar={aoRecarregar}
        />
      ) : null}
    </Cartao>
  );
}

function Corpo({ fotos, baixar, gerar, autorizadoEm, aoRecarregar }: {
  fotos: FotoDaLinha[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  gerar?: (pedido: PedidoDeComparacao) => Promise<Blob>;
  autorizadoEm: string | null;
  aoRecarregar?: () => void;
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
      {visao === 'lista' ? <Lista fotos={fotos} baixar={baixar} aoAbrir={setAmpliada} /> : null}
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
      {ampliada ? <VisualizadorDeFotos fotos={fotos} fotoInicialId={ampliada.fotoId} baixar={baixar} aoFechar={() => setAmpliada(null)} /> : null}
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

/**
 * Um grupo por envio, do mais recente ao mais antigo, com "11/11/2026 · Atualização · 90 kg" (`dominio/gradeDeFotos`), e as
 * miniaturas em grade na largura do cartão (perto de 120 px, a linha fecha sem sobra); tocar abre o visualizador.
 */
function Lista({ fotos, baixar, aoAbrir }: {
  fotos: FotoDaLinha[];
  baixar: (foto: FotoDaLinha) => Promise<Blob>;
  aoAbrir: (foto: FotoDaLinha) => void;
}) {
  const [largura, setLargura] = useState(0);
  const grade = gradeDasMiniaturas(largura, ESPACO_ENTRE_FOTOS);
  return (
    <View style={estilos.corpo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {grade ? enviosDasFotos(fotos).map((envio) => (
        <View key={envio.chave} style={estilos.envio}>
          <Texto numerico>{envio.rotulo}</Texto>
          <View style={estilos.grade}>
            {envio.fotos.map((foto) => (
              // Botão próprio: o `imagebutton` da `ImagemProtegida` não vira papel nenhum na web.
              <Pressable key={foto.fotoId} accessibilityRole="button" accessibilityLabel={`Abrir foto: ${foto.posicao || 'Foto'}, ${dataParaTela(foto.data)}`}
                onPress={() => aoAbrir(foto)} style={estilos.miniatura}>
                <ImagemProtegida chave={`lista:${foto.fotoId}`} carregar={() => baixar(foto)} descricao={foto.posicao}
                  tamanho={grade.tamanho} altura={Math.round(grade.tamanho / PROPORCAO_DA_FOTO)} dentroDeBotao />
              </Pressable>
            ))}
          </View>
        </View>
      )) : null}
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
  envio: { gap: espaco(1) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO_ENTRE_FOTOS },
  miniatura: { borderRadius: RAIO },
});

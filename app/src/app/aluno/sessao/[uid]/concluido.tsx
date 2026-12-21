import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, Check, CircleFadingPlus, Copy, Crop, Download, ImagePlus, Medal, Share2, Users, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type Svg from 'react-native-svg';

import { ErroApi } from '../../../../api/cliente';
import { useDescansoCorrendo } from '../../../../aluno/BarraDescanso';
import { CartaoDoTreino, type DadosDoCartao } from '../../../../aluno/CartaoDoTreino';
import { aparelhoComCamera } from '../../../../aluno/cartao/aparelhoComCamera';
import { CarrosselDoCartao } from '../../../../aluno/cartao/CarrosselDoCartao';
import { SeloSincronizacao } from '../../../../aluno/SeloSincronizacao';
import { textoDoErroDoCartao } from '../../../../aluno/cartao/erroDoCartao';
import { exportarCartao, modosDeSaida, pngDoCartao, SALVE_PELO_COMPARTILHAR, SEM_PERMISSAO_DA_GALERIA, type ModoDeSaida } from '../../../../aluno/cartao/exportarCartao';
import { fotoDoCartao } from '../../../../aluno/cartao/fotoDoCartao';
import { useFotoNoCartao } from '../../../../aluno/cartao/useFotoNoCartao';
import { FolhaAjustarFoto } from '../../../../aluno/atualizacao/fotos/FolhaAjustarFoto';
import type { OrigemDaFoto } from '../../../../aluno/atualizacao/fotos/prepararFoto';
import { EmojiDaComemoracao } from '../../../../aluno/comemoracao/EmojiDaComemoracao';
import { TelaDoAluno } from '../../../../aluno/TelaDoAluno';
import { guardarAnexosDoTreino } from '../../../../comunidade/anexosDoTreino';
import { enviarImagemAoMural } from '../../../../comunidade/fotosDoMural';
import { caminhoDaSessao, useSessaoDoDia } from '../../../../aluno/useSessaoDoDia';
import {
  arranjoDaFotoComLista,
  dimensoesDoCartao,
  exerciciosDoCartao,
  fraseDoNumero,
  fraseDosRecordes,
  inicioDoTexto,
  modeloNaTela,
  modelosDisponiveis,
  nomeDoArquivoDoCartao,
  recordesPorExercicio,
  ROTULO_DA_PROPORCAO,
  subtituloDoCartao,
  textoParaCopiar,
  tituloDoCartao,
  usaFoto,
  type ModeloDoCartao,
  type NumerosDoTreino,
  type Proporcao,
} from '../../../../dominio/cartaoDoTreino';
import { ROTULO_DO_RESULTADO, textoDaDuracao } from '../../../../dominio/conclusaoNaTela';
import { dataParaTela } from '../../../../dominio/formatos';
import { textoDoResultado } from '../../../../dominio/publicarResultado';
import { seriesMarcadas, textoDoVolumeAoVivo, volumeDaSessao } from '../../../../dominio/treinoAoVivo';
import { mostrarViaOvertraining } from '../../../../dominio/viaOvertraining';
import { useAluno } from '../../../../offline/AlunoProvider';
import { logoComoDataUri } from '../../../../pdf/logo';
import { useSessao } from '../../../../sessao/SessaoProvider';
import { espaco, fontes } from '../../../../tema/tokens';
import { useAviso } from '../../../../ui/Aviso';
import { textoDoErro } from '../../../../ui/erros';
import { Botao } from '../../../../ui/Botao';
import { Cabecalho } from '../../../../ui/Cabecalho';
import { Cartao } from '../../../../ui/Cartao';
import { Escolha } from '../../../../ui/Escolha';
import { Esqueleto } from '../../../../ui/Esqueleto';
import { Vazio } from '../../../../ui/Estados';
import { LinhaDeAcoes } from '../../../../ui/LinhaDeAcoes';
import { useDestaques } from '../../../../ui/NumeroDeDestaque';
import { Selo } from '../../../../ui/Selo';
import { Texto } from '../../../../ui/Texto';
import { useUnidadeDeCarga } from '../../../../ui/unidadeDeCargaEmUso';
import { useCarregar } from '../../../../ui/useCarregar';

/** Largura máxima da prévia por proporção (a altura da 9:16 fica perto de 530 px). */
const PREVIA_MAXIMA: Record<Proporcao, number> = { '9:16': 300, '4:5': 340 };
/** Os dois botões do carrossel (44) e os vãos ao lado da prévia. */
const LADOS_DO_CARROSSEL = 2 * 44 + 2 * espaco(1);
const INICIO = '/aluno';
/** A partir desta largura do corpo, comemoração à esquerda e cartão à direita. */
const LARGURA_DAS_COLUNAS = 960;

/**
 * "Mandou bem!" (Engajamento 0.4, refeito em 30/11/2026 com a D10): abre depois de "Salvar treino" e pelo "Ver resumo"
 * do treino concluído. 🎉, o número do treino, Duração, Volume e Séries, os recordes do dia e o cartão para compartilhar
 * (modelos por deslizar ou botões, 9:16 ou 4:5; Stories, Mais, Copiar texto e Baixar). "Concluído" volta ao Início. Tudo
 * do aparelho: funciona sem internet (a logo e a foto que já foi enviada só entram com conexão ou se já estiverem em memória).
 */
export default function TreinoConcluido() {
  const { uid, data: dataDaRota } = useLocalSearchParams<{ uid: string; data?: string }>();
  const dia = useSessaoDoDia(uid, dataDaRota);
  const aluno = useAluno();
  const { retornoHabilitado } = useSessao();
  const { avisar } = useAviso();
  const { violeta } = useDestaques();
  const unidade = useUnidadeDeCarga();
  const svg = useRef<Svg>(null);
  // Sem a navegação de baixo (execução), a tela cuida da área segura; com descanso correndo, a barra dele já cuida.
  const bordas: ('top' | 'bottom')[] = useDescansoCorrendo() ? ['top'] : ['top', 'bottom'];
  const [escolhido, setEscolhido] = useState<ModeloDoCartao | null>(null);
  const [proporcao, setProporcao] = useState<Proporcao>('9:16');
  const [disponivel, setDisponivel] = useState(PREVIA_MAXIMA['9:16']);
  const [larguraDoCorpo, setLarguraDoCorpo] = useState(0);
  const [saindo, setSaindo] = useState<ModoDeSaida | 'copiar' | 'publicar' | null>(null);
  const marca = aluno.pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  const { sessao, data, hoje } = dia;
  const voltar = caminhoDaSessao(uid ?? '', data);
  const conclusao = dia.carregado && dia.treino && sessao ? aluno.sessaoConcluidaDe(dia.treino.versaoId, sessao.uid, data) : null;
  const sessaoId = conclusao?.concluida ? conclusao.id ?? null : null;
  const fotosLocais = sessaoId ? aluno.midias.filter((m) => m.sessaoConcluidaId === sessaoId && m.tipo === 'FOTO') : [];
  const temFoto = !!sessaoId && (fotosLocais.length > 0 || (conclusao?.midias ?? 0) > 0);
  // Lida uma vez por treino (a fila apaga o arquivo do aparelho depois do envio): a tela guarda o data URI.
  const foto = useCarregar(temFoto ? `${sessaoId}|${fotosLocais.length}|${conclusao?.midias ?? 0}` : null, () =>
    fotoDoCartao({ sessaoId: sessaoId!, locais: fotosLocais, noServidor: (conclusao?.midias ?? 0) > 0, online: aluno.online }),
  );
  const fotoNoCartao = useFotoNoCartao(foto.dados ?? null);

  if (!dia.carregado) {
    return (
      <TelaDoAluno bordas={bordas}>
        <Cabecalho titulo="Mandou bem!" voltar={voltar} />
        <Esqueleto />
      </TelaDoAluno>
    );
  }
  if (!retornoHabilitado || !dia.treino || !sessao || !conclusao?.concluida) {
    return (
      <TelaDoAluno bordas={bordas}>
        <Cabecalho titulo="Treino" voltar={voltar} />
        <Vazio texto="Este treino não está concluído. Volte à lista do dia para concluir." />
        <Botao rotulo="Voltar à lista do dia" tipo="secundario" Icone={ArrowLeft} aoTocar={() => router.replace(voltar)} />
      </TelaDoAluno>
    );
  }

  const nome = conclusao.nome?.trim() || sessao.nome;
  const frase = fraseDoNumero(aluno.totalConcluidos, data, hoje);
  // Cada exercício como valeu no dia (a alternativa, se trocado): os recordes e o nome são dela.
  const doDia = sessao.exercicios.map((x) => dia.diaDe(x));
  const recordes = recordesPorExercicio(doDia.map((e) => ({ nome: e.nome, recordes: Object.values(dia.recordesDe(e)).flat() })));
  const textoDosRecordes = fraseDosRecordes(recordes, unidade);
  const numeros: NumerosDoTreino = {
    duracao: conclusao.duracaoSegundos != null ? textoDaDuracao(conclusao.duracaoSegundos) : '—',
    volume: textoDoVolumeAoVivo(volumeDaSessao(sessao, dia.registroDe, dia.config.metodologia), unidade),
    series: seriesMarcadas(sessao, dia.registroDe, dia.config.metodologia),
  };
  const subtitulo = subtituloDoCartao(nome, data);
  const dados: DadosDoCartao = {
    nomeDaConsultoria: marca?.nome ?? '',
    corPrimaria: marca?.corPrimaria ?? null,
    logo: logo.dados ?? null,
    foto: fotoNoCartao.atual,
    titulo: tituloDoCartao(aluno.totalConcluidos, data, hoje),
    subtitulo,
    numeros,
    duracaoSegundos: conclusao.duracaoSegundos,
    exercicios: exerciciosDoCartao(doDia, dia.registroDe, dia.config.metodologia),
    via: mostrarViaOvertraining(marca),
  };
  const modelos = modelosDisponiveis(!!dados.foto, dados.exercicios.length > 0);
  const modelo = modeloNaTela(escolhido, modelos);
  const largura = Math.min(PREVIA_MAXIMA[proporcao], disponivel);
  const modos = modosDeSaida();

  const sair = async (modo: ModoDeSaida) => {
    setSaindo(modo);
    try {
      const feito = await exportarCartao(svg.current, nomeDoArquivoDoCartao(data, proporcao), modo, dimensoesDoCartao(proporcao));
      // O desvio do Android antigo só informa: a pessoa pode ter fechado o compartilhar sem salvar.
      if (feito) avisar(feito, feito === SALVE_PELO_COMPARTILHAR ? 'neutro' : 'sucesso');
    } catch (erro) {
      const texto = textoDoErroDoCartao(erro);
      avisar(texto, 'perigo', texto === SEM_PERMISSAO_DA_GALERIA ? { rotulo: 'Abrir ajustes', aoTocar: () => void Linking.openSettings() } : undefined);
    } finally {
      setSaindo(null);
    }
  };
  const copiar = async () => {
    setSaindo('copiar');
    try {
      // Na web o `setStringAsync` não rejeita quando o navegador recusa: resolve `false`.
      const ok = await Clipboard.setStringAsync(textoParaCopiar({ subtitulo, numeros, exercicios: dados.exercicios, recordes: textoDosRecordes }));
      if (ok === false) throw new Error('recusada');
      avisar('Texto copiado', 'sucesso');
    } catch {
      avisar('Não foi possível copiar o texto. Tente de novo.', 'perigo');
    } finally {
      setSaindo(null);
    }
  };
  // Item 7 (01/12): o cartão escolhido (o mesmo PNG do "Baixar") vai como a 1ª foto pendente da publicação; nos modelos
  // com foto ele mostra a foto privada do aluno, então só gera e a pessoa decide na folha. Falhou ou a comunidade não
  // aceita foto dessa conta (403): abre só com o texto, como antes. Nada é publicado daqui.
  const publicarNaComunidade = async () => {
    setSaindo('publicar');
    let cartao: string | null = null;
    let cartaoId: string | null = null;
    try {
      cartao = await pngDoCartao(svg.current, dimensoesDoCartao(proporcao));
      if (!usaFoto(modelo)) cartaoId = await enviarImagemAoMural(cartao, 'aluno');
    } catch (erro) {
      // O motivo da API (ex.: o limite diário de fotos) diz por que tentar de novo não adianta.
      const motivo = erro instanceof ErroApi ? textoDoErro(erro) : textoDoErroDoCartao(erro);
      if (!(erro instanceof ErroApi && erro.status === 403)) avisar(`${motivo} A publicação abre sem o cartão.`, 'neutro');
    } finally {
      setSaindo(null);
    }
    const treino = guardarAnexosDoTreino({ cartao, cartaoId, cartaoComFoto: usaFoto(modelo), sessaoId: sessaoId ?? '', locais: fotosLocais, noServidor: (conclusao.midias ?? 0) > 0 });
    router.push({
      pathname: '/aluno/comunidade',
      params: { publicar: 'RESULTADO', treino, texto: textoDoResultado({ treino: nome, resultado: conclusao.resultado ?? null, recordes: recordes.length }) },
    });
  };
  // Pôr a foto leva direto ao cartão com ela; "Ajustar" a partir de um modelo sem foto também.
  const modeloComFoto: ModeloDoCartao = dados.exercicios.length ? 'fotoLista' : 'foto';
  const porFoto = async (origem: OrigemDaFoto) => {
    if (await fotoNoCartao.escolher(origem)) setEscolhido(usaFoto(modelo) ? modelo : modeloComFoto);
  };
  const quadro = dimensoesDoCartao(proporcao);
  const comLista = modelo === 'foto' ? false : dados.exercicios.length > 0;
  const inicioDosTextos = (comLista ? arranjoDaFotoComLista(dados.exercicios, quadro.altura).inicioDosTextos : inicioDoTexto(quadro.altura)) / quadro.altura;
  const medir = (e: LayoutChangeEvent) => setDisponivel(Math.max(160, Math.floor(e.nativeEvent.layout.width - LADOS_DO_CARROSSEL)));
  const concluir = () => router.replace(INICIO);

  const comemoracao = (
    <Cartao>
      <View style={estilos.heroi}>
        <EmojiDaComemoracao />
        <View style={estilos.textoDoHeroi}>
          {frase ? <Texto style={estilos.frase}>{frase}</Texto> : null}
          <View style={estilos.linha}>
            <Selo texto="Treino concluído" tipo="sucesso" />
            {conclusao.vistoEm ? <Selo texto="Visto pelo treinador" tipo="sucesso" /> : null}
            {conclusao.resultado ? <Texto variante="suave">{ROTULO_DO_RESULTADO[conclusao.resultado]}</Texto> : null}
          </View>
        </View>
      </View>
      <View style={estilos.numeros}>
        {([['Duração', numeros.duracao], ['Volume', numeros.volume], ['Séries', String(numeros.series)]] as const).map(([rotulo, valor]) => (
          <View key={rotulo} accessible accessibilityLabel={`${rotulo}: ${valor}`} style={estilos.numero}>
            <Texto variante="suave">{rotulo}</Texto>
            <Texto numerico style={estilos.valor}>{valor}</Texto>
          </View>
        ))}
      </View>
    </Cartao>
  );
  const blocoDosRecordes = textoDosRecordes ? (
    <Cartao>
      <View style={estilos.linhaDoRecorde}>
        <Medal size={20} color={violeta.cor} aria-hidden />
        <Texto numerico style={estilos.recorde}>{textoDosRecordes}</Texto>
      </View>
    </Cartao>
  ) : null;
  const compartilhar = (
    <Cartao titulo="Compartilhar">
      <View onLayout={medir} style={estilos.previa}>
        <CarrosselDoCartao modelos={modelos} atual={modelo} aoMudar={setEscolhido}>
          <CartaoDoTreino ref={svg} dados={dados} modelo={modelo} proporcao={proporcao} largura={largura} />
        </CarrosselDoCartao>
      </View>
      <LinhaDeAcoes>
        <Botao rotulo={dados.foto ? 'Trocar foto' : 'Usar minha foto'} tipo="acao" Icone={ImagePlus} carregando={fotoNoCartao.ocupado === 'galeria'}
          desabilitado={!!fotoNoCartao.ocupado} aoTocar={() => void porFoto('galeria')} />
        {/* No navegador do celular também: em parte dos Android a galeria não oferece a câmera. */}
        {aparelhoComCamera() ? (
          <Botao rotulo="Câmera" rotuloAcessivel="Tirar foto para o cartão" tipo="secundario" Icone={Camera} carregando={fotoNoCartao.ocupado === 'camera'}
            desabilitado={!!fotoNoCartao.ocupado} aoTocar={() => void porFoto('camera')} />
        ) : null}
        {dados.foto ? (
          <Botao rotulo="Ajustar" rotuloAcessivel="Ajustar a foto do cartão" tipo="secundario" Icone={Crop} desabilitado={!!fotoNoCartao.ocupado} aoTocar={fotoNoCartao.ajustar} />
        ) : null}
        {fotoNoCartao.escolhidaAqui ? (
          <Botao rotulo="Remover foto" tipo="secundario" Icone={X} desabilitado={!!fotoNoCartao.ocupado} aoTocar={fotoNoCartao.remover} />
        ) : null}
      </LinhaDeAcoes>
      <Escolha
        rotulo="Formato"
        opcoes={(['9:16', '4:5'] as const).map((p) => ({ valor: p, rotulo: ROTULO_DA_PROPORCAO[p] }))}
        valor={proporcao}
        aoMudar={setProporcao}
        segmentosIguais
      />
      <Texto variante="pequeno">
        O cartão não mostra peso corporal, medidas nem dieta. A foto que você escolhe aqui fica só neste aparelho até você compartilhar.
      </Texto>
      <LinhaDeAcoes>
        {/* shortcut: sem App ID da Meta, Stories abre o compartilhamento do sistema (exportarCartao); trocar quando houver o App ID. */}
        {modos.includes('stories') ? (
          <Botao rotulo="Stories (Instagram)" tipo="secundario" Icone={CircleFadingPlus} carregando={saindo === 'stories'} aoTocar={() => void sair('stories')} />
        ) : null}
        {modos.includes('compartilhar') ? (
          <Botao rotulo="Mais" rotuloAcessivel="Mais opções de compartilhar" tipo="secundario" Icone={Share2}
            carregando={saindo === 'compartilhar'} aoTocar={() => void sair('compartilhar')} />
        ) : null}
        <Botao rotulo="Copiar texto" tipo="secundario" Icone={Copy} carregando={saindo === 'copiar'} aoTocar={() => void copiar()} />
        <Botao rotulo="Baixar" rotuloAcessivel="Baixar imagem" tipo="secundario" Icone={Download} carregando={saindo === 'baixar'} aoTocar={() => void sair('baixar')} />
      </LinhaDeAcoes>
      {/* C11: abre a publicação RESULTADO com o texto pronto e editável e o cartão anexado (item 7); nada é publicado daqui. */}
      <Botao
        rotulo="Publicar na comunidade"
        tipo="secundario"
        Icone={Users}
        desabilitado={!aluno.online}
        motivo="Sem conexão: a comunidade precisa de internet."
        carregando={saindo === 'publicar'}
        aoTocar={() => void publicarNaComunidade()}
      />
      <FolhaAjustarFoto
        emAndamento={fotoNoCartao.emAjuste}
        rotulo="cartão do treino"
        ocupado={fotoNoCartao.ocupado === 'ajuste'}
        erro={fotoNoCartao.erro}
        quadroFixo={quadro}
        inicioDosTextos={inicioDosTextos}
        aoUsar={(tamanho, enquadramento, cobertura) => {
          void fotoNoCartao.usar(tamanho, enquadramento, cobertura, quadro).then((mudou) => {
            if (mudou && !usaFoto(modelo)) setEscolhido(modeloComFoto);
          });
        }}
        aoTrocar={() => undefined}
        aoFechar={fotoNoCartao.fecharAjuste}
      />
    </Cartao>
  );
  // Duas colunas quando cabem o cartão (520) e a comemoração ao lado; senão, uma coluna com "Concluído" no cabeçalho,
  // sempre à vista (o cartão é longo e empurraria a saída para o fim da rolagem).
  const colunas = larguraDoCorpo >= LARGURA_DAS_COLUNAS;
  const botaoConcluido = <Botao rotulo="Concluído" Icone={Check} cheio={colunas} aoTocar={concluir} />;

  return (
    <TelaDoAluno bordas={bordas}>
      <Cabecalho titulo="Mandou bem!" subtitulo={`${nome} · ${dataParaTela(data)}`} voltar={voltar} acoes={colunas ? undefined : botaoConcluido} />
      <SeloSincronizacao noRodape />
      <View onLayout={(e) => setLarguraDoCorpo(Math.floor(e.nativeEvent.layout.width))} style={colunas ? estilos.colunas : estilos.pilha}>
        {colunas ? (
          <>
            <View style={estilos.colunaPrincipal}>
              {comemoracao}
              {blocoDosRecordes}
              {botaoConcluido}
            </View>
            <View style={estilos.colunaDoCartao}>{compartilhar}</View>
          </>
        ) : (
          <>
            {comemoracao}
            {blocoDosRecordes}
            {compartilhar}
          </>
        )}
      </View>
    </TelaDoAluno>
  );
}

const estilos = StyleSheet.create({
  heroi: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  textoDoHeroi: { flex: 1, minWidth: 0, gap: espaco(1) },
  frase: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap' },
  numeros: { flexDirection: 'row', gap: espaco(2) },
  // A largura de cada número segue o conteúdo ("2.930 kg" pede mais que "6"): nada quebra em 390.
  numero: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 2 },
  valor: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  linhaDoRecorde: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  recorde: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  previa: { width: '100%' },
  pilha: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaPrincipal: { flex: 1, minWidth: 0, gap: espaco(3) },
  colunaDoCartao: { width: 520, flexShrink: 0 },
});

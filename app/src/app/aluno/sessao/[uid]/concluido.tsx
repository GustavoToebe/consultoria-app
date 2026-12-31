import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Copy, Layers, Medal, ShieldCheck, Smartphone, Users, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';

import { ErroApi } from '../../../../api/cliente';
import { doMesmoDono } from '../../../../api/dono';
import { useDescansoCorrendo } from '../../../../aluno/BarraDescanso';
import { CartaoDoTreino, inicioDosTextosNaFoto, type DadosDoCartao } from '../../../../aluno/CartaoDoTreino';
import { CompartilharCartao } from '../../../../aluno/cartao/CompartilharCartao';
import { EscolhaDeLayout } from '../../../../aluno/cartao/EscolhaDeLayout';
import { SeloSincronizacao } from '../../../../aluno/SeloSincronizacao';
import { textoDoErroDoCartao } from '../../../../aluno/cartao/erroDoCartao';
import { pngDoCartao } from '../../../../aluno/cartao/exportarCartao';
import { fotoDoCartao } from '../../../../aluno/cartao/fotoDoCartao';
import { useFotoNoCartao } from '../../../../aluno/cartao/useFotoNoCartao';
import { MidiasEnviadas } from '../../../../aluno/salvar/MidiasEnviadas';
import { EmojiDaComemoracao } from '../../../../aluno/comemoracao/EmojiDaComemoracao';
import { Celebracao } from '../../../../aluno/conquistas/Celebracao';
import { TelaDoAluno } from '../../../../aluno/TelaDoAluno';
import { guardarAnexosDoTreino } from '../../../../comunidade/anexosDoTreino';
import { enviarImagemAoMural } from '../../../../comunidade/fotosDoMural';
import { useMapaDeTreinos } from '../../../../aluno/useMapaDeTreinos';
import { caminhoDaSessao, useSessaoDoDia } from '../../../../aluno/useSessaoDoDia';
import {
  dimensoesDoCartao,
  exerciciosDoCartao,
  fraseDoNumero,
  fraseDosRecordes,
  fundoNaTela,
  fundosDisponiveis,
  numerosDoCartao,
  NOTA_DO_TRANSPARENTE,
  PRIVACIDADE_DO_CARTAO,
  nomeDoArquivoDoCartao,
  recordesPorExercicio,
  subtituloDoCartao,
  textoParaCopiar,
  tituloDoCartao,
  type FundoDoCartao,
  type Proporcao,
} from '../../../../dominio/cartaoDoTreino';
import { sessaoSoGuia } from '../../../../dominio/conclusaoComSeries';
import { contagemDeSeries } from '../../../../dominio/conclusaoDoTreino';
import { seloDaConclusao, textoDaDuracao } from '../../../../dominio/conclusaoNaTela';
import { dataParaTela } from '../../../../dominio/formatos';
import {
  guardarLayoutDoCartao,
  LAYOUTS_DO_CARTAO,
  lerLayoutDoCartao,
  linhaDoTreino,
  melhoresSeries,
  motivoSemLayout,
  resumoEmUmaLinha,
  textoDaMelhorSerie,
  textoDaSequencia,
  ultimosSeteDias,
  type LayoutDoCartao,
} from '../../../../dominio/layoutsDoCartao';
import { textoDoResultado } from '../../../../dominio/publicarResultado';
import { serieMarcada } from '../../../../dominio/totaisDoTreino';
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
import { Esqueleto } from '../../../../ui/Esqueleto';
import { Vazio } from '../../../../ui/Estados';
import { comIcones } from '../../../../ui/ListaComIcones';
import { useDestaques } from '../../../../ui/NumeroDeDestaque';
import { Selo } from '../../../../ui/Selo';
import { Texto } from '../../../../ui/Texto';
import { useUnidadeDeCarga } from '../../../../ui/unidadeDeCargaEmUso';
import { useCarregar } from '../../../../ui/useCarregar';

const INICIO = '/aluno';
/** A partir desta largura do corpo, comemoração à esquerda e cartão à direita. */
const LARGURA_DAS_COLUNAS = 960;
const PRIVACIDADE = comIcones([...PRIVACIDADE_DO_CARTAO, NOTA_DO_TRANSPARENTE], [ShieldCheck, Smartphone, Layers]);
const SEM_CONEXAO = 'Sem conexão: a comunidade precisa de internet.';
/** A publicação vira JPEG, que não tem transparência. */
const SEM_TRANSPARENTE = 'A comunidade não aceita fundo transparente: escolha outro fundo.';
/**
 * "Mandou bem!" (Engajamento 0.4, refeito em 30/11/2026 com a D10; 21/12: selo único, "Fechar" no cabeçalho e as grades de
 * botões): abre depois de "Salvar treino" e pelo "Ver resumo" do treino concluído. 🎉, o número do treino, um selo só
 * ("Treino completo" ou "Fiz em parte · 8 de 15 séries"), Duração, Volume e Séries, os recordes do dia e o cartão para
 * compartilhar (prévia, Layout, Formato, foto, "Compartilhar nos Stories" e a grade Baixar, Copiar, Publicar e Mais opções). Tudo
 * do aparelho: funciona sem internet (a logo e a foto que já foi enviada só entram com conexão ou se já estiverem em memória).
 */
export default function TreinoConcluido() {
  const { uid, data: dataDaRota } = useLocalSearchParams<{ uid: string; data?: string }>();
  const dia = useSessaoDoDia(uid, dataDaRota);
  const aluno = useAluno();
  const { retornoHabilitado, usuario } = useSessao();
  const { avisar } = useAviso();
  const { violeta } = useDestaques();
  const unidade = useUnidadeDeCarga();
  const svg = useRef<Svg>(null);
  // Sem a navegação de baixo (execução), a tela cuida da área segura; com descanso correndo, a barra dele já cuida.
  const bordas: ('top' | 'bottom')[] = useDescansoCorrendo() ? ['top'] : ['top', 'bottom'];
  const [fundoEscolhido, setFundoEscolhido] = useState<FundoDoCartao | null>(null);
  const [layoutEscolhido, setLayoutEscolhido] = useState<LayoutDoCartao | null>(null);
  const usuarioId = usuario?.id ?? null;
  const layoutLembrado = useCarregar(usuarioId, lerLayoutDoCartao);
  const [proporcao, setProporcao] = useState<Proporcao>('9:16');
  const [larguraDoCorpo, setLarguraDoCorpo] = useState(0);
  const [saindo, setSaindo] = useState<'copiar' | 'publicar' | null>(null);
  const marca = aluno.pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  const { sessao, data, hoje } = dia;
  const mapa = useMapaDeTreinos(hoje);
  const voltar = caminhoDaSessao(uid ?? '', data);
  const conclusao = dia.carregado && dia.treino && sessao ? aluno.sessaoConcluidaDe(dia.treino.versaoId, sessao.uid, data) : null;
  const sessaoId = conclusao?.concluida ? conclusao.id ?? null : null;
  const fotosLocais = sessaoId ? aluno.midias.filter((m) => m.sessaoConcluidaId === sessaoId && m.tipo === 'FOTO') : [];
  const temFoto = !!sessaoId && (fotosLocais.length > 0 || (conclusao?.midias ?? 0) > 0);
  // Lida uma vez por treino (a fila apaga o arquivo do aparelho depois do envio): a tela guarda o data URI. `apagadas`
  // marca a leitura: a foto que o aluno acabou de apagar não pode seguir no cartão enquanto a outra não chega.
  const [apagadas, setApagadas] = useState(0);
  const foto = useCarregar(temFoto ? `${sessaoId}|${fotosLocais.length}|${conclusao?.midias ?? 0}|${apagadas}` : null, async () => ({
    vez: apagadas,
    uri: await fotoDoCartao({ sessaoId: sessaoId!, locais: fotosLocais, noServidor: (conclusao?.midias ?? 0) > 0, online: aluno.online }),
  }));
  const fotoNoCartao = useFotoNoCartao(temFoto && foto.dados?.vez === apagadas ? foto.dados.uri : null);
  const temEnviada = !!sessaoId && ((conclusao?.midias ?? 0) > 0 || aluno.midias.some((m) => m.sessaoConcluidaId === sessaoId && m.estado === 'enviada'));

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
  const metodologia = dia.config.metodologia;
  const volume = volumeDaSessao(sessao, dia.registroDe, metodologia);
  const series = seriesMarcadas(sessao, dia.registroDe, metodologia);
  const soGuia = sessaoSoGuia(sessao, metodologia);
  // No topo da tela a ausência é "—" (regra do app); no cartão e no texto copiado só entra o que existe (D3, 21/12). Sessão
  // só-guia (aquecimento, FS) não tem volume nem séries a registrar: só a duração.
  const duracaoNaTela: readonly [string, string] = ['Duração', conclusao.duracaoSegundos != null ? textoDaDuracao(conclusao.duracaoSegundos) : '—'];
  const numerosDaTela: readonly (readonly [string, string])[] = soGuia
    ? [duracaoNaTela]
    : [duracaoNaTela, ['Volume', textoDoVolumeAoVivo(volume, unidade)], ['Séries', String(series)]];
  const numeros = numerosDoCartao({ duracaoSegundos: conclusao.duracaoSegundos, volume, series, unidade });
  const contagem = contagemDeSeries(sessao, (u) => serieMarcada(dia.registroDe(u)), metodologia);
  const selo = seloDaConclusao({ ...contagem, soGuia, resultado: conclusao.resultado ?? null });
  const subtitulo = subtituloDoCartao(nome, data);
  const dados: DadosDoCartao = {
    nomeDaConsultoria: marca?.nome ?? '',
    corPrimaria: marca?.corPrimaria ?? null,
    logo: logo.dados ?? null,
    foto: fotoNoCartao.atual,
    titulo: tituloDoCartao(aluno.totalConcluidos, data, hoje),
    linhaDoTreino: linhaDoTreino(nome, data),
    resumo: resumoEmUmaLinha(nome, data, numeros),
    resumoComVolume: resumoEmUmaLinha(nome, data, numeros, true),
    numeros,
    exercicios: exerciciosDoCartao(doDia, dia.registroDe, dia.config.metodologia),
    melhores: melhoresSeries({
      exercicios: doDia, metodologia: dia.config.metodologia, registroDe: dia.registroDe, recordesDe: dia.recordesDe, recordesDoPacote: aluno.pacote?.pacote.recordes, registros: aluno.registros,
      versaoId: dia.treino.versaoId, data,
    }).map((m) => ({ nome: m.nome, recorde: m.recorde, ...textoDaMelhorSerie(m, unidade) })),
    dias: ultimosSeteDias(hoje, mapa.porDia),
    sequencia: textoDaSequencia(mapa.semanasSeguidas),
    via: mostrarViaOvertraining(marca),
  };
  const fundos = fundosDisponiveis(!!dados.foto);
  const fundo = fundoNaTela(fundoEscolhido, fundos);
  const comFoto = fundo === 'foto';
  // O lembrado neste aparelho pode pedir dado que este treino não tem: aí vale o clássico, sem esquecer a escolha.
  const layoutPedido = layoutEscolhido ?? layoutLembrado.dados ?? 'classico';
  const layout = motivoSemLayout(layoutPedido, dados) ? 'classico' : layoutPedido;
  const escolherLayout = (l: LayoutDoCartao) => {
    setLayoutEscolhido(l);
    if (usuarioId) void guardarLayoutDoCartao(usuarioId, l);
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
  // Item 7 (01/12): o cartão escolhido (o mesmo PNG do "Baixar") vai como a 1ª foto pendente da publicação; com
  // a foto de fundo ele mostra a foto privada do aluno, então só gera e a pessoa decide na folha. Falhou ou a comunidade não
  // aceita foto dessa conta (403): abre só com o texto, como antes. Nada é publicado daqui.
  const publicarNaComunidade = async () => {
    setSaindo('publicar');
    let cartao: string | null = null;
    let cartaoId: string | null = null;
    const meu = doMesmoDono();
    try {
      cartao = await pngDoCartao(svg.current, dimensoesDoCartao(proporcao));
      if (!comFoto) cartaoId = await enviarImagemAoMural(cartao, 'aluno', meu);
    } catch (erro) {
      // O motivo da API (ex.: o limite diário de fotos) diz por que tentar de novo não adianta.
      const motivo = erro instanceof ErroApi ? textoDoErro(erro) : textoDoErroDoCartao(erro);
      if (!(erro instanceof ErroApi && erro.status === 403)) avisar(`${motivo} A publicação abre sem o cartão.`, 'neutro');
    } finally {
      setSaindo(null);
    }
    const treino = guardarAnexosDoTreino({ cartao, cartaoId, cartaoComFoto: comFoto, sessaoId: sessaoId ?? '', locais: fotosLocais, noServidor: (conclusao.midias ?? 0) > 0 });
    router.push({
      pathname: '/aluno/comunidade',
      params: { publicar: 'RESULTADO', treino, texto: textoDoResultado({ treino: nome, resultado: conclusao.resultado ?? null, recordes: recordes.length }) },
    });
  };
  const fechar = () => router.replace(INICIO);

  const comemoracao = (
    <Cartao>
      <View style={estilos.heroi}>
        <EmojiDaComemoracao />
        <View style={estilos.textoDoHeroi}>
          {frase ? <Texto style={estilos.frase}>{frase}</Texto> : null}
          <View style={estilos.linha}>
            {/* Um selo só por estado (21/12): a contagem das séries decide; "Visto pelo treinador" é informação, não estado. */}
            <Selo texto={selo.texto} tipo={selo.tipo} />
            {conclusao.vistoEm ? <Texto variante="suave">Visto pelo treinador</Texto> : null}
          </View>
        </View>
      </View>
      <View style={estilos.numeros}>
        {numerosDaTela.map(([rotulo, valor]) => (
          <View key={rotulo} accessible accessibilityLabel={`${rotulo}: ${valor}`} style={estilos.numero}>
            <Texto variante="suave">{rotulo}</Texto>
            <Texto numerico style={estilos.valor}>{valor}</Texto>
          </View>
        ))}
      </View>
    </Cartao>
  );
  // Só depois de a fila esvaziar (treino feito sem internet aparece quando sincronizar): o servidor calcula no envio.
  const conquistas = <Celebracao chave={aluno.online && aluno.pendentes === 0 && sessaoId ? `novidades:${sessaoId}` : null} />;
  const blocoDosRecordes = textoDosRecordes ? (
    <Cartao>
      <View style={estilos.linhaDoRecorde}>
        <Medal size={20} color={violeta.cor} aria-hidden />
        <Texto numerico style={estilos.recorde}>{textoDosRecordes}</Texto>
      </View>
    </Cartao>
  ) : null;
  const enviadas = temEnviada ? <MidiasEnviadas key={sessaoId} sessaoId={sessaoId!} noServidor={conclusao.midias ?? 0} aoApagar={() => {
    setApagadas((n) => n + 1);
    fotoNoCartao.esquecerDoTreino();
  }} /> : null;
  const compartilhar = (
    <CompartilharCartao
      svg={svg}
      desenho={(largura) => <CartaoDoTreino ref={svg} dados={dados} layout={layout} fundo={fundo} proporcao={proporcao} largura={largura} />}
      layouts={<EscolhaDeLayout atual={layout} aoMudar={escolherLayout} opcoes={LAYOUTS_DO_CARTAO} motivo={(l) => motivoSemLayout(l, dados)} />}
      fundos={fundos}
      fundo={fundo}
      aoMudarFundo={setFundoEscolhido}
      proporcao={proporcao}
      aoMudarProporcao={setProporcao}
      foto={fotoNoCartao}
      inicioDosTextos={inicioDosTextosNaFoto(dados, layout, proporcao)}
      nomeDoArquivo={nomeDoArquivoDoCartao(data, proporcao)}
      rotulo="cartão do treino"
      extras={[
        { rotulo: 'Copiar texto', Icone: Copy, carregando: saindo === 'copiar', aoTocar: () => void copiar() },
        // C11: abre a publicação RESULTADO com o texto pronto e editável e o cartão anexado (item 7); nada é publicado daqui.
        { rotulo: 'Publicar na comunidade', Icone: Users, desabilitado: !aluno.online || fundo === 'transparente', carregando: saindo === 'publicar', aoTocar: () => void publicarNaComunidade() },
      ]}
      // O motivo fica fora da célula para as células manterem a mesma altura.
      aviso={!aluno.online ? SEM_CONEXAO : fundo === 'transparente' ? SEM_TRANSPARENTE : null}
      notas={PRIVACIDADE}
    />
  );
  // Duas colunas quando cabem o cartão (520) e a comemoração ao lado; senão, uma coluna. "Fechar" fica sempre no cabeçalho
  // (21/12: saiu o "✓ Concluído", que parecia estado e não ação).
  const colunas = larguraDoCorpo >= LARGURA_DAS_COLUNAS;
  const botaoFechar = <Botao rotulo="Fechar" rotuloAcessivel="Fechar e voltar ao Início" tipo="secundario" Icone={X} aoTocar={fechar} />;

  return (
    <TelaDoAluno bordas={bordas}>
      <Cabecalho titulo="Mandou bem!" subtitulo={`${nome} · ${dataParaTela(data)}`} voltar={voltar} acoes={botaoFechar} />
      <SeloSincronizacao noRodape />
      <View onLayout={(e) => setLarguraDoCorpo(Math.floor(e.nativeEvent.layout.width))} style={colunas ? estilos.colunas : estilos.pilha}>
        {colunas ? (
          <>
            <View style={estilos.colunaPrincipal}>
              {comemoracao}
              {conquistas}
              {blocoDosRecordes}
              {enviadas}
            </View>
            <View style={estilos.colunaDoCartao}>{compartilhar}</View>
          </>
        ) : (
          <>
            {comemoracao}
            {conquistas}
            {blocoDosRecordes}
            {enviadas}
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
  pilha: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaPrincipal: { flex: 1, minWidth: 0, gap: espaco(3) },
  colunaDoCartao: { width: 520, flexShrink: 0 },
});

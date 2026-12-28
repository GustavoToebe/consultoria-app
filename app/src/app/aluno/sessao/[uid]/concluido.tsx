import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, CircleFadingPlus, Copy, Crop, Download, ImagePlus, Medal, Settings, Share2, ShieldCheck, Smartphone, Trash2, Users, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type Svg from 'react-native-svg';

import { ErroApi } from '../../../../api/cliente';
import { useDescansoCorrendo } from '../../../../aluno/BarraDescanso';
import { CartaoDoTreino, inicioDosTextosNaFoto, type DadosDoCartao } from '../../../../aluno/CartaoDoTreino';
import { aparelhoComCamera } from '../../../../aluno/cartao/aparelhoComCamera';
import { CarrosselDoCartao } from '../../../../aluno/cartao/CarrosselDoCartao';
import { EscolhaDeLayout } from '../../../../aluno/cartao/EscolhaDeLayout';
import { SeloSincronizacao } from '../../../../aluno/SeloSincronizacao';
import { textoDoErroDoCartao } from '../../../../aluno/cartao/erroDoCartao';
import { exportarCartao, modosDeSaida, pngDoCartao, SALVE_PELO_COMPARTILHAR, SEM_PERMISSAO_DA_GALERIA, type ModoDeSaida } from '../../../../aluno/cartao/exportarCartao';
import { fotoDoCartao } from '../../../../aluno/cartao/fotoDoCartao';
import { useFotoNoCartao } from '../../../../aluno/cartao/useFotoNoCartao';
import { FolhaAjustarFoto } from '../../../../aluno/atualizacao/fotos/FolhaAjustarFoto';
import { MENSAGEM_SEM_CAMERA, type OrigemDaFoto } from '../../../../aluno/atualizacao/fotos/prepararFoto';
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
  PRIVACIDADE_DO_CARTAO,
  nomeDoArquivoDoCartao,
  recordesPorExercicio,
  ROTULO_DA_PROPORCAO,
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
import { Escolha } from '../../../../ui/Escolha';
import { Esqueleto } from '../../../../ui/Esqueleto';
import { Alerta, Vazio } from '../../../../ui/Estados';
import { comIcones, ListaComIcones } from '../../../../ui/ListaComIcones';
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
const PRIVACIDADE = comIcones(PRIVACIDADE_DO_CARTAO, [ShieldCheck, Smartphone]);
const SEM_CONEXAO = 'Sem conexão: a comunidade precisa de internet.';
/** Vão entre as duas colunas das grades de botões (o mesmo do `LinhaDeAcoes`). */
const VAO_DA_GRADE = espaco(1);
/** O rótulo mais longo da grade ("Publicar na comunidade") em 15 px semi, com o ícone e o vão dele: ~210 px de conteúdo. */
const CONTEUDO_DO_MAIOR_ROTULO = 210;
/** Duas linhas de rótulo no botão: a altura que toda a grade assume quando uma célula quebra (todas iguais, 21/12). */
const ALTURA_DE_DUAS_LINHAS = 64;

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
  const [disponivel, setDisponivel] = useState(PREVIA_MAXIMA['9:16']);
  const [larguraDoCorpo, setLarguraDoCorpo] = useState(0);
  const [larguraDoCartao, setLarguraDoCartao] = useState(0);
  const [saindo, setSaindo] = useState<ModoDeSaida | 'copiar' | 'publicar' | null>(null);
  const marca = aluno.pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  const { sessao, data, hoje } = dia;
  const mapa = useMapaDeTreinos(hoje);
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
  // Item 7 (01/12): o cartão escolhido (o mesmo PNG do "Baixar") vai como a 1ª foto pendente da publicação; com
  // a foto de fundo ele mostra a foto privada do aluno, então só gera e a pessoa decide na folha. Falhou ou a comunidade não
  // aceita foto dessa conta (403): abre só com o texto, como antes. Nada é publicado daqui.
  const publicarNaComunidade = async () => {
    setSaindo('publicar');
    let cartao: string | null = null;
    let cartaoId: string | null = null;
    try {
      cartao = await pngDoCartao(svg.current, dimensoesDoCartao(proporcao));
      if (!comFoto) cartaoId = await enviarImagemAoMural(cartao, 'aluno');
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
  // Pôr a foto leva direto ao cartão com ela; "Ajustar" a partir de um fundo sem foto também.
  const porFoto = async (origem: OrigemDaFoto) => {
    if (await fotoNoCartao.escolher(origem)) setFundoEscolhido('foto');
  };
  const quadro = dimensoesDoCartao(proporcao);
  const medir = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    setLarguraDoCartao(w);
    setDisponivel(Math.max(160, w - LADOS_DO_CARROSSEL));
  };
  const fechar = () => router.replace(INICIO);
  // Uma altura para a grade inteira: se a célula não comporta o rótulo mais longo numa linha, todas ganham duas.
  const celula = (larguraDoCartao - VAO_DA_GRADE) / 2;
  const alturaDaGrade = larguraDoCartao > 0 && celula - 2 * espaco(2) < CONTEUDO_DO_MAIOR_ROTULO ? ALTURA_DE_DUAS_LINHAS : undefined;
  const naGrade = [estilos.celula, alturaDaGrade ? { minHeight: alturaDaGrade } : null];
  const comCamera = aparelhoComCamera();
  const nomeDaFoto = dados.foto ? 'Trocar foto' : 'Usar minha foto';
  const comCompartilhar = modos.includes('stories');
  const baixar = (principal: boolean) => (
    <Botao rotulo="Baixar imagem" tipo={principal ? 'primario' : 'secundario'} Icone={Download} cheio={principal} carregando={saindo === 'baixar'}
      style={principal ? undefined : naGrade} aoTocar={() => void sair('baixar')} />
  );
  const botaoCopiar = <Botao rotulo="Copiar texto" tipo="secundario" Icone={Copy} carregando={saindo === 'copiar'} style={naGrade} aoTocar={() => void copiar()} />;
  const ocupado = !!fotoNoCartao.ocupado;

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
  const compartilhar = (
    <Cartao titulo="Compartilhar">
      <View onLayout={medir} style={estilos.previa}>
        <CarrosselDoCartao fundos={fundos} atual={fundo} aoMudar={setFundoEscolhido}>
          <CartaoDoTreino ref={svg} dados={dados} layout={layout} fundo={fundo} proporcao={proporcao} largura={largura} />
        </CarrosselDoCartao>
      </View>
      <EscolhaDeLayout atual={layout} aoMudar={escolherLayout} dados={dados} />
      <Escolha
        rotulo="Formato"
        opcoes={(['9:16', '4:5'] as const).map((p) => ({ valor: p, rotulo: ROTULO_DA_PROPORCAO[p] }))}
        valor={proporcao}
        aoMudar={setProporcao}
        segmentosIguais
      />
      {/* A foto (21/12): duas colunas iguais, o mesmo destaque; com foto escolhida aqui, "Trocar" e "Remover" no lugar.
          Rótulo de uma palavra (22/12): "Usar minha foto" quebrava em duas linhas na meia largura do celular; o nome inteiro fica no leitor de tela. */}
      <View style={estilos.linhaDeDois}>
        {fotoNoCartao.escolhidaAqui ? (
          <>
            <Botao rotulo="Trocar" rotuloAcessivel="Trocar foto" tipo="acao" Icone={ImagePlus} carregando={fotoNoCartao.ocupado === 'galeria'} desabilitado={ocupado}
              style={estilos.celula} aoTocar={() => void porFoto('galeria')} />
            <Botao rotulo="Remover" rotuloAcessivel="Remover foto" tipo="secundario" Icone={Trash2} desabilitado={ocupado} style={estilos.celula} aoTocar={fotoNoCartao.remover} />
          </>
        ) : (
          <>
            <Botao rotulo={comCamera ? 'Galeria' : nomeDaFoto} rotuloAcessivel={nomeDaFoto} tipo="acao" Icone={ImagePlus} carregando={fotoNoCartao.ocupado === 'galeria'}
              desabilitado={ocupado} style={estilos.celula} aoTocar={() => void porFoto('galeria')} />
            {/* No navegador do celular também: em parte dos Android a galeria não oferece a câmera. */}
            {comCamera ? (
              <Botao rotulo="Câmera" rotuloAcessivel="Tirar foto para o cartão" tipo="acao" Icone={Camera} carregando={fotoNoCartao.ocupado === 'camera'}
                desabilitado={ocupado} style={estilos.celula} aoTocar={() => void porFoto('camera')} />
            ) : null}
          </>
        )}
      </View>
      {fotoNoCartao.semCamera ? (
        <Alerta tom="atencao" texto={MENSAGEM_SEM_CAMERA}>
          <Botao rotulo="Abrir configurações" tipo="secundario" Icone={Settings} aoTocar={() => void Linking.openSettings()} />
        </Alerta>
      ) : null}
      {dados.foto ? (
        <Botao rotulo="Ajustar foto" rotuloAcessivel="Ajustar a foto do cartão" tipo="secundario" Icone={Crop} cheio desabilitado={ocupado} aoTocar={fotoNoCartao.ajustar} />
      ) : null}
      {/* shortcut: sem App ID da Meta, Stories abre o compartilhamento do sistema (exportarCartao); trocar quando houver o App ID. */}
      {/* Sem compartilhar (PC), o "Baixar imagem" vira o principal e a grade fica com Copiar e Publicar: nenhuma célula vazia. */}
      {comCompartilhar ? (
        <Botao rotulo="Compartilhar nos Stories" Icone={CircleFadingPlus} cheio carregando={saindo === 'stories'} aoTocar={() => void sair('stories')} />
      ) : baixar(true)}
      <View style={estilos.grade}>
        {comCompartilhar ? (
          <View style={estilos.linhaDeDois}>
            {baixar(false)}
            {botaoCopiar}
          </View>
        ) : null}
        <View style={estilos.linhaDeDois}>
          {comCompartilhar ? null : botaoCopiar}
          {/* C11: abre a publicação RESULTADO com o texto pronto e editável e o cartão anexado (item 7); nada é publicado daqui. */}
          <Botao rotulo="Publicar na comunidade" tipo="secundario" Icone={Users} desabilitado={!aluno.online} carregando={saindo === 'publicar'}
            style={naGrade} aoTocar={() => void publicarNaComunidade()} />
          {comCompartilhar ? (
            <Botao rotulo="Mais opções" rotuloAcessivel="Mais opções de compartilhar" tipo="secundario" Icone={Share2}
              carregando={saindo === 'compartilhar'} style={naGrade} aoTocar={() => void sair('compartilhar')} />
          ) : null}
        </View>
        {/* O motivo fica fora da célula para as células manterem a mesma altura. */}
        {!aluno.online ? <Texto variante="pequeno">{SEM_CONEXAO}</Texto> : null}
      </View>
      <ListaComIcones itens={PRIVACIDADE} compacta />
      <FolhaAjustarFoto
        emAndamento={fotoNoCartao.emAjuste}
        rotulo="cartão do treino"
        ocupado={fotoNoCartao.ocupado === 'ajuste'}
        erro={fotoNoCartao.erro}
        quadroFixo={quadro}
        inicioDosTextos={inicioDosTextosNaFoto(dados, layout, proporcao)}
        aoUsar={(tamanho, enquadramento, cobertura) => {
          void fotoNoCartao.usar(tamanho, enquadramento, cobertura, quadro).then((mudou) => {
            if (mudou) setFundoEscolhido('foto');
          });
        }}
        aoTrocar={() => undefined}
        aoFechar={fotoNoCartao.fecharAjuste}
      />
    </Cartao>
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
            </View>
            <View style={estilos.colunaDoCartao}>{compartilhar}</View>
          </>
        ) : (
          <>
            {comemoracao}
            {conquistas}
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
  grade: { gap: VAO_DA_GRADE },
  linhaDeDois: { flexDirection: 'row', gap: VAO_DA_GRADE },
  // Colunas iguais: a base 0 divide a linha ao meio, qualquer que seja o rótulo; o `stretch` dá a mesma altura na linha.
  celula: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, alignSelf: 'stretch' },
  pilha: { gap: espaco(3) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaPrincipal: { flex: 1, minWidth: 0, gap: espaco(3) },
  colunaDoCartao: { width: 520, flexShrink: 0 },
});

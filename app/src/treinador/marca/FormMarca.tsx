import * as ImagePicker from 'expo-image-picker';
import { Check, ImagePlus, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { consultoria as buscarConsultoria, enviarLogo, removerLogo } from '../../api/rotas';
import type { ConsultoriaResponse, Fonte, Marca, Tema } from '../../api/tipos';
import { avaliarMarca, avisoDeMarcaPertoDeStatus, paletaDaCor, PALETAS } from '../../dominio/paletas';
import { remetenteDosEmails } from '../../dominio/previaDaMarca';
import { erroForaDoTeste, MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { mostrarViaOvertraining } from '../../dominio/viaOvertraining';
import { useSessao } from '../../sessao/SessaoProvider';
import { useFamiliaCarregada } from '../../tema/fontesDaMarca';
import { useTema } from '../../tema/TemaProvider';
import { CODIGOS_PALETAS_VISIVEIS, espaco, fontes, PALETAS as PALETAS_DO_TEMA, RAIO, RAIO_CONTROLE, textoSobre, type Cores } from '../../tema/tokens';
import { AreaDeEnvio, ErrosDoEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { AvisoForaDoTeste } from '../../ui/AvisoForaDoTeste';
import { Botao } from '../../ui/Botao';
import { BotaoCorPersonalizada } from '../../ui/BotaoCorPersonalizada';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GradeDeOpcoes } from '../../ui/GradeDeOpcoes';
import { LinkTexto } from '../../ui/LinkTexto';
import { FAMILIAS } from '../../ui/MarcaTitulo';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { anexarLogo, type LogoEscolhida } from './anexarLogo';
import { LogoNosFundos } from './LogoNosFundos';
import { colunasDaMarca } from '../../dominio/arranjoDaMarca';
import type { CartaoDoFormulario } from './CartoesDoFormulario';
import { ComPrevia } from './ComPrevia';
import { GradeDeAmostras, OpcaoDeAmostra } from './GradeDeAmostras';
import { PreviaDaMarca } from './PreviaDaMarca';
import { RodapeDeSalvar } from './RodapeDeSalvar';
import { useSalvarConsultoria } from './useSalvarConsultoria';

const LOGO_MAXIMO = 512 * 1024;
const HEX = /^#[0-9A-Fa-f]{6}$/;
/** Bolinha da cor e miniatura do tema. */
const BOLINHA = 40;
const MINIATURA = { largura: 52, altura: 36 };

/**
 * As fontes do nome (09/12: doze; 10/12: dezesseis, a grade 4x4), com o rótulo curto do estilo embaixo do nome escrito nela. A ordem vai da mais sóbria à
 * mais marcada; os códigos das quatro primeiras são os de antes (quem já escolheu não muda).
 */
const FONTES: { valor: Fonte; descricao: string }[] = [
  { valor: 'PADRAO', descricao: 'Padrão' },
  { valor: 'CONDENSADA', descricao: 'Condensada' },
  { valor: 'ESPORTIVA', descricao: 'Alta' },
  { valor: 'BLOCO', descricao: 'Bloco' },
  { valor: 'IMPACTO', descricao: 'Impacto' },
  { valor: 'VELOCIDADE', descricao: 'Velocidade' },
  { valor: 'TECNICA', descricao: 'Técnica' },
  { valor: 'UNIVERSITARIA', descricao: 'Universitária' },
  { valor: 'ELEGANTE', descricao: 'Elegante' },
  { valor: 'ARREDONDADA', descricao: 'Arredondada' },
  { valor: 'FUTURISTA', descricao: 'Futurista' },
  { valor: 'QUADRINHOS', descricao: 'Quadrinhos' },
  { valor: 'MILITAR', descricao: 'Militar' },
  { valor: 'METAL', descricao: 'Metal' },
  { valor: 'GOTICA', descricao: 'Gótica' },
  { valor: 'PINCEL', descricao: 'Pincel' },
];

interface Props {
  consultoria: ConsultoriaResponse;
  aoSalvar: (c: ConsultoriaResponse) => void;
  aoConflito: () => void;
}

/**
 * Marca da consultoria, só a identidade (27/11): Identidade (nome e logo), Cor da marca (grade de bolinhas), Fonte do nome e
 * Tema padrão e o "via Overtraining" do cartão de compartilhar (D8, 30/11), com a prévia ao vivo do app do aluno. Contato e acompanhamento moram nas telas deles e vão no mesmo PUT
 * com os valores gravados (`useSalvarConsultoria`).
 */
export function FormMarca({ consultoria, aoSalvar, aoConflito }: Props) {
  const { atualizarMarca, emTeste } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const inicial = consultoria.marca;
  const [nome, setNome] = useState(inicial.nome);
  const [cor, setCor] = useState(inicial.corPrimaria);
  // A cor em edição no seletor "Personalizada" aberto: a prévia muda junto, antes do "Usar esta cor".
  const [corEmPrevia, setCorEmPrevia] = useState<string | null>(null);
  const linhaDasCores = useRef<View>(null);
  const [fonte, setFonte] = useState<Fonte>(inicial.fonteTitulo);
  const [tema, setTema] = useState<Tema>(inicial.temaPadrao);
  const [logoUrl, setLogoUrl] = useState(inicial.logoUrl);
  // D8: ausente na resposta = ligado (o padrão da consultoria).
  const viaInicial = mostrarViaOvertraining(inicial);
  const [via, setVia] = useState(viaInicial);
  const [enviando, setEnviando] = useState(false);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  // Erro da logo fica no próprio campo (guia de 11/11, pág. 16): a prévia segue com a logo que valia.
  const [erroLogo, setErroLogo] = useState<{ nome?: string | null; motivo: string } | null>(null);
  // Teste grátis: enviar ou trocar a logo fica para depois da assinatura (o `/eu` avisa antes; o 403 da API também). Remover segue.
  const [recusadaNoTeste, setRecusadaNoTeste] = useState(false);
  const logoForaDoTeste = emTeste || recusadaNoTeste;
  const { salvar, salvando, erro, campos } = useSalvarConsultoria({
    consultoria, aoSalvar, aoConflito, sucesso: 'Marca salva. Os alunos veem a nova marca ao abrir o app.',
  });
  const corValida = HEX.test(cor);
  const avaliacao = avaliarMarca(cor, tema);
  const pertoDeStatus = avisoDeMarcaPertoDeStatus(cor);
  const alterado = nome.trim() !== inicial.nome || cor !== inicial.corPrimaria || fonte !== inicial.fonteTitulo || tema !== inicial.temaPadrao || via !== viaInicial;
  const motivo = !nome.trim() ? 'Informe o nome da consultoria.'
    : !corValida ? 'Use uma cor no formato #RRGGBB.'
      : avaliacao.bloqueia ? 'Escolha uma cor que segure texto branco.'
        : null;
  const corMostrada = corEmPrevia ?? (corValida ? cor : inicial.corPrimaria);
  const previa: Marca = { ...inicial, nome: nome.trim() || inicial.nome, corPrimaria: corMostrada, fonteTitulo: fonte, temaPadrao: tema, logoUrl, mostrarViaOvertraining: via };
  const marcaNaMiniatura = corMostrada;
  const paletaAtual = paletaDaCor(cor);
  const nomeNaFonte = nome.trim() || inicial.nome;

  // Galeria e arquivo solto sobre a prévia (web) passam pelas mesmas conferências antes de enviar.
  const enviarLogoEscolhida = async (logo: LogoEscolhida, tipo: string, tamanho: number | null | undefined) => {
    setErroLogo(null);
    if (tipo !== 'image/png' && tipo !== 'image/jpeg') {
      setErroLogo({ nome: logo.fileName, motivo: 'A logo precisa ser PNG ou JPEG.' });
      return;
    }
    if (tamanho && tamanho > LOGO_MAXIMO) {
      setErroLogo({ nome: logo.fileName, motivo: 'A logo pode ter no máximo 512 KB.' });
      return;
    }
    const dados = new FormData();
    setEnviando(true);
    try {
      await anexarLogo(dados, logo, tipo);
      const marca = await enviarLogo(dados);
      setLogoUrl(marca.logoUrl);
      atualizarMarca(marca);
      // A logo já está salva: o aviso vem antes de reler a consultoria, que pode falhar sem desfazer o envio.
      avisar('Logo enviada.', 'sucesso');
      buscarConsultoria().then(aoSalvar, () => undefined);
    } catch (e) {
      if (erroForaDoTeste(e)) setRecusadaNoTeste(true);
      else setErroLogo({ nome: logo.fileName, motivo: textoDoErro(e) });
    } finally {
      setEnviando(false);
    }
  };

  const escolherLogo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    await enviarLogoEscolhida(a, a.mimeType ?? (a.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'), a.fileSize);
  };

  const soltarLogo = (arquivo: File) => {
    if (enviando || logoForaDoTeste) return;
    void enviarLogoEscolhida({ uri: '', fileName: arquivo.name, file: arquivo }, arquivo.type, arquivo.size);
  };

  const tirarLogo = () => {
    setConfirmarRemocao(false);
    setErroLogo(null);
    removerLogo().then(
      (marca) => {
        setLogoUrl(null);
        atualizarMarca(marca);
        avisar('Logo removida. O nome da consultoria aparece no lugar.', 'sucesso');
      },
      (e: unknown) => setErroLogo({ motivo: textoDoErro(e) }),
    );
  };

  const errosDaLogo = erroLogo ? [erroLogo] : [];
  // `peso`: a altura aproximada de cada cartão (em dezenas de px), que decide a coluna dele nas duas colunas da tela larga.
  const cartoes: CartaoDoFormulario[] = [
    { chave: 'identidade', peso: logoUrl ? 29 : 42, conteudo: (
      <Cartao style={estilos.estica} titulo="Identidade" descricao="Nome e logo que os alunos veem no topo do app.">
        <Campo rotulo="Nome da consultoria" valor={nome} aoMudar={setNome} erro={campos.nome} maxLength={120} />
        {/* 15/12: a prévia da logo nos dois fundos (sem logo, o nome na fonte escolhida), os botões e a dica embaixo deles. */}
        <View role="group" aria-label="Logo" style={estilos.logo}>
          <Texto variante="rotulo" cor={cores.texto}>Logo</Texto>
          <View style={estilos.corpoDaLogo}>
          <LogoNosFundos marca={previa} aoSoltarArquivo={logoForaDoTeste ? undefined : soltarLogo} />
          {logoForaDoTeste ? <AvisoForaDoTeste /> : null}
          {logoUrl ? <>
            <View style={estilos.botoes}>
              <Botao rotulo="Trocar logo" tipo="secundario" Icone={ImagePlus} carregando={enviando} desabilitado={logoForaDoTeste} motivo={logoForaDoTeste ? MENSAGEM_FORA_DO_TESTE : undefined} aoTocar={() => void escolherLogo()} />
              <Botao rotulo="Remover logo" tipo="perigo" Icone={Trash2} aoTocar={() => setConfirmarRemocao(true)} />
            </View>
            <Texto variante="suave">PNG ou JPEG de até 512 KB{Platform.OS === 'web' ? '; dá para soltar o arquivo na prévia' : ''}. Com logo, ela aparece no lugar do nome.</Texto>
            <ErrosDoEnvio erros={errosDaLogo} />
          </> : (
            <AreaDeEnvio testID="area-da-logo" Icone={ImagePlus} oQue="a logo" botao="Enviar logo" formatos="PNG ou JPEG" limite={`até ${LOGO_MAXIMO / 1024} KB`}
              aoEscolher={() => void escolherLogo()} aoSoltar={([solto]) => soltarLogo(solto)} carregando={enviando} desabilitada={logoForaDoTeste} motivo={MENSAGEM_FORA_DO_TESTE} erros={errosDaLogo}>
              <Texto variante="pequeno">Com logo, ela aparece no lugar do nome.</Texto>
            </AreaDeEnvio>
          )}
          </View>
        </View>
      </Cartao>
    ) },
    { chave: 'cor', peso: 30, conteudo: (
      <Cartao style={estilos.estica} titulo="Cor da marca" descricao="Botões principais, menu e aba ativos e o nome da consultoria.">
        {/*
          A grade inteira é a área que o seletor "Personalizada" não cobre ao abrir. As doze prontas numa grade sem buraco (12, 6, 4
          ou 3 por linha, 11/12) e a "Personalizada" embaixo, opção do mesmo grupo na largura toda (com ela entre as bolinhas seriam
          13, que só cabem numa linha ou uma por linha).
        */}
        <View ref={linhaDasCores}>
          <GradeDeAmostras rotulo="Cor da marca" minimo={56} maximo={PALETAS.length}
            depois={<BotaoCorPersonalizada forma="cartao" cor={cor} escolhida={!paletaAtual} area={linhaDasCores}
              amostraDaCor={<View aria-hidden style={[estilos.bolinhaDaPersonalizada, { backgroundColor: cor }]} />}
              aoPrever={setCorEmPrevia} aoEscolher={setCor} previa={(hex) => <PreviaDaCor cor={hex} tema={tema} />} />}>
            {PALETAS.map((p) => (
              <OpcaoDeAmostra key={p.id} nome={p.nome} selecionada={paletaAtual?.id === p.id} largura={BOLINHA} altura={BOLINHA} raio={BOLINHA / 2}
                corDoVisto={textoSobre(p.cor)} aoEscolher={() => setCor(p.cor)}>
                <View style={[estilos.cheia, { backgroundColor: p.cor }]} />
              </OpcaoDeAmostra>
            ))}
          </GradeDeAmostras>
        </View>
        {campos.corPrimaria ? <MensagemDeErro erro={campos.corPrimaria} /> : null}
        {avaliacao.bloqueia ? <MensagemErro texto={avaliacao.bloqueia} /> : null}
        {!avaliacao.bloqueia && avaliacao.aviso ? <View aria-hidden><Texto variante="suave" testID="aviso-marca-apagada">{avaliacao.aviso}</Texto></View> : null}
        {pertoDeStatus ? <Texto variante="suave" testID="aviso-marca-perto-de-status">{pertoDeStatus}</Texto> : null}
      </Cartao>
    ) },
    { chave: 'fonte', peso: 53, conteudo: (
      <Cartao style={estilos.estica} titulo="Fonte do nome" descricao="Vale para quem não usa logo. O nome aparece escrito em cada fonte.">
        {/* 16 em 4 por linha (a partir de 4 × 134 + 3 × 8) ou em 2, todas da mesma altura (`GradeDeOpcoes`, 11/12). */}
        <GradeDeOpcoes rotulo="Fonte do nome" rotuloVisivel={false} minimo={134} maximo={4}>
          {FONTES.map((f) => (
            <OpcaoDeFonte key={f.valor} nome={nomeNaFonte} familia={FAMILIAS[f.valor]} descricao={f.descricao}
              selecionada={fonte === f.valor} aoEscolher={() => setFonte(f.valor)} />
          ))}
        </GradeDeOpcoes>
      </Cartao>
    ) },
    { chave: 'tema', peso: 33, conteudo: (
      <Cartao style={estilos.estica} titulo="Tema padrão" descricao="Fundo e cartões do app dos alunos e da equipe, até a pessoa escolher outro em Aparência e preferências.">
        {/* Uma escolha só: um radiogroup com dois subgrupos rotulados (leitor de tela: "Escuras, grupo", "Oceano, selecionado"). */}
        <View role="radiogroup" aria-label="Tema padrão da consultoria" style={estilos.temas}>
          {(['ESCURO', 'CLARO'] as const).map((modo) => {
            const codigos = CODIGOS_PALETAS_VISIVEIS.filter((c) => PALETAS_DO_TEMA[c].modo === modo);
            return (
              // Cada grupo parte da largura natural das miniaturas (células de 64) e cresce na proporção delas (11/12): lado a lado, os
              // dois enchem a linha com todas as células da mesma largura; quebrando, cada um enche a sua.
              <View key={modo} style={{ flexBasis: codigos.length * 64 + (codigos.length - 1) * espaco(0.5), flexGrow: codigos.length, maxWidth: '100%' }}>
                <GradeDeAmostras rotulo={modo === 'ESCURO' ? 'Escuras' : 'Claras'} rotuloVisivel papel="group" minimo={60} maximo={codigos.length}>
                  {codigos.map((c) => (
                    <OpcaoDeAmostra key={c} nome={PALETAS_DO_TEMA[c].nome} selecionada={tema === c} aoEscolher={() => setTema(c)}
                      largura={MINIATURA.largura} altura={MINIATURA.altura} raio={8} corDoVisto={PALETAS_DO_TEMA[c].cores.texto}>
                      <MiniaturaDoTema cores={PALETAS_DO_TEMA[c].cores} marca={marcaNaMiniatura} />
                    </OpcaoDeAmostra>
                  ))}
                </GradeDeAmostras>
              </View>
            );
          })}
        </View>
        {/* A mesma checagem do cartão Cor, repetida aqui: em 390 px quem troca a paleta não vê o cartão de cima. Este é o texto
            lido (região viva, anuncia ao trocar de paleta); o do cartão Cor fica aria-hidden para não ser lido duas vezes. */}
        <View accessibilityLiveRegion="polite">
          {!avaliacao.bloqueia && avaliacao.aviso ? <Texto variante="suave" testID="aviso-marca-apagada-na-paleta">{avaliacao.aviso}</Texto> : null}
        </View>
        <LinkTexto texto="Escolher o tema do meu painel em Aparência e preferências" href="/treinador/ajustes" />
      </Cartao>
    ) },
    { chave: 'compartilhar', peso: 15, conteudo: (
      <Cartao style={estilos.estica} titulo="Cartão de compartilhar" descricao="O cartão que o aluno compartilha ao terminar um treino leva a sua logo.">
        <Interruptor rotulo="Mostrar “via Overtraining” no cartão de compartilhar" valor={via} aoMudar={setVia}
          ajuda="Uma linha pequena no pé do cartão, abaixo da sua marca. Desligado, o cartão leva só a sua marca." />
      </Cartao>
    ) },
  ];

  return (
    <>
      <ComPrevia
        esticar
        colunas={colunasDaMarca}
        cartoes={cartoes}
        previa={(arranjo, colunas) => (
          <PreviaDaMarca marca={previa} tema={tema} arranjo={arranjo} colunas={colunas} remetente={remetenteDosEmails(consultoria.emailRemetenteNome, previa.nome)} />
        )}
        fim={(
          <>
            {erro && Object.keys(campos).length === 0 ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
            <RodapeDeSalvar alterado={alterado} rotulo="Salvar marca" salvando={salvando} motivo={motivo}
              aoSalvar={() => salvar({ nome: nome.trim(), corPrimaria: cor, fonteTitulo: fonte, temaPadrao: tema, mostrarViaOvertraining: via })} />
          </>
        )}
      />
      <PainelConfirmacao
        visivel={confirmarRemocao}
        titulo="Remover a logo?"
        mensagem="O nome da consultoria volta a aparecer no lugar da logo."
        rotuloConfirmar="Remover logo"
        perigo
        aoConfirmar={tirarLogo}
        aoCancelar={() => setConfirmarRemocao(false)}
      />
    </>
  );
}

/**
 * Opção da fonte (27/11): o nome escrito na fonte em cima, a descrição e o ✓ embaixo. Peça local, não o `OpcaoCartao`: com
 * quatro numa linha o ✓ ao lado do título partia o nome no meio da palavra, e o cartão precisa encher a altura da célula
 * (`flexGrow`) para os quatro ficarem iguais. Seleção neutra, como o `OpcaoCartao` (`sobre` + `bordaCampo` de 2 px + ✓).
 */
function OpcaoDeFonte({ nome, familia, descricao, selecionada, aoEscolher }: { nome: string; familia?: string; descricao: string; selecionada: boolean; aoEscolher: () => void }) {
  const { cores } = useTema();
  // As 15 fontes de estilo só carregam aqui, ao abrir a Marca (o boot leva só a Geist); até chegar, cada cartão mostra a Geist.
  const carregada = useFamiliaCarregada(familia);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selecionada }}
      aria-checked={selecionada}
      accessibilityLabel={`${nome}, fonte ${descricao}`}
      onPress={aoEscolher}
      style={(estado) => [
        estilos.fonte,
        {
          backgroundColor: selecionada ? cores.sobre : sobre(estado) ? cores.superficie2 : cores.superficie,
          borderColor: selecionada ? cores.bordaCampo : cores.divisor,
          borderWidth: selecionada ? 2 : 1,
          padding: espaco(1.5) - (selecionada ? 1 : 0),
        },
      ]}>
      {/* Sempre a altura de duas linhas (reticências depois): os dezesseis cartões ficam do mesmo tamanho em toda linha da grade. */}
      <Texto numberOfLines={2} style={[estilos.nomeNaFonte, { fontFamily: carregada }]}>{nome}</Texto>
      <View style={estilos.rodapeDaFonte}>
        <Texto variante="suave" style={estilos.descricaoDaFonte}>{descricao}</Texto>
        {selecionada ? <Check size={18} color={cores.texto} strokeWidth={3} /> : null}
      </View>
    </Pressable>
  );
}

/**
 * O bloco "Prévia" do seletor "Personalizada" da Marca: o botão "Começar" na cor em edição (o texto que ele leva por cima) e as
 * mesmas checagens do cartão (texto dos botões ilegível, cor apagada na paleta, lembra o vermelho de erro), na hora, antes do
 * "Usar esta cor". A cor que bloqueia pode ser usada aqui; quem não deixa salvar é o "Salvar marca", como antes.
 */
function PreviaDaCor({ cor, tema }: { cor: string; tema: Tema }) {
  const { bloqueia, aviso } = avaliarMarca(cor, tema);
  const perto = avisoDeMarcaPertoDeStatus(cor);
  return (
    <View style={estilos.previaDaCor}>
      <View style={estilos.linhaDaPrevia}>
        <Texto variante="pequeno">Prévia</Texto>
        <View aria-hidden style={[estilos.botaoNaCor, { backgroundColor: cor }]}>
          <Texto style={[estilos.textoNaCor, { color: textoSobre(cor) }]}>Começar</Texto>
        </View>
      </View>
      {bloqueia ? <MensagemDeErro erro={bloqueia} /> : null}
      {!bloqueia && aviso ? <Texto variante="pequeno">{aviso}</Texto> : null}
      {perto ? <Texto variante="pequeno">{perto}</Texto> : null}
    </View>
  );
}

/** Miniatura do app numa paleta: fundo, faixa do título, um cartão com uma linha de texto e o botão na cor da marca. */
function MiniaturaDoTema({ cores, marca }: { cores: Cores; marca: string }) {
  return (
    <View style={[estilos.miniatura, { backgroundColor: cores.fundo, borderColor: cores.borda }]}>
      <View style={[estilos.miniaturaFaixa, { backgroundColor: cores.superficie3 }]} />
      <View style={[estilos.miniaturaCartao, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
        <View style={[estilos.miniaturaLinha, { backgroundColor: cores.textoSuave }]} />
        <View style={[estilos.miniaturaBotao, { backgroundColor: marca }]} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // O cartão que fica por último numa coluna cresce até a base da linha (`CartoesDoFormulario`); nos outros, não muda nada.
  estica: { flexGrow: 1 },
  // O rótulo a 4 px do que vem embaixo, como o de "Nome da consultoria" (`ui/Campo`).
  logo: { gap: espaco(0.5) },
  corpoDaLogo: { gap: espaco(1) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  // A cor escolhida no lugar do conta-gotas, do tamanho da bolinha da cor de ação em Aparência.
  bolinhaDaPersonalizada: { width: 26, height: 26, borderRadius: 13 },
  cheia: { width: '100%', height: '100%' },
  previaDaCor: { gap: espaco(1) },
  linhaDaPrevia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  botaoNaCor: { minHeight: 36, paddingHorizontal: espaco(2), borderRadius: RAIO_CONTROLE, justifyContent: 'center' },
  textoNaCor: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(2) },
  fonte: { flexGrow: 1, minHeight: 44, borderRadius: RAIO, gap: espaco(1), justifyContent: 'space-between' },
  nomeNaFonte: { fontSize: 18, lineHeight: 24, height: 2 * 24 },
  rodapeDaFonte: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  descricaoDaFonte: { flex: 1 },
  miniatura: { width: '100%', height: '100%', borderWidth: 1, borderRadius: 8, padding: 4, gap: 3 },
  miniaturaFaixa: { height: 6, borderRadius: 2 },
  miniaturaCartao: { flex: 1, borderWidth: 1, borderRadius: 3, padding: 3, justifyContent: 'space-between' },
  miniaturaLinha: { height: 2, width: '70%', borderRadius: 1 },
  miniaturaBotao: { height: 4, width: '50%', borderRadius: 2 },
});

import { Image } from 'expo-image';
import { Camera, ImagePlus, Plus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { publicarNoMuralDaEquipe, publicarNoMuralDoAluno } from '../api/comunidade';
import type { PodResumo } from '../api/comunidadeTipos';
import { FotoRecusada } from '../aluno/atualizacao/fotos/prepararFoto';
import {
  AVISO_AO_CRIAR_ENQUETE, avisoDoPod, type CampoDoPost, ENQUETE_OPCAO_MAXIMA, ENQUETE_OPCOES_MAXIMO, ENQUETE_OPCOES_MINIMO, errosDoPost,
  OPCOES_INICIAIS_DA_ENQUETE, type PapelNoMural, postParaEnviar, type RascunhoDoPost, tiposParaEscolher,
} from '../dominio/comunidade';
import { estadoDasFotos, podeAlternar, publicacaoDoTreinoAlterada } from '../dominio/fotosDaPublicacao';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { CampoData, Interruptor } from '../ui/Campos';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { Escolha } from '../ui/Escolha';
import { Alerta } from '../ui/Estados';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { separarErros, textoDoErro } from '../ui/erros';
import { CampoDaCapa } from './CampoDaCapa';
import { EscolhaDoGrupo } from './EscolhaDoGrupo';
import type { AnexosDoTreino, FotoDoTreino } from './anexosDoTreino';
import { enviarImagemAoMural, escolherEEnviarFotoDoMural, rotasDaFotoDoMural } from './fotosDoMural';
import { FotosDoTreino } from './FotosDoTreino';
import { useFecharComAviso } from './useFecharComAviso';

const CAMPOS: CampoDoPost[] = ['tipo', 'texto', 'videoUrl', 'fotoIds', 'capaId', 'opcoes', 'encerraEm'];
const SEM_INTERNET = 'Sem conexão: publicar precisa de internet.';

/**
 * "Nova publicação" do mural numa `Folha` (aluno e equipe). O rascunho mora na tela, que só monta a folha aberta e o apaga
 * ao fechar e ao publicar: fechar com alteração pergunta "Sair sem salvar?" antes (equipe e, desde 19/11, aluno); os erros
 * aparecem no envio, cada um no seu campo, com as regras de `dominio/comunidade` e o 422 da API no mesmo lugar. A equipe
 * escolhe também Aviso (nasce fixado), Vídeo (link https e capa opcional) e Enquete (a pergunta é o texto; 2 a 6 opções,
 * várias respostas e prazo opcionais, com o aviso de que o voto é identificado); fotos (0 a 4, aluno e equipe) só com
 * `comFotos`, uma por vez, pendentes até publicar, pela rota do papel (`rotasDaFotoDoMural`).
 *
 * Grupos (pods): o aluno com pod publica no mural que está vendo (`destino`, só leitura; o servidor confere que o pod é o
 * dele); a equipe com `grupos` escolhe Geral (padrão) ou um grupo, com o aviso de menor do grupo escolhido.
 *
 * Do treino concluído (`doTreino`, rodada 2 do APK, item 7): o cartão já vem como a 1ª foto pendente (o "×" é "Tirar o
 * cartão"; tirado, "Anexar o cartão" o envia de novo) e as fotos do treino aparecem DESMARCADAS, com o aviso "Todos da
 * comunidade vão ver"; marcar envia uma cópia pelo mesmo envio da foto do mural. Tudo conta no limite de 4.
 */
export function FolhaNovaPublicacao({ visivel, papel, rascunho, aoMudar, inicial, comFotos, online = true, destino, grupos, doTreino, aoFechar, aoPublicar }: {
  visivel: boolean;
  papel: PapelNoMural;
  rascunho: RascunhoDoPost;
  aoMudar: (r: RascunhoDoPost) => void;
  /** O rascunho com que a folha abriu: o que difere dele (`postAlterado`) faz o fechar perguntar "Sair sem salvar?". */
  inicial: RascunhoDoPost;
  comFotos: boolean;
  online?: boolean;
  /** Aluno com pod: o mural onde o post vai (`podId` nulo = Geral) e o nome mostrado. */
  destino?: { podId: string | null; rotulo: string };
  /** Equipe com `COMUNIDADE_MODERAR`: os grupos para escolher onde publicar. */
  grupos?: readonly PodResumo[];
  /** Aberta pelo "Publicar na comunidade" do treino concluído: o cartão e as fotos do treino. */
  doTreino?: AnexosDoTreino;
  aoFechar: () => void;
  /** Publicado (`podId` nulo = Geral): a tela limpa o rascunho, fecha, avisa e recarrega o mural. */
  aoPublicar: (podId: string | null) => void;
}) {
  const [tentou, setTentou] = useState(false);
  const [errosApi, setErrosApi] = useState<Partial<Record<CampoDoPost, string>>>({});
  const [alerta, setAlerta] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [subindoFoto, setSubindoFoto] = useState(false);
  const [erroDaFoto, setErroDaFoto] = useState<string | null>(null);
  const [grupoEscolhido, setGrupoEscolhido] = useState<string | null>(null);
  const { cores } = useTema();
  // O cartão anexado agora (o que veio da tela do treino, ou o enviado de novo pelo "Anexar o cartão").
  const [cartaoId, setCartaoId] = useState<string | null>(doTreino?.cartaoId ?? null);
  // Foto do treino -> cópia pendente no mural; e qual cópia está subindo (uma por vez).
  const [copias, setCopias] = useState<Record<string, string>>({});
  const [enviandoDoTreino, setEnviandoDoTreino] = useState<string | null>(null);
  const [anexandoCartao, setAnexandoCartao] = useState(false);
  // O rascunho mais novo: o envio que termina depois de a pessoa digitar não devolve o texto antigo.
  const atual = useRef(rascunho);
  useEffect(() => { atual.current = rascunho; });
  const juntarFoto = (id: string) => aoMudar({ ...atual.current, fotoIds: [...(atual.current.fotoIds ?? []), id] });
  const grupo = grupos?.find((p) => p.id === grupoEscolhido) ?? null;
  const podId = destino ? destino.podId : grupo?.id ?? null;
  const avisoDoGrupo = avisoDoPod(grupo);

  const fotos = rascunho.fotoIds ?? [];
  const erros = tentou ? errosDoPost(rascunho, papel) : {};
  const erro = (c: CampoDoPost) => erros[c] ?? errosApi[c] ?? null;
  const mudar = (parte: Partial<RascunhoDoPost>, campo: CampoDoPost) => {
    aoMudar({ ...rascunho, ...parte });
    if (errosApi[campo]) setErrosApi({ ...errosApi, [campo]: undefined });
  };
  // A capa só vale no vídeo: trocar de tipo a tira (a API recusaria) e a enquete começa com duas opções vazias.
  const mudarTipo = (tipo: RascunhoDoPost['tipo']) => mudar({
    tipo,
    ...(tipo !== 'VIDEO' && rascunho.capaId ? { capaId: null } : {}),
    ...(tipo === 'ENQUETE' && !rascunho.opcoes ? { opcoes: [...OPCOES_INICIAIS_DA_ENQUETE] } : {}),
  }, 'tipo');
  const opcoesDaEnquete = rascunho.opcoes ?? OPCOES_INICIAIS_DA_ENQUETE;
  const mudarOpcao = (i: number, texto: string) => mudar({ opcoes: opcoesDaEnquete.map((o, j) => (j === i ? texto : o)) }, 'opcoes');

  const descartar = () => { setTentou(false); setErrosApi({}); setAlerta(null); setErroDaFoto(null); setGrupoEscolhido(null); aoFechar(); };
  const alterado = publicacaoDoTreinoAlterada(rascunho, inicial, doTreino?.cartaoId ?? null) || grupoEscolhido !== null;
  const { fechar, aviso } = useFecharComAviso(visivel, alterado, descartar);

  const publicar = async () => {
    setTentou(true);
    setAlerta(null);
    if (Object.keys(errosDoPost(rascunho, papel)).length) return;
    setEnviando(true);
    try {
      await (papel === 'equipe' ? publicarNoMuralDaEquipe : publicarNoMuralDoAluno)({ ...postParaEnviar(rascunho), ...(podId ? { podId } : {}) });
      setTentou(false);
      setErrosApi({});
      setGrupoEscolhido(null);
      aoPublicar(podId);
    } catch (e) {
      const { campos, geral } = separarErros(e, CAMPOS);
      setErrosApi(campos);
      setAlerta(geral ?? null);
    } finally {
      setEnviando(false);
    }
  };

  const adicionarFoto = async (origem: 'galeria' | 'camera') => {
    setErroDaFoto(null);
    setSubindoFoto(true);
    try {
      const id = await escolherEEnviarFotoDoMural(origem, papel);
      if (id) juntarFoto(id);
    } catch (e) {
      setErroDaFoto(textoDoErroDaFoto(e));
    } finally {
      setSubindoFoto(false);
    }
  };

  /** Uma imagem que já está no app (o cartão, a cópia de uma foto do treino) entra como foto pendente, como a escolhida. */
  const enviarDoApp = async (uri: string, depois: (id: string) => void) => {
    setErroDaFoto(null);
    try {
      const id = await enviarImagemAoMural(uri, papel);
      depois(id);
      juntarFoto(id);
    } catch (e) {
      setErroDaFoto(textoDoErroDaFoto(e));
    }
  };

  const anexarCartao = async () => {
    if (!doTreino?.cartao) return;
    setAnexandoCartao(true);
    await enviarDoApp(doTreino.cartao, setCartaoId);
    setAnexandoCartao(false);
  };

  const alternarFotoDoTreino = async (foto: FotoDoTreino) => {
    const copia = copias[foto.id];
    if (copia && fotos.includes(copia)) { await tirarFoto(copia); return; }
    setEnviandoDoTreino(foto.id);
    await enviarDoApp(foto.uri, (id) => setCopias((c) => ({ ...c, [foto.id]: id })));
    setEnviandoDoTreino(null);
  };

  const tirarFoto = async (id: string) => {
    setErroDaFoto(null);
    try {
      await rotasDaFotoDoMural[papel].apagar(id);
    } catch (e) {
      // 404: a pendente já saiu (passou do prazo ou foi publicada); some da lista do mesmo jeito.
      if (!(e instanceof ErroApi && e.status === 404)) { setErroDaFoto(textoDoErro(e)); return; }
    }
    aoMudar({ ...atual.current, fotoIds: (atual.current.fotoIds ?? []).filter((f) => f !== id) });
    if (errosApi.fotoIds) setErrosApi({ ...errosApi, fotoIds: undefined });
  };

  const estado = estadoDasFotos({ fotoIds: fotos, cartaoId, copias });
  const motivoDaFoto = !online ? SEM_INTERNET : estado.motivo ?? undefined;
  // Qualquer foto subindo (a escolhida, o cartão ou a cópia de uma do treino) segura o Publicar e as outras subidas.
  const ocupado = subindoFoto || anexandoCartao || enviandoDoTreino !== null;
  const opcoes = tiposParaEscolher(papel).map((t) => ({ valor: t.tipo, rotulo: t.rotulo }));

  return (
    <Folha
      visivel={visivel}
      titulo="Nova publicação"
      aoFechar={fechar}
      rodape={
        <LinhaDeAcoes>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <Botao rotulo="Publicar" tipo="primario" carregando={enviando} desabilitado={!online || ocupado}
            motivo={!online ? SEM_INTERNET : 'Espere a foto terminar de enviar.'} aoTocar={() => void publicar()} />
        </LinhaDeAcoes>
      }>
      {grupos?.length ? (
        <>
          <EscolhaDoGrupo rotulo="Publicar em" rotuloDoNulo="Geral" grupos={grupos} valor={grupo?.id ?? null} aoMudar={setGrupoEscolhido} />
          {grupo ? <Texto variante="suave">Só os alunos deste grupo veem a publicação.</Texto> : null}
          {avisoDoGrupo ? <Alerta tom="atencao" texto={avisoDoGrupo} /> : null}
        </>
      ) : null}
      {destino ? (
        <Texto variante="suave">
          {destino.podId ? `Vai para o grupo ${destino.rotulo}: só quem está nele vê.` : 'Vai para o mural Geral, que todo o time vê.'}
        </Texto>
      ) : null}
      {/* A equipe tem seis tipos: em chips, que quebram a linha no celular em vez de espremer o segmento. */}
      <Escolha rotulo="Tipo" opcoes={opcoes} valor={rascunho.tipo} chips={opcoes.length > 3}
        aoMudar={mudarTipo} erro={erro('tipo')} />
      {rascunho.tipo === 'AVISO' ? <Texto variante="suave">O aviso nasce fixado no topo do mural. Dá para desafixar depois, no ⋯ da publicação.</Texto> : null}
      {/* O vídeo do mural é um post (abre fora do app); o vídeo da aba Vídeos é outra coisa, com coleção e ordem. */}
      {rascunho.tipo === 'VIDEO' ? <Texto variante="suave">Para organizar em coleção, publique na aba Vídeos.</Texto> : null}
      {rascunho.tipo === 'VIDEO' ? (
        <Campo rotulo="Link do vídeo" placeholder="https://" valor={rascunho.videoUrl ?? ''} autoCapitalize="none" autoCorrect={false}
          inputMode="url" ajuda="Link do YouTube toca aqui mesmo; outro link abre fora do app." aoMudar={(videoUrl) => mudar({ videoUrl }, 'videoUrl')} erro={erro('videoUrl')} />
      ) : null}
      {rascunho.tipo === 'ENQUETE' ? <Alerta tom="atencao" texto={AVISO_AO_CRIAR_ENQUETE} /> : null}
      <Campo
        rotulo={rascunho.tipo === 'VIDEO' ? 'Título do vídeo' : rascunho.tipo === 'ENQUETE' ? 'Pergunta' : 'Texto'}
        placeholder={rascunho.tipo === 'DUVIDA' ? 'Qual é a sua dúvida?' : rascunho.tipo === 'ENQUETE' ? 'O que você quer perguntar ao time?' : rascunho.tipo === 'VIDEO' ? 'Do que trata o vídeo?' : 'Escreva para a comunidade'}
        valor={rascunho.texto}
        aoMudar={(texto) => mudar({ texto }, 'texto')}
        linhas={rascunho.tipo === 'VIDEO' || rascunho.tipo === 'ENQUETE' ? 2 : 4}
        erro={erro('texto')}
      />
      {rascunho.tipo === 'VIDEO' ? (
        <CampoDaCapa capaId={rascunho.capaId ?? null} videoUrl={rascunho.videoUrl} online={online} aoMudar={(capaId) => mudar({ capaId }, 'capaId')} erro={erro('capaId')} />
      ) : null}

      {rascunho.tipo === 'ENQUETE' ? (
        <View style={estilos.fotos}>
          <Texto variante="rotulo">{`Opções (de ${ENQUETE_OPCOES_MINIMO} a ${ENQUETE_OPCOES_MAXIMO})`}</Texto>
          {opcoesDaEnquete.map((o, i) => (
            <View key={i} style={estilos.opcao}>
              <View style={estilos.campoDaOpcao}>
                <Campo rotulo={`Opção ${i + 1}`} valor={o} maxLength={ENQUETE_OPCAO_MAXIMA} aoMudar={(t) => mudarOpcao(i, t)} />
              </View>
              {opcoesDaEnquete.length > ENQUETE_OPCOES_MINIMO ? (
                <IconeBotao Icone={X} rotulo={`Remover a opção ${i + 1}`} moldura
                  aoTocar={() => mudar({ opcoes: opcoesDaEnquete.filter((_, j) => j !== i) }, 'opcoes')} />
              ) : null}
            </View>
          ))}
          {erro('opcoes') ? <MensagemDeErro erro={erro('opcoes') as string} /> : null}
          <LinhaDeAcoes>
            <Botao rotulo="Adicionar opção" tipo="acao" Icone={Plus}
              desabilitado={opcoesDaEnquete.length >= ENQUETE_OPCOES_MAXIMO} motivo={`Até ${ENQUETE_OPCOES_MAXIMO} opções.`}
              aoTocar={() => mudar({ opcoes: [...opcoesDaEnquete, ''] }, 'opcoes')} />
          </LinhaDeAcoes>
          <Interruptor rotulo="Permitir várias respostas" ajuda="Cada pessoa marca quantas opções quiser."
            valor={rascunho.variasRespostas === true} aoMudar={(variasRespostas) => mudar({ variasRespostas }, 'opcoes')} />
          <CampoData rotulo="Encerra em (opcional)" valor={rascunho.encerraEm ?? ''} erro={erro('encerraEm')}
            aoMudar={(encerraEm) => mudar({ encerraEm }, 'encerraEm')} />
          <Texto variante="pequeno">Sem data, a enquete fica aberta. Com data, encerra às 23:59 do dia (horário de Brasília).</Texto>
        </View>
      ) : null}

      {comFotos ? (
        <View style={estilos.fotos}>
          <View style={estilos.topoDasFotos}>
            <Texto variante="rotulo">Fotos (opcional)</Texto>
            <Texto variante="suave" numerico accessibilityLiveRegion="polite">{estado.contador}</Texto>
          </View>
          {fotos.length ? (
            <View style={estilos.miniaturas}>
              {fotos.map((id, i) => {
                const ehCartao = id === cartaoId;
                return (
                  <View key={id} style={estilos.miniatura}>
                    <ImagemProtegida chave={`mural-foto:${id}`} carregar={() => rotasDaFotoDoMural[papel].baixar(id)} tamanho={88}
                      descricao={ehCartao ? 'Cartão do treino' : `Foto ${i + 1} da publicação`} ajuste={ehCartao ? 'contain' : 'cover'} />
                    <IconeBotao Icone={X} rotulo={ehCartao ? 'Tirar o cartão' : `Remover a foto ${i + 1}`} moldura
                      desabilitado={ocupado} aoTocar={() => void tirarFoto(id)} />
                  </View>
                );
              })}
            </View>
          ) : null}
          {doTreino?.cartao && !estado.cartaoAnexado ? (
            <View style={estilos.cartaoFora}>
              <Image source={{ uri: doTreino.cartao }} contentFit="contain" accessibilityLabel="Cartão do treino, fora da publicação"
                style={[estilos.previaDoCartao, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]} />
              <View style={estilos.textoDoCartao}>
                {doTreino.cartaoComFoto ? <Texto variante="pequeno">O cartão mostra a foto do treino. Todos da comunidade vão ver.</Texto> : null}
                <LinhaDeAcoes>
                  <Botao rotulo="Anexar o cartão" tipo="acao" carregando={anexandoCartao}
                    desabilitado={!!motivoDaFoto || ocupado} motivo={motivoDaFoto ?? 'Espere a foto terminar de enviar.'} aoTocar={() => void anexarCartao()} />
                </LinhaDeAcoes>
              </View>
            </View>
          ) : null}
          <LinhaDeAcoes>
            <Botao rotulo="Adicionar foto" tipo="acao" Icone={ImagePlus} carregando={subindoFoto}
              desabilitado={!!motivoDaFoto || (ocupado && !subindoFoto)} motivo={motivoDaFoto ?? 'Espere a foto terminar de enviar.'} aoTocar={() => void adicionarFoto('galeria')} />
            {Platform.OS !== 'web' ? (
              <Botao rotulo="Tirar foto" tipo="secundario" Icone={Camera} desabilitado={!!motivoDaFoto || ocupado}
                motivo={motivoDaFoto ?? 'Espere a foto terminar de enviar.'} aoTocar={() => void adicionarFoto('camera')} />
            ) : null}
          </LinhaDeAcoes>
          {doTreino ? (
            <FotosDoTreino anexos={doTreino} online={online} marcadas={estado.marcadas} enviando={enviandoDoTreino}
              podeMarcar={(id) => online && podeAlternar(estado, id)} motivo={motivoDaFoto ?? null} aoAlternar={(f) => void alternarFotoDoTreino(f)} />
          ) : null}
          {erroDaFoto ?? erro('fotoIds') ? <MensagemDeErro erro={(erroDaFoto ?? erro('fotoIds')) as string} /> : null}
        </View>
      ) : doTreino?.cartao ? (
        <Texto variante="suave">Fotos na comunidade não estão liberadas para você: a publicação vai só com o texto.</Texto>
      ) : null}

      {alerta ? <Alerta tom="perigo" texto={alerta} /> : null}
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  fotos: { gap: espaco(1) },
  miniaturas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  miniatura: { alignItems: 'center', gap: espaco(0.5) },
  topoDasFotos: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espaco(1) },
  cartaoFora: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  previaDoCartao: { width: 88, height: 88, borderWidth: 1, borderRadius: RAIO },
  textoDoCartao: { flex: 1, minWidth: 0, gap: espaco(1) },
  // O X fica alinhado à caixa do campo, não ao rótulo.
  opcao: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campoDaOpcao: { flex: 1, minWidth: 0 },
});

const textoDoErroDaFoto = (e: unknown) =>
  e instanceof FotoRecusada ? e.message : (separarErros(e, ['arquivo']).campos.arquivo ?? textoDoErro(e));

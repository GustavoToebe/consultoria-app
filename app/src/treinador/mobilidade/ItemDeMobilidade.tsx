import { Image } from 'expo-image';
import { ArrowLeftRight, CircleAlert, type LucideIcon, PlayCircle } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { idDoYoutube } from '../../dominio/comunidade';
import { itemAbertoEmGrade, VAO_DA_GRADE_DO_ITEM } from '../../dominio/colunasDaMobilidade';
import { escalar } from '../../dominio/preferencias';
import { inteiroComMilhar } from '../../dominio/formatos';
import {
  AVISO_DO_LINK_INVALIDO, estadoDoVideo, type ItemMobilidade, MOVIMENTOS_DA_BIBLIOTECA, OBSERVACAO_DO_ITEM_MAXIMO, observacaoDoItemValida,
  TEXTO_DO_VIDEO_ADICIONADO,
} from '../../dominio/mobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { AlertaDeMovimento } from '../../ui/AlertaDeCuidado';
import { useAviso } from '../../ui/Aviso';
import { Campo } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ContadorDeCaracteres } from '../../ui/ContadorDeCaracteres';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { miniaturaDoYoutube } from '../biblioteca/VideoDoExercicioEditor';
import { LARGURA_DO_NOME_DA_LINHA, LinhaDoFormulario } from '../treino/LinhaDoFormulario';

/** Recuo horizontal do corpo do item aberto. */
const RECUO_DO_CORPO = espaco(1.5);

/**
 * O corpo do item aberto (11/12) na largura toda do item, em grade: Nome | Prescrição; Vídeo | a miniatura (só com link
 * válido; sem ele, o campo na linha toda); a Observação na linha toda, com a contagem embaixo à direita. Cada metade tem o
 * rótulo à esquerda, na mesma coluna em todas as linhas (`LinhaDoFormulario lado`). Sem espaço para as duas metades
 * (`itemAbertoEmGrade`), um campo por linha, e a miniatura vai ao lado do campo ou embaixo dele. O rodapé tem a largura
 * toda, com "Excluir item" e "Fechar edição" encostados à direita.
 */
export function CamposDoItem({ item: it, numero: n, focar, larguraDaLista, aoMudar, leitura = false }: {
  item: ItemMobilidade; numero: number; focar: boolean; larguraDaLista: number | null;
  aoMudar: (parcial: Partial<ItemMobilidade>) => void;
  /** Visualização (o editor em leitura, 14/12): os valores no lugar dos campos, no mesmo arranjo. */
  leitura?: boolean;
}) {
  const { cores, fatorTexto } = useTema();
  const grade = itemAbertoEmGrade(larguraDaLista, escalar(LARGURA_DO_NOME_DA_LINHA, fatorTexto));
  const comMiniatura = estadoDoVideo(it.videoUrl) === 'valido';
  const divisoria = { borderBottomWidth: 1, borderBottomColor: cores.divisor };
  // Na grade a divisória é da linha inteira (as duas metades); um campo por linha, cada `LinhaDoFormulario` tem a sua.
  const nome = (
    <LinhaDoFormulario nome="Nome" lado={grade} ultima={grade}>
      <View style={estilos.campo}>
        {leitura ? <Valor texto={it.nome} vazio="Sem nome" /> : <Campo rotulo="Nome" rotuloOculto rotuloAcessivel={`Nome do item ${n}`} valor={it.nome} maxLength={120} placeholder="Ex.: Gato-vaca"
          autoFocus={focar} erro={it.nome.trim() ? null : 'Informe o nome.'} aoMudar={(v) => aoMudar({ nome: v })} />}
        {leitura ? null : (
          <EscolhaEmFolha<string | null> rotulo={`Movimento do item ${n}`} titulo="Movimentos da biblioteca" soTexto valor={null} rotuloDoValor="Escolher da biblioteca"
            opcoes={MOVIMENTOS_DA_BIBLIOTECA.map((m) => ({ valor: m, rotulo: m }))} aoMudar={(v) => { if (v) aoMudar({ nome: v }); }} />
        )}
        <AlertaDeMovimento nome={it.nome} />
      </View>
    </LinhaDoFormulario>
  );
  const prescricao = (
    <LinhaDoFormulario nome="Prescrição" lado={grade} ultima={grade} dica={it.prescricao.trim() || leitura ? undefined : 'Sem prescrição, o aluno vê “—”.'}>
      <View style={estilos.campo}>
        {leitura ? <Valor texto={it.prescricao} vazio="Sem prescrição" /> : <Campo rotulo="Prescrição" rotuloOculto rotuloAcessivel={`Prescrição do item ${n}`} valor={it.prescricao} maxLength={120}
          placeholder="Ex.: 2 x 20s cada lado" aoMudar={(v) => aoMudar({ prescricao: v })} />}
      </View>
    </LinhaDoFormulario>
  );
  const miniatura = comMiniatura ? <MiniaturaDoVideo numero={n} url={it.videoUrl} /> : null;
  const video = (
    <LinhaDoFormulario nome="Vídeo" lado={grade} ultima={grade}>
      <View style={estilos.campo}>
        {leitura ? <Valor texto={comMiniatura ? TEXTO_DO_VIDEO_ADICIONADO : it.videoUrl} vazio="Sem vídeo" /> : <VideoDoItem uid={it.uid} numero={n} url={it.videoUrl} aoMudar={(videoUrl) => aoMudar({ videoUrl })} />}
      </View>
      {grade ? null : miniatura}
    </LinhaDoFormulario>
  );
  return (
    <View style={estilos.corpo}>
      <View>
        {grade ? (
          <View style={[estilos.par, divisoria]} testID="linha-nome-e-prescricao">
            <View style={estilos.metade}>{nome}</View>
            <View style={estilos.metade}>{prescricao}</View>
          </View>
        ) : <>{nome}{prescricao}</>}
        {grade ? (
          // A mesma árvore com e sem miniatura: o campo não é remontado (nem perde o foco) quando o link vira válido.
          <View style={[estilos.par, divisoria]}>
            <View style={miniatura ? estilos.metade : estilos.linhaToda}>{video}</View>
            {miniatura ? <View style={[estilos.metade, estilos.ladoDaMiniatura]}>{miniatura}</View> : null}
          </View>
        ) : video}
        <LinhaDoFormulario nome="Observação" ultima>
          <View style={estilos.campo}>
            {leitura ? <Valor texto={it.observacao} vazio="Sem observação" /> : <ObservacaoDoItem uid={it.uid} numero={n} valor={it.observacao} aoMudar={(observacao) => aoMudar({ observacao })} />}
          </View>
        </LinhaDoFormulario>
      </View>
    </View>
  );
}

/** O valor em leitura: o texto ou, vazio, o que falta dito em tom suave ("Sem vídeo", "Sem observação"; 15/12, no lugar do "—"). */
function Valor({ texto, vazio }: { texto: string; vazio: string }) {
  const { cores } = useTema();
  return texto.trim() ? <Texto style={estilos.valor}>{texto}</Texto> : <Texto style={estilos.valor} cor={cores.textoSuave}>{vazio}</Texto>;
}

/**
 * A miniatura do YouTube do link válido (11/12: à direita do campo, pequena e clicável), que abre o vídeo em nova aba. O ▶
 * por cima lê como vídeo; sem imagem (id que o app não lê ou miniatura que não carregou), a mesma caixa neutra só com o ▶.
 * A imagem vem do `i.ytimg.com` (só a imagem, sem player nem cookie nosso), como no editor do exercício da biblioteca.
 */
function MiniaturaDoVideo({ numero, url }: { numero: number; url: string }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [semMiniatura, setSemMiniatura] = useState(false);
  const id = idDoYoutube(url);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir vídeo do item ${numero} (nova aba)`} testID="miniatura-do-video"
      onPress={() => { void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); }); }}
      style={(st) => [estilos.miniatura, { backgroundColor: cores.superficie3, borderColor: sobre(st) ? cores.bordaCampo : cores.divisor }]}>
      {id && !semMiniatura ? (
        <Image source={{ uri: miniaturaDoYoutube(id) }} accessibilityLabel={`Miniatura do vídeo do item ${numero}`} contentFit="cover"
          onError={() => setSemMiniatura(true)} style={StyleSheet.absoluteFill} />
      ) : null}
      <View aria-hidden style={[estilos.playDaMiniatura, { backgroundColor: cores.superficie }]}>
        <PlayCircle size={20} color={cores.texto} strokeWidth={2} />
      </View>
    </Pressable>
  );
}

/**
 * Vídeo do item: vazio, o campo com "Cole o link do YouTube"; com link válido e fora do foco, a linha compacta ("Vídeo
 * adicionado" e Trocar; abrir é tocar na miniatura, ao lado, `MiniaturaDoVideo`); link inválido, o campo em erro (borda
 * vermelha, `aria-invalid`) e o selo de perigo embaixo, ligado ao campo (`aria-describedby`). Enquanto o campo tem o foco ele
 * não vira a linha compacta (o link ainda está sendo digitado).
 */
function VideoDoItem({ uid, numero, url, aoMudar }: { uid: string; numero: number; url: string; aoMudar: (url: string) => void }) {
  const { cores } = useTema();
  const estado = estadoDoVideo(url);
  const [editando, setEditando] = useState(false);
  // "Trocar" monta o campo com o foco; sem isso o foco cairia no fim da página quando a linha compacta some.
  const [focar, setFocar] = useState(false);
  const idDoAviso = `aviso-do-video-${uid}`;
  if (estado === 'valido' && !editando) {
    return (
      <View style={estilos.videoAdicionado}>
        <View style={estilos.rotuloDoVideo}>
          <PlayCircle size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
          <Texto style={estilos.textoDoVideo}>{TEXTO_DO_VIDEO_ADICIONADO}</Texto>
        </View>
        <BotaoCompacto texto="Trocar" rotulo={`Trocar vídeo do item ${numero}`} Icone={ArrowLeftRight} aoTocar={() => { setEditando(true); setFocar(true); }} />
      </View>
    );
  }
  return (
    <View style={estilos.video}>
      <Campo rotulo="Vídeo (link do YouTube, opcional)" rotuloOculto rotuloAcessivel={`Vídeo do item ${numero} (link do YouTube, opcional)`}
        valor={url} maxLength={500} placeholder="Cole o link do YouTube" autoCapitalize="none" autoCorrect={false} keyboardType="url"
        autoFocus={focar} erro={estado === 'invalido' ? AVISO_DO_LINK_INVALIDO : null} erroSemTexto
        ajudaForaDoCampo={estado === 'invalido' ? { id: idDoAviso, texto: AVISO_DO_LINK_INVALIDO } : undefined}
        onFocus={() => setEditando(true)} onBlur={() => { setEditando(false); setFocar(false); }} aoMudar={aoMudar} />
      {estado === 'invalido' ? (
        <View nativeID={idDoAviso} style={estilos.aviso}><Selo texto={AVISO_DO_LINK_INVALIDO} tipo="perigo" Icone={CircleAlert} /></View>
      ) : null}
    </View>
  );
}

/**
 * Observação do item (opcional, até 300): campo curto de 2 a 4 linhas que cresce com o texto, com o contador embaixo à
 * direita, que o campo aponta como descrição (o padrão da observação da refeição). O aluno a lê abaixo da prescrição.
 */
function ObservacaoDoItem({ uid, numero, valor, aoMudar }: { uid: string; numero: number; valor: string; aoMudar: (texto: string) => void }) {
  const idDoContador = `contador-da-observacao-${uid}`;
  // Conta como o `maxLength` do campo (o texto cru); a regra da API, depois de aparar, nunca fica acima disso.
  const usados = valor.length;
  return (
    <View style={estilos.observacao}>
      <CampoQueCresce rotulo="Observação (opcional)" rotuloOculto rotuloAcessivel={`Observação do item ${numero} (opcional)`} valor={valor}
        linhas={2} maximoDeLinhas={4} maxLength={OBSERVACAO_DO_ITEM_MAXIMO} placeholder="Ex.: sem dor, respirando fundo"
        ajudaForaDoCampo={{ id: idDoContador, texto: `${inteiroComMilhar(usados)} de ${inteiroComMilhar(OBSERVACAO_DO_ITEM_MAXIMO)} caracteres` }}
        erro={observacaoDoItemValida(valor) ? null : `Passou do limite: use até ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres.`} aoMudar={aoMudar} />
      <ContadorDeCaracteres nativeID={idDoContador} usados={usados} maximo={OBSERVACAO_DO_ITEM_MAXIMO} />
    </View>
  );
}

/**
 * Botão compacto e neutro (contorno, sem cor de ação) da linha do vídeo: não compete com as ações do item. Desenho de 32 px
 * e alvo de 44, como o "Trocar alimento" da dieta (o `Botao` não tem tamanho compacto).
 */
function BotaoCompacto({ texto, rotulo, Icone, aoTocar }: { texto: string; rotulo: string; Icone: LucideIcon; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar} style={estilos.alvoCompacto}>
      {(estado) => (
        <View style={[estilos.desenhoCompacto, { backgroundColor: cores.superficie, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
          <Icone size={14} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilos.textoCompacto, { color: cores.texto }]}>{texto}</Texto>
        </View>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // O item aberto na largura toda da lista (11/12): sem teto, os campos e o rodapé vão de borda a borda do item.
  valor: { paddingVertical: espaco(1.25) },
  corpo: { gap: espaco(2), paddingHorizontal: RECUO_DO_CORPO, paddingTop: espaco(0.5), paddingBottom: espaco(1.5) },
  // Duas metades iguais (Nome | Prescrição, Vídeo | miniatura), com a divisória da linha inteira embaixo.
  par: { flexDirection: 'row', gap: VAO_DA_GRADE_DO_ITEM },
  metade: { flex: 1, minWidth: 0 },
  // A miniatura no começo da metade direita, na altura do campo (o recuo vertical da `LinhaDoFormulario`).
  ladoDaMiniatura: { alignItems: 'flex-start', paddingVertical: espaco(1.5) },
  linhaToda: { flex: 1, minWidth: 0 },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  rodape: { gap: espaco(1.5) },
  video: { gap: espaco(0.5) },
  observacao: { gap: espaco(0.5) },
  aviso: { flexDirection: 'row' },
  miniatura: { width: 128, aspectRatio: 16 / 9, borderRadius: RAIO_CONTROLE, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  playDaMiniatura: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  videoAdicionado: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), minHeight: ALVO_TOQUE },
  rotuloDoVideo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  textoDoVideo: { fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
  botoesDoVideo: { flexDirection: 'row', gap: espaco(0.5) },
  alvoCompacto: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenhoCompacto: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textoCompacto: { fontFamily: fontes.semi, fontSize: 13, lineHeight: 18 },
});

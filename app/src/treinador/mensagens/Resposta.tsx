import { ArrowUp, Copy, LayoutTemplate, Mic, Smartphone } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ConversaResumo, MensagemDaConversa, SituacaoDaConexaoDoWhatsApp } from '../../api/tipos';
import { inteiroComMilhar } from '../../dominio/formatos';
import { linkParaOCelular, nomeDaConversa, respostaLivreAte, TEXTO_MAXIMO_DA_MENSAGEM } from '../../dominio/mensagens';
import { faltaPreencher, juntarAoRascunho } from '../../dominio/textosDaConversa';
import { gravaVoz } from '../../servicos/gravadorDeVoz';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoPrincipal, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { EscolherModelo } from './EscolherModelo';
import { type FimDaVoz, useGravacao } from './gravacoes';
import { MaisDaConversa } from './MaisDaConversa';
import { PainelDeVoz } from './PainelDeVoz';
import { useGravadorDeVoz } from './useGravadorDeVoz';
import { useSemInternet } from './useSemInternet';

interface Props {
  conversa: ConversaResumo;
  agora: number;
  situacao: SituacaoDaConexaoDoWhatsApp | undefined;
  rascunho: string;
  recusa: string | null;
  aoEscrever: (texto: string) => void;
  aoEnviar: () => void;
  aoTerminarVoz: (fim: FimDaVoz) => void;
  aoEnviarModelo: (m: MensagemDaConversa) => void;
}

const web = Platform.OS === 'web';

/** Por que não dá para escrever por aqui agora; `null` = dá. */
function bloqueio(c: ConversaResumo, livre: string | null, pode: boolean, situacao: Props['situacao']): { titulo: string; texto?: string; celular: boolean; modelo?: boolean } | null {
  if (!pode) return { titulo: 'Seu perfil lê as conversas, mas não responde.', celular: false };
  if (situacao === 'SUSPENSA') return { titulo: 'A conta da consultoria está suspensa.', texto: 'Os envios pelo app estão parados.', celular: true };
  if (situacao === 'DESCONECTADA' || situacao === 'NAO_CONECTADA') return { titulo: 'O WhatsApp da consultoria está desconectado.', texto: 'Enquanto isso, responda pelo celular.', celular: true };
  if (!c.telefone) return { titulo: 'O WhatsApp não informou o telefone desta pessoa.', texto: 'Responda pelo celular da consultoria.', celular: false };
  if (!c.respostaLivreAte) return { titulo: 'Esta pessoa ainda não escreveu.', texto: 'Antes disso, o WhatsApp só deixa enviar um modelo aprovado.', celular: true, modelo: true };
  if (!livre) return { titulo: 'Passaram 24 horas da última mensagem desta pessoa.', texto: 'O WhatsApp só deixa enviar um modelo aprovado até ela escrever de novo.', celular: true, modelo: true };
  return null;
}

/** O rodapé da conversa: o campo de escrever ou, quando não dá, o motivo e a saída. */
export function Resposta({ conversa, agora, situacao, rascunho, recusa, aoEscrever, aoEnviar, aoTerminarVoz, aoEnviarModelo }: Props) {
  const [modelos, setModelos] = useState(false);
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const gravacao = useGravacao(conversa.id);
  const livre = respostaLivreAte(conversa.respostaLivreAte, agora);
  const parada = bloqueio(conversa, livre, pode('WHATSAPP_CONVERSAS_RESPONDER'), situacao);
  if (!parada) {
    return <Escrever conversa={conversa} livre={livre ?? ''} valor={rascunho} recusa={recusa} aoMudar={aoEscrever} aoEnviar={aoEnviar} aoTerminarVoz={aoTerminarVoz} />;
  }
  const link = parada.celular ? linkParaOCelular(conversa) : null;
  const naoAbriu = () => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo');
  let acoes: ReactNode = null;
  if (parada.modelo || link || rascunho.trim()) {
    acoes = (
      <View style={estilos.acoes}>
        {parada.modelo ? <Botao rotulo="Escolher modelo" Icone={LayoutTemplate} aoTocar={() => setModelos(true)} /> : null}
        {link ? <Botao rotulo="Continuar no celular" tipo="secundario" Icone={Smartphone} aoTocar={() => { abrirLinkExterno(link).then((abriu) => { if (!abriu) naoAbriu(); }, naoAbriu); }} /> : null}
        {rascunho.trim() ? (
          <Botao rotulo="Copiar o que escrevi" tipo="secundario" Icone={Copy}
            aoTocar={() => { copiarOuFalhar(rascunho.trim()).then(() => avisar('Texto copiado.', 'sucesso'), () => avisar('Não deu para copiar o texto.', 'perigo')); }} />
        ) : null}
      </View>
    );
  }
  return (
    <View role="status" style={estilos.parada}>
      <View style={estilos.textos}>
        <Texto variante="subtitulo">{parada.titulo}</Texto>
        {parada.texto ? <Texto variante="suave">{parada.texto}</Texto> : null}
        {gravacao ? <Texto variante="suave">O áudio que você gravou fica guardado aqui até você sair da conta ou recarregar a página.</Texto> : null}
      </View>
      {acoes}
      {modelos && parada.modelo ? <EscolherModelo conversaId={conversa.id} aoFechar={() => setModelos(false)} aoEnviar={aoEnviarModelo} /> : null}
    </View>
  );
}

function Escrever({ conversa, livre, valor, recusa, aoMudar, aoEnviar, aoTerminarVoz }: {
  conversa: ConversaResumo; livre: string; valor: string; recusa: string | null; aoMudar: (t: string) => void; aoEnviar: () => void; aoTerminarVoz: Props['aoTerminarVoz'];
}) {
  const { cores } = useTema();
  const offline = useSemInternet();
  const voz = useGravadorDeVoz(conversa.id, aoTerminarVoz);
  const nome = nomeDaConversa(conversa);
  const { width } = useWindowDimensions();
  const mesa = web && width >= LARGURA_MENU_LATERAL;
  const tamanho = valor.trim().length;
  const falta = faltaPreencher(valor);
  const motivo = offline ? 'Sem internet: a mensagem sai quando a conexão voltar e você tocar em Enviar.'
    : falta.length ? `Complete antes de enviar: ${falta.join(', ')}.`
    : tamanho > TEXTO_MAXIMO_DA_MENSAGEM ? `Use até ${inteiroComMilhar(TEXTO_MAXIMO_DA_MENSAGEM)} caracteres (a mensagem tem ${inteiroComMilhar(tamanho)}).` : null;
  // Vazio também não envia, mas o botão apagado já diz: o motivo vai só ao leitor de tela.
  const parado = motivo ?? (tamanho ? null : 'Escreva a mensagem.');
  // Enter envia onde há teclado de mesa; Shift+Enter quebra a linha. No celular o Enter do teclado virtual quebra a linha.
  const aoTeclar = mesa ? (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
    const tecla = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
    if (tecla.key !== 'Enter' || tecla.shiftKey || tecla.isComposing) return;
    e.preventDefault();
    if (!parado) aoEnviar();
  } : undefined;
  const cinza = coresDoDesabilitado(cores);
  const cheio = coresDoBotaoPrincipal(cores);
  if (voz.fase.tipo !== 'parada' || voz.gravacao) return <PainelDeVoz voz={voz} livre={livre} />;
  return (
    <View style={estilos.escrever}>
      <View style={estilos.linha}>
        <MaisDaConversa conversa={conversa} aoInserir={(texto) => aoMudar(juntarAoRascunho(valor, texto))} />
        <View style={estilos.campo}>
          <CampoQueCresce rotulo={`Mensagem para ${nome}`} rotuloOculto className={web ? 'outline-none!' : undefined} valor={valor} aoMudar={aoMudar} linhas={1} maximoDeLinhas={6}
            autoComplete="off" autoFocus={mesa} placeholder="Escreva uma mensagem" onKeyPress={aoTeclar}
            acao={(
              <Pressable accessibilityRole="button" accessibilityLabel="Enviar" accessibilityHint={parado ?? undefined} accessibilityState={{ disabled: parado !== null }} disabled={parado !== null} onPress={aoEnviar} style={estilos.enviar}>
                {(estado) => (
                  <View style={[estilos.disco, { backgroundColor: parado ? cinza.fundo : sobre(estado) ? cheio.fundoAoPassar : cheio.fundo, borderColor: parado ? cinza.borda : cheio.fundo }]}>
                    <ArrowUp size={18} color={parado ? cinza.texto : cheio.texto} strokeWidth={2.5} />
                  </View>
                )}
              </Pressable>
            )} />
        </View>
        {gravaVoz ? <IconeBotao Icone={Mic} rotulo="Gravar áudio" dica="Gravar áudio" moldura aoTocar={voz.comecar} /> : null}
      </View>
      {voz.fase.erro ? <MensagemDeErro erro={voz.fase.erro} /> : null}
      {recusa ? <MensagemDeErro erro={recusa} /> : null}
      <Texto variante="pequeno" aria-live="polite" cor={motivo && !offline ? cores.perigo : undefined}>{motivo ?? `Resposta livre até ${livre}`}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  parada: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: 2 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  escrever: { gap: espaco(0.75) },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(0.5) },
  campo: { flex: 1, minWidth: 0 },
  // Embaixo quando o campo cresce, junto da última linha.
  enviar: { width: ALVO_TOQUE, height: ALVO_TOQUE, marginTop: 'auto', alignItems: 'center', justifyContent: 'center' },
  disco: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { enviarEntrega, paraRevisar } from '../../api/automacoes';
import {
  avisosNoTexto, conferirComAFila, enviarUmPorUm, lerFilaInteira, porMotivo, resultadoVazio, textoDosEnviados, type AvisoParaEnviar, type ForaDoEnvio,
  type ResultadoDoEnvio,
} from '../../dominio/enviarAvisos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

type Fase = { nome: 'escolher' } | { nome: 'conferindo' } | { nome: 'enviando'; feitos: number; total: number } | { nome: 'fim' };

/**
 * "Enviar todos no app": a lista com o texto de cada aviso, todos marcados, e o envio um por um pela rota do "Enviar no app". Antes
 * de enviar a fila é relida: o que saiu ou mudou não vai. Fechar só depois de terminar ou de "Parar".
 */
export function FolhaEnviarAvisos({ avisos, fora, aoFechar, aoEnviar }: {
  avisos: readonly AvisoParaEnviar[]; fora: readonly ForaDoEnvio[]; aoFechar: () => void;
  /** Terminou uma rodada: a fila mudou no servidor. */
  aoEnviar: () => void;
}) {
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(new Set());
  const [fase, setFase] = useState<Fase>({ nome: 'escolher' });
  const [resultado, setResultado] = useState<ResultadoDoEnvio>(resultadoVazio);
  const [erro, setErro] = useState<unknown>(null);
  const [parando, setParando] = useState(false);
  // Preenchido = há um envio em curso: o segundo toque chega antes de a tela redesenhar. Sair da tela para o resto.
  const controle = useRef<AbortController | null>(null);
  useEffect(() => () => controle.current?.abort(), []);
  const marcados = avisos.filter((a) => !desmarcados.has(a.id));

  const enviar = async (lista: readonly AvisoParaEnviar[]) => {
    if (controle.current) return;
    const { signal } = (controle.current = new AbortController());
    const antes = fase;
    setErro(null);
    setParando(false);
    setFase({ nome: 'conferindo' });
    try {
      const conferidos = conferirComAFila(lista, await lerFilaInteira((pagina) => paraRevisar(pagina, signal)), resultado.semResposta);
      setFase({ nome: 'enviando', feitos: 0, total: conferidos.enviar.length });
      // O `signal` não vai no envio: interromper um pedido já feito só esconderia se ele chegou.
      const r = await enviarUmPorUm(conferidos.enviar, {
        enviar: (a) => enviarEntrega(a.id, a.texto), parar: () => signal.aborted, semResposta: resultado.semResposta,
        aoAndar: (feitos) => setFase({ nome: 'enviando', feitos, total: conferidos.enviar.length }),
      });
      setResultado({ ...r, enviados: resultado.enviados + r.enviados, fora: [...resultado.fora, ...conferidos.fora, ...r.fora] });
      setFase({ nome: 'fim' });
      aoEnviar();
    } catch (e) {
      // A fila não foi relida: nada saiu.
      if (!signal.aborted) setErro(e);
      setFase(antes);
    } finally {
      controle.current = null;
    }
  };

  const emCurso = fase.nome === 'conferindo' || fase.nome === 'enviando';
  const falharam = resultado.falhas;
  const rodape = fase.nome === 'escolher' ? (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
      <Botao rotulo={`Enviar ${avisosNoTexto(marcados.length)}`} desabilitado={marcados.length === 0} motivo="Marque ao menos um aviso." aoTocar={() => void enviar(marcados)} />
    </>
  ) : emCurso ? (
    <Botao rotulo="Parar" tipo="secundario" carregando={parando} aoTocar={() => { setParando(true); controle.current?.abort(); }} />
  ) : (
    <>
      <Botao rotulo="Fechar" tipo={falharam.length ? 'secundario' : 'primario'} aoTocar={aoFechar} />
      {falharam.length ? <Botao rotulo={`Tentar de novo (${falharam.length})`} aoTocar={() => void enviar(falharam.map((f) => f.aviso))} /> : null}
    </>
  );

  return (
    <Folha visivel titulo="Enviar avisos no app" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular rodape={rodape}
      aoFechar={() => { if (!emCurso) aoFechar(); }}
      statusDoRodape={erro ? <MensagemErro texto={`Nada foi enviado agora: não deu para conferir a fila. ${textoDoErro(erro)}`} erro={erro} /> : undefined}>
      {fase.nome === 'escolher' ? (
        <View style={estilos.corpo}>
          <Texto variante="suave">
            {`Confira cada mensagem e desmarque o que não quer enviar. O celular do aluno só avisa "Nova mensagem", se ele permitir notificações.${
              fora.length ? ` No fim da lista está quem fica de fora (${fora.length}) e por quê.` : ''}`}
          </Texto>
          {/* shortcut: a lista inteira é desenhada (conferido com 120 avisos); passar a virtualizar se a fila chegar a muitas centenas. */}
          <View role="list">
            {avisos.map((a) => (
              <LinhaDoAviso key={a.id} aviso={a} marcado={!desmarcados.has(a.id)} aoMudar={(v) => setDesmarcados((d) => {
                const novo = new Set(d);
                if (v) novo.delete(a.id); else novo.add(a.id);
                return novo;
              })} />
            ))}
          </View>
          <Motivos titulo={`Ficam de fora (${fora.length})`} itens={fora} />
        </View>
      ) : emCurso ? (
        <View role="status" aria-live="polite" accessibilityLiveRegion="polite" style={estilos.grupo}>
          <Texto variante="subtitulo">{fase.nome === 'enviando' ? `Enviando: ${fase.feitos} de ${fase.total}` : 'Conferindo a fila'}</Texto>
          <Texto variante="suave">{fase.nome === 'enviando' ? 'Parar não desfaz o que já foi enviado.' : 'Nada foi enviado ainda.'}</Texto>
        </View>
      ) : (
        <View role="status" aria-live="polite" accessibilityLiveRegion="polite" style={estilos.corpo}>
          <Texto variante="subtitulo">{textoDosEnviados(resultado.enviados)}</Texto>
          <Motivos titulo={`Falharam (${falharam.length})`} itens={falharam.map((f) => ({ aluno: f.aviso.aluno, motivo: f.motivo }))} />
          <Motivos titulo={`Não foram enviados (${resultado.fora.length})`} itens={resultado.fora} />
        </View>
      )}
    </Folha>
  );
}

/** A caixa com o nome do aluno e, embaixo, a mensagem inteira (fora da caixa: o leitor de tela lê o texto que vai ser enviado). */
function LinhaDoAviso({ aviso, marcado, aoMudar }: { aviso: AvisoParaEnviar; marcado: boolean; aoMudar: (v: boolean) => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={[estilos.linha, { borderTopColor: cores.divisor }]}>
      <CaixaSelecao semMoldura rotulo={`${aviso.aluno} · ${aviso.regra}`} marcado={marcado} aoMudar={aoMudar} />
      <Texto variante={marcado ? undefined : 'suave'} style={estilos.mensagem}>{aviso.texto}</Texto>
    </View>
  );
}

function Motivos({ titulo, itens }: { titulo: string; itens: readonly { aluno: string; motivo: string }[] }) {
  if (itens.length === 0) return null;
  return (
    <View style={estilos.grupo}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {porMotivo(itens).map((g) => (
        <View key={g.motivo}>
          <Texto>{g.motivo}</Texto>
          <Texto variante="suave">{g.alunos.join(', ')}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  linha: { borderTopWidth: 1, gap: espaco(0.5), paddingTop: espaco(0.5), paddingBottom: espaco(1.5) },
  // Alinhada ao nome, depois da caixa de 24 e do vão.
  mensagem: { marginLeft: 24 + espaco(1) },
});

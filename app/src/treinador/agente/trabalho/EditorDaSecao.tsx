import { FileText, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { CUIDADO_NO_COMBINADO, SO_NOS_POSTS } from '../../../ajuda/conteudo';
import type { ComoEuTrabalho, TextoDaSecao } from '../../../api/tipos';
import { exemploDaSecao, linhasDoTexto, TEXTO_MAXIMO_DO_COMBINADO } from '../../../dominio/comoEuTrabalho';
import { espaco } from '../../../tema/tokens';
import { elementoDaWeb } from '../../../ui/Balao';
import { Botao } from '../../../ui/Botao';
import { CampoQueCresce } from '../../../ui/CampoQueCresce';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { QUEBRA } from '../fontes/CartaoDaFonte';

/** `campo`: a pessoa corrige no texto. `geral`: a rede ou o servidor. */
export type ErroDaSecao = { campo: string } | { geral: unknown } | null;

/** Os combinados de uma seção, um por linha: o do cartão no PC e o da folha no celular. */
export function EditorDaSecao({ metodo, secao, texto, conflito, erro, aoEscrever, aoJuntar, aoFicarComOGuardado }: {
  metodo: ComoEuTrabalho; secao: TextoDaSecao; texto: string; erro: ErroDaSecao;
  /** A seção mudou no servidor enquanto a pessoa escrevia: `secao` já é a de lá, `texto` é o dela. */
  conflito: boolean;
  aoEscrever: (texto: string) => void; aoJuntar: () => void; aoFicarComOGuardado: () => void;
}) {
  const caixa = useRef<View>(null);
  // Os botões do aviso somem ao tocar: o foco volta ao texto, e não ao começo da página.
  const focar = () => elementoDaWeb(caixa.current)?.querySelector('textarea')?.focus();
  // Recusou uma linha: a pessoa já volta ao texto para corrigir (cada tentativa traz um erro novo).
  useEffect(() => { if (erro && 'campo' in erro) elementoDaWeb(caixa.current)?.querySelector('textarea')?.focus(); }, [erro]);
  return (
    <View ref={caixa} style={estilos.caixa}>
      {conflito ? (
        <Alerta tom="atencao" titulo="Esta seção mudou em outro lugar">
          <Texto>{secao.texto ? 'Agora está guardado:' : 'Agora ela está vazia.'}</Texto>
          {secao.texto ? <TextoGuardado texto={secao.texto} /> : null}
          <Texto>Seu texto continua no campo. Salvar troca o guardado por ele.</Texto>
          <LinhaDeAcoes>
            {secao.texto ? <Botao rotulo="Juntar os dois" tipo="secundario" aoTocar={() => { aoJuntar(); focar(); }} /> : null}
            <Botao rotulo="Ficar com o guardado" tipo="secundario" aoTocar={() => { aoFicarComOGuardado(); focar(); }} />
          </LinhaDeAcoes>
        </Alerta>
      ) : null}
      <CampoQueCresce key={secao.secao} rotulo="Combinados" rotuloAcessivel={`Combinados de ${secao.titulo}`} valor={texto} aoMudar={aoEscrever} linhas={6} maximoDeLinhas={24} preencher
        placeholder={exemploDaSecao(metodo, secao.secao)} erro={erro && 'campo' in erro ? erro.campo : null}
        ajuda={`Um por linha, até ${TEXTO_MAXIMO_DO_COMBINADO} caracteres cada.`} />
      {erro && 'geral' in erro ? <MensagemErro texto={`A seção não foi salva. ${textoDoErro(erro.geral)}`} erro={erro.geral} /> : null}
      <ListaComIcones compacta itens={[...(secao.secao === 'POSTS' ? [{ icone: FileText, texto: SO_NOS_POSTS }] : []), { icone: ShieldCheck, texto: CUIDADO_NO_COMBINADO }]} />
    </View>
  );
}

/** Só leitura: uma linha da lista por combinado. */
export function TextoGuardado({ texto }: { texto: string }) {
  return (
    <View role="list" style={estilos.linhas}>
      {linhasDoTexto(texto).map((l) => <View key={l} role="listitem"><Texto selectable style={QUEBRA}>{l}</Texto></View>)}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { flexGrow: 1, gap: espaco(2) },
  linhas: { gap: espaco(1) },
});

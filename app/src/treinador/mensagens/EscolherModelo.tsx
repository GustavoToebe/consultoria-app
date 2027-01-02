import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { enviarModeloDoWhatsApp, modelosDoWhatsApp } from '../../api/rotas';
import type { MensagemDaConversa, ModeloDoWhatsApp } from '../../api/tipos';
import { previaDoModelo } from '../../dominio/textosDaConversa';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Fora das 24 horas só sai um modelo aprovado na Meta. A prévia é o que o aluno recebe; campo vazio não envia. */
export function EscolherModelo({ conversaId, aoFechar, aoEnviar }: { conversaId: string; aoFechar: () => void; aoEnviar: (m: MensagemDaConversa) => void }) {
  const { cores } = useTema();
  const carga = useCarregar('modelos-do-whatsapp', modelosDoWhatsApp);
  /** O id vale para o envio deste modelo: tocar de novo depois de uma falha de rede não manda duas vezes. */
  const [escolha, setEscolha] = useState<{ modelo: ModeloDoWhatsApp; idDoAparelho: string; variaveis: string[] } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = () => {
    if (!escolha) return;
    setEnviando(true);
    setErro(null);
    const { modelo, idDoAparelho, variaveis } = escolha;
    enviarModeloDoWhatsApp(conversaId, { idDoAparelho, nome: modelo.nome, idioma: modelo.idioma, variaveis })
      .then((m) => { aoEnviar(m); aoFechar(); }, (e: unknown) => setErro(textoDoErro(e)))
      .finally(() => setEnviando(false));
  };
  const falta = !!escolha && escolha.variaveis.some((v) => !v.trim());

  return (
    <Folha visivel titulo={escolha ? escolha.modelo.nome : 'Escolher modelo'} aoFechar={aoFechar} rodape={escolha ? (
      <>
        <Botao rotulo="Voltar" tipo="secundario" aoTocar={() => { setErro(null); setEscolha(null); }} />
        <Botao rotulo="Enviar" carregando={enviando} desabilitado={falta} motivo="Preencha todos os campos" aoTocar={enviar} />
      </>
    ) : undefined}>
      {escolha ? (
        <View style={estilos.bloco}>
          {escolha.variaveis.map((v, i) => (
            <Campo key={i} rotulo={`Campo ${i + 1}`} valor={v} maxLength={1024}
              aoMudar={(novo) => setEscolha({ ...escolha, variaveis: escolha.variaveis.map((antes, j) => (j === i ? novo : antes)) })} />
          ))}
          <Texto variante="pequeno">O aluno recebe</Texto>
          <View style={[estilos.previa, { backgroundColor: cores.superficie3 }]}><Texto selectable>{previaDoModelo(escolha.modelo, escolha.variaveis)}</Texto></View>
          <Texto variante="pequeno">A Meta cobra por modelo enviado.</Texto>
          {erro ? <MensagemDeErro erro={erro} /> : null}
        </View>
      ) : !carga.dados ? (
        carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : <Carregando texto="Carregando os modelos" />
      ) : carga.dados.length === 0 ? (
        <Vazio titulo="Nenhum modelo para usar" texto="Crie um modelo de texto no painel da Meta. Ele aparece aqui depois de aprovado." />
      ) : carga.dados.map((m) => (
        <ItemDeLista key={`${m.nome}:${m.idioma}`} titulo={m.nome} detalhe={previaDoModelo(m, [])}
          aoTocar={() => setEscolha({ modelo: m, idDoAparelho: novoUid(), variaveis: Array.from({ length: m.variaveis }, () => '') })} />
      ))}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  previa: { borderRadius: RAIO, padding: espaco(1.5) },
});

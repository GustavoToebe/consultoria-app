import { router } from 'expo-router';
import { Copy, LayoutTemplate } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { AcaoDaMensagem, InscricaoDetalhe } from '../../api/inscricoesTipos';
import { listarLayoutsAtivos, type LayoutDeEnvio } from '../../api/layouts';
import { mensagemPreparada } from '../../api/rotas';
import {
  mensagemComVariaveis,
  VARIAVEIS_DA_MENSAGEM,
  valoresDaMensagem,
  variaveisQueFaltam,
} from '../../dominio/inscricoes';
import { montarLinkWaMe, renderizarTags, tagsDesconhecidas } from '../../dominio/tagsDeLayout';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha, OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';

/**
 * "Responder com modelo": escolhe um layout ativo de `INTERESSADO` (`WHATSAPP`), troca as tags
 * (`#PESSOA.PRIMEIRO_NOME#`, `#PESSOA.NOME#`, `#CONSULTORIA.NOME#`, `#PROPOSTA.PLANO#`, `#PROPOSTA.VALOR#`)
 * e as variáveis `{primeiro_nome}`, `{consultoria}`, `{plano}`, `{valor}` e `{link_pagamento}` (`valoresDaMensagem`).
 */
export function RespostaComModelo({ visivel, dados, consultoria, aoFechar, aoRegistrar, aoAbriuWhatsApp }: {
  visivel: boolean;
  dados: InscricaoDetalhe;
  consultoria: string | null;
  aoFechar: () => void;
  /** Registrou a mensagem preparada: o histórico recarrega. */
  aoRegistrar: () => void;
  /** Em atendimento: o WhatsApp abriu, esta folha fecha e a da inscrição pergunta "Como foi?". */
  aoAbriuWhatsApp?: () => void;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const layouts = useCarregar(
    visivel ? 'layouts:ativos:INTERESSADO:WHATSAPP' : null,
    () => listarLayoutsAtivos('INTERESSADO', 'WHATSAPP'),
  );
  const [layoutId, setLayoutId] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [registrando, setRegistrando] = useState<AcaoDaMensagem | null>(null);

  const valores = valoresDaMensagem(dados, consultoria);
  // Tag sem valor não entra: fica no texto e conta como faltando (como o `{plano}` antigo), em vez de sumir da frase.
  const valoresTags = Object.fromEntries(Object.entries({
    '#PESSOA.PRIMEIRO_NOME#': valores.primeiroNome,
    '#PESSOA.NOME#': dados.nome,
    '#CONSULTORIA.NOME#': consultoria,
    '#PROPOSTA.PLANO#': valores.plano,
    '#PROPOSTA.VALOR#': valores.valor,
  }).filter(([, v]) => v?.trim()));

  const escolher = (id: string | null, lista: readonly LayoutDeEnvio[]) => {
    setLayoutId(id);
    const escolhido = lista.find((m) => m.id === id);
    if (!escolhido) {
      setTexto('');
      return;
    }
    const comTags = renderizarTags(escolhido.conteudo, valoresTags);
    setTexto(mensagemComVariaveis(comTags, valores).texto);
  };

  const faltando = [...variaveisQueFaltam(texto), ...tagsDesconhecidas(texto, [])];
  const vazio = !texto.trim();
  const motivo = vazio ? 'Escolha um layout ou escreva a mensagem.' : faltando.length ? `Preencha: ${faltando.join(', ')}` : undefined;
  const link = montarLinkWaMe(dados.whatsapp, texto);

  const registrar = (acao: AcaoDaMensagem, sucesso: string) => {
    setRegistrando(acao);
    mensagemPreparada(dados.id, layoutId, acao).then(() => {
      setRegistrando(null);
      avisar(sucesso, 'sucesso');
      aoRegistrar();
    }, () => {
      setRegistrando(null);
      avisar('A mensagem foi preparada, mas não deu para registrar no histórico. Anote numa nota.', 'atencao');
    }).then(() => {
      if (acao !== 'WHATSAPP_ABERTO' || !aoAbriuWhatsApp) return;
      fechar();
      aoAbriuWhatsApp();
    });
  };

  const copiar = () => {
    copiarOuFalhar(texto).then(
      () => registrar('COPIADA', 'Mensagem copiada. Registre o envio numa nota quando mandar.'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  const abrir = () => {
    if (!link) return;
    Linking.openURL(link).then(
      () => registrar('WHATSAPP_ABERTO', 'WhatsApp aberto com a mensagem. O envio é por lá.'),
      () => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'),
    );
  };

  const fechar = () => {
    setLayoutId(null);
    setTexto('');
    aoFechar();
  };

  const lista = layouts.dados ?? [];
  const opcoes = lista.map((m) => ({
    valor: m.id as string | null,
    rotulo: m.padrao ? `${m.nome} (Padrão)` : m.nome,
  }));
  const bloqueado = !!motivo;
  const rodape = (
    <>
      <Botao rotulo="Copiar" Icone={Copy} tipo="secundario" aoTocar={copiar} desabilitado={bloqueado || !!registrando}
        carregando={registrando === 'COPIADA'} motivo={motivo} />
      <Botao rotulo="Abrir WhatsApp" Icone={iconeWhatsApp(!(bloqueado || !link || !!registrando))} aoTocar={abrir} desabilitado={bloqueado || !link || !!registrando}
        carregando={registrando === 'WHATSAPP_ABERTO'} motivo={motivo ?? 'O número não tem DDD válido.'} />
    </>
  );
  return (
    <Folha visivel={visivel} titulo="Responder com modelo" aoFechar={fechar} rodape={rodape}>
      <View style={estilos.corpo}>
        {layouts.erro ? <MensagemErro texto={textoDoErro(layouts.erro)} erro={layouts.erro} tentarDeNovo={layouts.recarregar} /> : null}
        {!layouts.dados && !layouts.erro ? <Esqueleto /> : null}
        {layouts.dados && lista.length === 0 ? (
          <Texto variante="suave">Nenhum layout ativo para interessados. Crie em Layouts ou escreva abaixo.</Texto>
        ) : null}
        {lista.length > 0 && lista.length <= OPCOES_PARA_BUSCAR ? (
          <Escolha rotulo="Layout" opcoes={opcoes} valor={layoutId} aoMudar={(v) => escolher(v, lista)} />
        ) : null}
        {lista.length > OPCOES_PARA_BUSCAR ? (
          <EscolhaEmFolha rotulo="Layout" opcoes={opcoes} valor={layoutId} aoMudar={(v) => escolher(v, lista)} rotuloDoValor="Escolher" />
        ) : null}
        <Campo rotulo="Mensagem" valor={texto} aoMudar={setTexto} linhas={6} maxLength={4096}
          erro={faltando.length ? `Preencha: ${faltando.join(', ')}` : null} />
        <Texto variante="pequeno">
          Tags usadas automaticamente: #PESSOA.PRIMEIRO_NOME#, #PESSOA.NOME#, #CONSULTORIA.NOME#, #PROPOSTA.PLANO# e #PROPOSTA.VALOR#.
          Também valem {VARIAVEIS_DA_MENSAGEM.map((v) => v.chave).join(', ')}. O {'{link_pagamento}'} só é preenchido com um link em aberto.
          O app não envia nada: você copia ou abre o WhatsApp e manda.
        </Texto>
        {pode('LAYOUT_LER') ? (
          <LinhaDeAcoes>
            <Botao
              rotulo="Gerenciar layouts"
              tipo="secundario"
              Icone={LayoutTemplate}
              aoTocar={() => {
                fechar();
                router.push('/treinador/layouts');
              }}
            />
          </LinhaDeAcoes>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
});

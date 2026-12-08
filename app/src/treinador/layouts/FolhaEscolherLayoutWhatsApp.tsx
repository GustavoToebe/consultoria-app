import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { LayoutDeEnvio } from '../../api/layouts';
import { montarLinkWaMe, renderizarTags } from '../../dominio/tagsDeLayout';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha, OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { Folha } from '../../ui/Folha';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { PreviaBalaoWhatsApp } from '../../ui/editor/EditorWhatsApp';
import { Texto } from '../../ui/Texto';

export interface FolhaEscolherLayoutWhatsAppProps {
  visivel: boolean;
  titulo?: string;
  layouts: readonly LayoutDeEnvio[];
  valores: Readonly<Record<string, string | null | undefined>>;
  telefone: string | null | undefined;
  textoPadraoFallback?: string;
  aoFechar: () => void;
  aoEnviar?: (acao: 'COPIADA' | 'WHATSAPP_ABERTO', layoutId: string | null, textoFinal: string) => void;
}

/**
 * Folha reutilizável para escolher entre múltiplos layouts ativos de WhatsApp, revisar/editar a prévia
 * e copiar ou abrir o WhatsApp (`wa.me`) com texto sanitizado.
 */
export function FolhaEscolherLayoutWhatsApp({
  visivel,
  titulo = 'Escolher mensagem',
  layouts,
  valores,
  telefone,
  textoPadraoFallback = '',
  aoFechar,
  aoEnviar,
}: FolhaEscolherLayoutWhatsAppProps) {
  const { avisar } = useAviso();
  const inicial = layouts.find((l) => l.padrao) ?? layouts[0] ?? null;
  const [layoutId, setLayoutId] = useState<string | null>(inicial?.id ?? null);
  const [texto, setTexto] = useState(() =>
    inicial ? renderizarTags(inicial.conteudo, valores) : textoPadraoFallback,
  );

  useEffect(() => {
    if (!visivel) return;
    const padrao = layouts.find((l) => l.padrao) ?? layouts[0] ?? null;
    setLayoutId(padrao?.id ?? null);
    setTexto(padrao ? renderizarTags(padrao.conteudo, valores) : textoPadraoFallback);
  }, [visivel, layouts, valores, textoPadraoFallback]);

  const selecionar = (id: string | null) => {
    setLayoutId(id);
    const encontrado = layouts.find((l) => l.id === id);
    setTexto(encontrado ? renderizarTags(encontrado.conteudo, valores) : textoPadraoFallback);
  };

  const link = montarLinkWaMe(telefone, texto);
  const vazio = !texto.trim();
  const opcoes = layouts.map((l) => ({
    valor: l.id as string | null,
    rotulo: l.padrao ? `${l.nome} (Padrão)` : l.nome,
  }));

  const copiar = () => {
    Clipboard.setStringAsync(texto).then(
      () => {
        avisar('Mensagem copiada.', 'sucesso');
        aoEnviar?.('COPIADA', layoutId, texto);
      },
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  const abrirWhatsApp = () => {
    if (!link) return;
    Linking.openURL(link).then(
      () => {
        aoEnviar?.('WHATSAPP_ABERTO', layoutId, texto);
      },
      () => avisar('Não foi possível abrir o WhatsApp.', 'perigo'),
    );
  };

  const rodape = (
    <>
      <Botao rotulo="Copiar" Icone={Copy} tipo="secundario" aoTocar={copiar} desabilitado={vazio} motivo="Escreva uma mensagem." />
      <Botao
        rotulo="Abrir WhatsApp"
        Icone={iconeWhatsApp(!vazio && !!link)}
        aoTocar={abrirWhatsApp}
        desabilitado={vazio || !link}
        motivo={vazio ? 'Escreva uma mensagem.' : 'Sem telefone válido cadastrado.'}
      />
    </>
  );

  return (
    <Folha visivel={visivel} titulo={titulo} aoFechar={aoFechar} rodape={rodape}>
      <View style={estilos.corpo}>
        {layouts.length > 0 && layouts.length <= OPCOES_PARA_BUSCAR ? (
          <Escolha rotulo="Layout" opcoes={opcoes} valor={layoutId} aoMudar={selecionar} />
        ) : null}
        {layouts.length > OPCOES_PARA_BUSCAR ? (
          <EscolhaEmFolha rotulo="Layout" opcoes={opcoes} valor={layoutId} aoMudar={selecionar} rotuloDoValor="Escolher" />
        ) : null}
        <Campo rotulo="Mensagem" valor={texto} aoMudar={setTexto} linhas={6} maxLength={4096} />
        <PreviaBalaoWhatsApp textoRenderizado={texto} titulo="Prévia" />
        <Texto variante="pequeno">O app não envia sozinho: confira a mensagem e envie pelo WhatsApp.</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
});

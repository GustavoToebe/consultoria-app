import { StyleSheet, View } from 'react-native';

import { Switch } from '../../../components/ui/switch';
import { definir, RODAPE_MAXIMO, textoAceito, type ConfigPdf, type ValoresPdf } from '../../../dominio/configuracaoPdf';
import { redesPreenchidas } from '../../../dominio/redesSociais';
import { linkDoWhatsApp } from '../../../dominio/telefone';
import type { ContatoDoPdf } from '../../../pdf/secoes';
import { espaco } from '../../../tema/tokens';
import { CampoQueCresce } from '../../../ui/CampoQueCresce';
import { LinhaDeConfiguracao } from '../../../ui/LinhaDeConfiguracao';
import { LinkTexto } from '../../../ui/LinkTexto';
import { Linhas } from './Linhas';

/** O que se escreve em negrito nos textos dos PDFs, dito uma vez para os dois campos. */
export const ajudaDoTexto = (texto: string, maximo: number) => `Para negrito, escreva **assim**. ${texto.length} de ${maximo} caracteres.`;

/**
 * Rodapé de todos os documentos (D19): o texto da consultoria e o que sai embaixo dele. WhatsApp e redes são os da Marca; ligado
 * sem cadastro, a linha diz que não sai nada e onde cadastrar.
 */
export function OpcoesDoRodape({ config, valores, contato, aoMudar }: {
  config: ConfigPdf; valores: ValoresPdf; contato: ContatoDoPdf; aoMudar: (config: ConfigPdf) => void;
}) {
  const { rodape } = valores;
  const semWhatsapp = !linkDoWhatsApp(contato.whatsapp);
  const semRedes = redesPreenchidas(contato.redes).length === 0;
  const interruptor = (chave: 'emissao' | 'whatsapp' | 'redes', nome: string, descricao: string) => (
    <LinhaDeConfiguracao nome={nome} descricao={descricao} forma="interruptor">
      <Switch checked={rodape[chave]} onCheckedChange={(v) => aoMudar(definir(config, 'rodape', chave, v))} accessibilityLabel={`${nome} no rodapé`} />
    </LinhaDeConfiguracao>
  );
  return (
    <Linhas>
      <View style={estilos.campo}>
        <CampoQueCresce rotulo="Texto do rodapé" valor={rodape.texto} linhas={2} maximoDeLinhas={6} maxLength={RODAPE_MAXIMO}
          placeholder="Ex.: Atendimento de segunda a sexta." ajuda={ajudaDoTexto(rodape.texto, RODAPE_MAXIMO)}
          aoMudar={(t) => aoMudar(definir(config, 'rodape', 'texto', textoAceito(t, RODAPE_MAXIMO)))} />
      </View>
      {interruptor('whatsapp', 'WhatsApp', semWhatsapp ? 'Ainda sem número cadastrado: não sai no PDF.' : 'O número da consultoria, com link para a conversa.')}
      {interruptor('redes', 'Redes sociais', semRedes ? 'Ainda sem rede cadastrada: não sai no PDF.' : 'As redes cadastradas na Marca, com link.')}
      {interruptor('emissao', 'Data de emissão', 'O dia e a hora em que o PDF foi gerado.')}
      {semWhatsapp || semRedes ? (
        <LinkTexto href="/treinador/marca" texto={semWhatsapp && semRedes ? 'Cadastrar WhatsApp e redes na Marca' : semWhatsapp ? 'Cadastrar o WhatsApp na Marca' : 'Cadastrar as redes na Marca'} />
      ) : null}
    </Linhas>
  );
}

const estilos = StyleSheet.create({ campo: { paddingVertical: espaco(1.5) } });

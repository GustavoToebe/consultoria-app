import { FileText, FileUp, Images } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { DICA_DO_LOTE, FORMATOS_DA_IMPORTACAO, FORMATOS_DA_IMPORTACAO_COM_IMAGEM, LIMITES_DA_IMPORTACAO } from '../../dominio/importacaoAssistida';
import { MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { AreaDeEnvio, type ErroDoEnvio } from '../../ui/AreaDeEnvio';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/**
 * A `ui/AreaDeEnvio` das leituras (importação assistida e "Trazer pronto" dos editores): os formatos e limites delas, "Colar
 * texto", a galeria do celular e o teste grátis. `umSo` (22/12, "Trazer pronto"): um arquivo por vez, sem "Colar texto" (lá é a
 * outra aba).
 */
export function AreaDeSoltarArquivos({ aoEscolher, aoSoltar, aoColar, colando = false, enviando, ocupado, espera, comImagem = false, aviso, bloqueada = false, umSo, erros, aoGaleria }: {
  aoEscolher: () => void;
  /** Só no celular e com a leitura por imagem: abre a galeria, com várias de uma vez. */
  aoGaleria?: () => void;
  /** Só na web: os arquivos soltos sobre a área. */
  aoSoltar: (arquivos: File[]) => void;
  aoColar?: () => void;
  /** O campo do texto colado está aberto (o botão vira "Fechar o texto"). */
  colando?: boolean;
  /** Os arquivos estão subindo: o "Escolher arquivos" mostra o carregando. */
  enviando: boolean;
  /** Alguma ação em andamento: soltar não faz nada. */
  ocupado: boolean;
  /** O motivo do `ocupado`, quando não é o envio (a biblioteca carregando). */
  espera?: string | null;
  /** Leitura por imagem ligada (4.2): JPG e PNG entram na lista de formatos e a frase do PDF escaneado sai. */
  comImagem?: boolean;
  /** Embaixo dos formatos (o aviso de privacidade da leitura por imagem, 10/12). */
  aviso?: ReactNode;
  /** Teste grátis: os dois botões desabilitados e soltar não faz nada (quem usa mostra o aviso com o motivo). */
  bloqueada?: boolean;
  /** Um arquivo por vez: os formatos e o limite dele. */
  umSo?: { formatos: string; limite: string };
  erros?: readonly ErroDoEnvio[];
}) {
  const motivo = bloqueada ? MENSAGEM_FORA_DO_TESTE : espera ?? 'Aguarde a ação em andamento terminar.';
  return (
    <AreaDeEnvio testID="area-de-soltar" Icone={FileUp} varios={!umSo} oQue={umSo ? 'o arquivo' : 'os arquivos'} botao={umSo ? 'Escolher arquivo' : 'Escolher arquivos'}
      formatos={umSo?.formatos ?? (comImagem ? FORMATOS_DA_IMPORTACAO_COM_IMAGEM : FORMATOS_DA_IMPORTACAO)} limite={umSo?.limite ?? LIMITES_DA_IMPORTACAO}
      aoEscolher={aoEscolher} aoSoltar={aoSoltar} carregando={enviando} desabilitada={bloqueada || (ocupado && !enviando)} motivo={motivo} erros={erros}
      acoes={<>
        {aoGaleria ? <Botao rotulo="Escolher da galeria" tipo="secundario" Icone={Images} desabilitado={bloqueada || ocupado} motivo={motivo} aoTocar={aoGaleria} /> : null}
        {aoColar ? <Botao rotulo={colando ? 'Fechar o texto' : 'Colar texto'} tipo="secundario" Icone={FileText}
          desabilitado={bloqueada} motivo={bloqueada ? MENSAGEM_FORA_DO_TESTE : undefined} aoTocar={aoColar} /> : null}
      </>}>
      {aviso}
      {umSo ? null : <Texto variante="pequeno" style={estilos.centro}>{comImagem ? DICA_DO_LOTE : 'PDF escaneado, sem texto selecionável, é sinalizado na leitura.'}</Texto>}
    </AreaDeEnvio>
  );
}

const estilos = StyleSheet.create({ centro: { textAlign: 'center' } });

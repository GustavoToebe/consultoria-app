import { useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { CorDaTag, TagDaConsultoria, TagDeAluno } from '../../api/tipos';
import { contadorDoNome } from '../../dominio/listaDeTags';
import { MAXIMO_DO_NOME_DA_TAG, nomeDaCor, textoDeRenomear } from '../../dominio/tagsDeAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { Texto } from '../../ui/Texto';
import { SelosETagsDaLinha } from '../SelosETagsDaLinha';
import { CoresDaTag } from './CoresDaTag';

/** Erro de um campo do painel (o resto vai no alerta do topo). */
export interface ErroDoCampoDaTag { mensagem: string; noCampo?: 'nome' | 'cor' }

/** Uma seção do painel: o rótulo pequeno em cima e o conteúdo; 24 px entre as seções, 8 dentro. */
function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.secao}>
      <Texto variante="rotulo" cor={cores.texto} nivel={3}>{titulo}</Texto>
      {children}
    </View>
  );
}

/** "Como aparece": uma linha da lista de alunos com o chip (iniciais, nome de exemplo e a tag), só desenho. */
function ComoAparece({ tag }: { tag: TagDeAluno }) {
  const { cores } = useTema();
  return (
    <Secao titulo="Como aparece">
      <View accessible accessibilityLabel={`Na lista de alunos: ${tag.nome}, ${nomeDaCor(tag.cor)}`}
        style={[estilos.exemplo, { borderColor: cores.divisor, backgroundColor: cores.superficie }]}>
        <IniciaisDePerfil nome="Nome do aluno" tamanho={36} />
        <View style={estilos.exemploTextos}>
          <Texto variante="bloco" numberOfLines={1}>Nome do aluno</Texto>
          <SelosETagsDaLinha selos={[]} tags={[tag]} />
        </View>
      </View>
    </Secao>
  );
}

/**
 * O formulário do painel (15/12: o mesmo para "Nova tag" e "Editar tag"): Nome (0/30; Enter envia), "Cor da tag" (os atalhos
 * e "Personalizada"; nada grava antes de "Criar tag" ou "Salvar") e "Como aparece", que acompanha o nome, a cor e a cor em
 * edição no seletor livre. Na edição, a ajuda do nome diz em quantos alunos a mudança vale. Os botões vão no rodapé.
 * `espalhar`: o painel esticado à altura da lista (ao lado dela) reparte a sobra entre as três seções, para não deixar um
 * vão só entre a cor e o botão (15/12, "sem área vazia interna").
 */
export function CorpoDoFormularioDaTag({ campo, nome, cor, erro, tag, aoMudarNome, aoMudarCor, aoEnviar, espalhar = false }: {
  campo: RefObject<TextInput | null>; nome: string; cor: CorDaTag; erro: ErroDoCampoDaTag | null;
  /** A tag em edição; sem ela, é a tag nova. */
  tag?: TagDaConsultoria;
  aoMudarNome: (n: string) => void; aoMudarCor: (c: CorDaTag) => void; aoEnviar: () => void;
  espalhar?: boolean;
}) {
  const { cores } = useTema();
  const [previa, setPrevia] = useState<CorDaTag | null>(null);
  const nomeDaPrevia = nome.trim() || 'Nome da tag';
  return (
    <View style={[estilos.uma, espalhar && estilos.espalhada]}>
      <Campo ref={campo} rotulo="Nome" rotuloAcessivel={tag ? `Nome da tag ${tag.nome}` : 'Nome da nova tag'} valor={nome} maxLength={MAXIMO_DO_NOME_DA_TAG}
        autoCorrect={false} autoComplete="off" sufixo={contadorDoNome(nome, MAXIMO_DO_NOME_DA_TAG)} erro={erro?.noCampo === 'nome' ? erro.mensagem : null}
        ajuda={tag ? textoDeRenomear(tag) : undefined} submitBehavior="submit" returnKeyType="done" onSubmitEditing={aoEnviar} aoMudar={aoMudarNome} />
      <Secao titulo="Cor da tag">
        <CoresDaTag rotulo={tag ? `Cor da tag ${tag.nome}` : 'Cor da nova tag'} valor={cor} nomeDaTag={nomeDaPrevia} aoEscolher={aoMudarCor} aoPrever={setPrevia} />
        {erro?.noCampo === 'cor' ? <Texto variante="pequeno" cor={cores.perigo}>{erro.mensagem}</Texto> : null}
      </Secao>
      <ComoAparece tag={{ id: tag?.id ?? 'previa', nome: nomeDaPrevia, cor: previa ?? cor }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // O mesmo vão do corpo do `Cartao` entre as seções.
  uma: { gap: espaco(2) },
  espalhada: { flexGrow: 1, justifyContent: 'space-between' },
  secao: { gap: espaco(1) },
  exemplo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  exemploTextos: { flexShrink: 1, minWidth: 0, gap: espaco(0.5) },
});

import { Plus, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { IconeDaOferta, ItemDaOferta } from '../../../api/profissionais';
import { ICONES_DA_OFERTA, LETRAS_DA_OFERTA, LINHAS_DA_OFERTA } from '../../../dominio/paginaDoProfissional';
import { espaco } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Campo, MensagemDeErro } from '../../../ui/Campo';
import { EscolhaEmFolha } from '../../../ui/EscolhaEmFolha';
import { IconeBotao } from '../../../ui/IconeBotao';
import { Texto } from '../../../ui/Texto';
import { ComAvisoDeTelefone } from './ComAvisoDeTelefone';

/** "O que você recebe": até cinco linhas com ícone. Nada é sugerido nem preenchido; linha sem texto não aparece na página. */
export function OfertaDoPerfil({ itens, aoMudar, erro }: { itens: ItemDaOferta[]; aoMudar: (itens: ItemDaOferta[]) => void; erro?: string }) {
  const trocar = (indice: number, parte: Partial<ItemDaOferta>) => aoMudar(itens.map((item, i) => (i === indice ? { ...item, ...parte } : item)));
  return (
    <>
      <Texto variante="suave">{`O que o aluno leva ao contratar você, em até ${LINHAS_DA_OFERTA} linhas curtas.`}</Texto>
      {itens.map((item, i) => (
        <ComAvisoDeTelefone key={i} texto={item.texto}>
          <View role="group" aria-label={`Linha ${i + 1}`} style={estilos.linha}>
            <View style={estilos.icone}>
              <EscolhaEmFolha<IconeDaOferta> rotulo={`Ícone da linha ${i + 1}`} titulo="Escolha o ícone" valor={item.icone} opcoes={ICONES_DA_OFERTA}
                aoMudar={(icone) => trocar(i, { icone })} rotuloFora />
            </View>
            <View style={estilos.texto}>
              <Campo rotulo={`Linha ${i + 1}`} rotuloOculto rotuloAcessivel={`Texto da linha ${i + 1}`} valor={item.texto} maxLength={LETRAS_DA_OFERTA}
                placeholder={i === 0 ? 'Ex.: Treino novo todo mês' : undefined} aoMudar={(texto) => trocar(i, { texto })} />
            </View>
            <IconeBotao Icone={X} rotulo={`Tirar linha ${i + 1}`} aoTocar={() => aoMudar(itens.filter((_, j) => j !== i))} />
          </View>
        </ComAvisoDeTelefone>
      ))}
      {erro ? <MensagemDeErro erro={erro} /> : null}
      <Botao rotulo="Adicionar linha" tipo="acao" Icone={Plus} desabilitado={itens.length >= LINHAS_DA_OFERTA} motivo={`Até ${LINHAS_DA_OFERTA} linhas.`}
        aoTocar={() => aoMudar([...itens, { icone: 'TREINO', texto: '' }])} />
    </>
  );
}

const estilos = StyleSheet.create({
  // No celular o ícone fica em cima e o texto embaixo, com o X ao lado dele; com espaço, tudo numa linha.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  icone: { flexGrow: 1, flexShrink: 1, flexBasis: 170 },
  texto: { flexGrow: 3, flexShrink: 1, flexBasis: 220 },
});

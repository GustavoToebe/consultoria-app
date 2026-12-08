import { StyleSheet, View } from 'react-native';

import { TEXTOS_DAS_REGRAS } from '../../dominio/regrasDeAtencao';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { useDuasColunas } from '../configuracoes/comum';
import { SecaoDasRegras } from './GrupoDeRegras';

/**
 * Apoio de Configurações › Regras de atenção: o que a regra faz e o que não faz, e onde ligar o aviso no celular. Texto de
 * corpo (15) em cor suave, o mesmo tamanho do link (30/11: em 13 ficava pouco legível e menor que o "Aparência e
 * preferências" da mesma linha). Seção com o mesmo título das "Exceções por aluno" (08/12), ao lado de quem fica na última
 * linha da tela larga: o conteúdo num cartão sem título, que desce até a base da linha.
 */
export function ComoFunciona() {
  const { pode } = useSessao();
  const duas = useDuasColunas();
  // O aviso no celular só vai a quem lê as atualizações e os dados sensíveis (R8): o atalho só aparece para quem o vê.
  const comAviso = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  return (
    <SecaoDasRegras titulo={TEXTOS_DAS_REGRAS.comoFunciona}>
      <Cartao style={estilos.esticado}>
        <View role="list" style={estilos.itens}>
          {TEXTOS_DAS_REGRAS.itensDoComoFunciona.map((t) => (
            <View key={t} role="listitem" style={estilos.item}>
              <Texto cor="suave" aria-hidden>•</Texto>
              <Texto cor="suave" style={estilos.textoDoItem}>{t}</Texto>
            </View>
          ))}
        </View>
        {comAviso ? (
          // No PC, Aparência e preferências abre aqui mesmo, na coluna da direita de Configurações.
          <Texto cor="suave">Avisos no celular: <LinkTexto href={duas ? '/treinador/configuracoes/ajustes' : '/treinador/ajustes'} texto="Aparência e preferências" />.</Texto>
        ) : null}
      </Cartao>
    </SecaoDasRegras>
  );
}

const estilos = StyleSheet.create({
  esticado: { flexGrow: 1 },
  itens: { gap: espaco(1) },
  item: { flexDirection: 'row', gap: espaco(1), alignItems: 'flex-start' },
  textoDoItem: { flex: 1 },
});

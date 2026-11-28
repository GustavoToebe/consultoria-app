import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colunasDosCampos } from '../../dominio/arranjoDosContratos';
import { CAMPOS_DO_CONTRATO } from '../../dominio/contratos';
import { espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cartao } from '../../ui/Cartao';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

export const TITULO_DOS_CAMPOS = 'Campos que o app preenche';
const VAO = espaco(2);
const colunas = (largura: number) => colunasDosCampos(largura, VAO);

/**
 * "Campos que o app preenche" (linha de baixo de Configurações › Contratos, na largura toda): os campos do texto do modelo,
 * da lista real (`CAMPOS_DO_CONTRATO`, com paridade com `CamposDoContrato.java`), em grade auto-fill de células de no mínimo
 * 280 (`colunasDosCampos`); cada um com o nome em mono, a descrição e "Copiar" (o mesmo `expo-clipboard` + aviso do link do
 * responsável). O lembrete de revisar com o advogado fica no rodapé do cartão.
 */
export function CartaoCamposDoContrato() {
  const { avisar } = useAviso();
  const copiar = (codigo: string, rotulo: string) => {
    Clipboard.setStringAsync(`{${codigo}}`).then(
      () => avisar(`Campo ${rotulo} copiado.`, 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };
  return (
    <Cartao titulo={TITULO_DOS_CAMPOS}
      descricao="Use estes campos no texto do modelo. Ao gerar o contrato, o app troca cada um pelos dados do aluno e da contratação."
      rodape={<Texto>Revise o texto com o seu advogado antes de usar o modelo.</Texto>}>
      <View role="list" accessibilityLabel="Campos do contrato">
        <Grade gap={VAO} colunas={colunas}>
          {CAMPOS_DO_CONTRATO.map((c) => (
            <View key={c.codigo} role="listitem" style={estilos.campo}>
              <View style={estilos.textos}>
                <Texto selectable style={estilos.codigo}>{`{${c.codigo}}`}</Texto>
                <Texto variante="pequeno">{c.rotulo}</Texto>
              </View>
              <IconeBotao Icone={Copy} rotulo={`Copiar campo ${c.rotulo}`} aoTocar={() => copiar(c.codigo, c.rotulo)} />
            </View>
          ))}
        </Grade>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  campo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  codigo: { fontFamily: fontes.mono, fontSize: 14 },
});

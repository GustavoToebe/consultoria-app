import { Download, Image, Share2, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { pngDoPapel, previasDePapel, type ModeloDeLogo, type TelaDoPapel } from '../../api/posts';
import { PreviaDaArte } from '../../arte/PreviaDaArte';
import { baixarComparacao } from '../../fotos/baixarComparacao';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { useCarregar } from '../../ui/useCarregar';
import { GradeDeAmostras, OpcaoDeAmostra } from '../marca/GradeDeAmostras';
import { NOMES_DO_MODELO } from './FolhaDaLogo';
import { useMarcaDoPost } from './useMarcaDoPost';

const WEB = Platform.OS === 'web';
const TELAS: { valor: TelaDoPapel; rotulo: string }[] = [{ valor: 'COMPUTADOR', rotulo: 'Computador' }, { valor: 'CELULAR', rotulo: 'Celular' }];
const POR_LINHA = 3;
/** O anel de seleção em volta da prévia, dos dois lados. */
const ANEL = 8;
/** O de celular é alto: mais largo que isto, as duas linhas não cabem na folha. */
const LARGURA_MAXIMA_DO_CELULAR = 120;

/** O papel de parede parado nos cinco estilos, montado pelo servidor com a marca da consultoria. Começa no estilo dos posts. */
export function FolhaDoPapelDeParede({ aoFechar }: { aoFechar: () => void }) {
  const { estiloDosPosts, logoUrl, logoEscuraUrl } = useMarcaDoPost();
  const { avisar } = useAviso();
  const [modelo, setModelo] = useState<ModeloDeLogo>(estiloDosPosts && estiloDosPosts !== 'TEXTO' ? estiloDosPosts : 'MINIMALISTA');
  const [tela, setTela] = useState<TelaDoPapel>(WEB ? 'COMPUTADOR' : 'CELULAR');
  const previas = useCarregar('papeis-de-parede', previasDePapel);
  const [medida, setMedida] = useState(0);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const celula = Math.max(48, Math.floor((medida - (POR_LINHA - 1) * espaco(0.5) - 1) / POR_LINHA) - ANEL);
  const largura = tela === 'CELULAR' ? Math.min(celula, LARGURA_MAXIMA_DO_CELULAR) : celula;

  const baixar = async () => {
    setBaixando(true);
    setErro(null);
    try {
      await baixarComparacao(await pngDoPapel(modelo, tela), `papel-de-parede-${tela.toLowerCase()}.png`);
      if (WEB) avisar('Imagem baixada.', 'sucesso');
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setBaixando(false);
    }
  };

  return (
    <Folha visivel titulo="Papel de parede" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar}
      statusDoRodape={erro ? <Alerta tom="perigo" texto={erro} /> : undefined}
      rodape={<Botao rotulo={WEB ? 'Baixar imagem' : 'Compartilhar imagem'} Icone={WEB ? Download : Share2} carregando={baixando}
        desabilitado={!previas.dados} aoTocar={() => void baixar()} />}>
      <View style={estilos.corpo} onLayout={(e) => setMedida(e.nativeEvent.layout.width)}>
        <Escolha<TelaDoPapel> chips descricao="Aparelho do papel de parede" valor={tela} opcoes={TELAS} aoMudar={(v) => { setTela(v); setErro(null); }} />
        {previas.erro ? <MensagemErro texto={textoDoErro(previas.erro)} erro={previas.erro} tentarDeNovo={previas.recarregar} /> : null}
        {!previas.dados && previas.carregando ? <Esqueleto texto="Desenhando os papéis de parede" /> : null}
        {medida > 0 && previas.dados ? (
          <GradeDeAmostras rotulo="Estilo do papel de parede" minimo={48} maximo={POR_LINHA} colunas={POR_LINHA}>
            {previas.dados.filter((p) => p.formato === tela).map(({ modelo: valor, arte, logoEscura }) => (
              <OpcaoDeAmostra key={valor} nome={NOMES_DO_MODELO[valor]} selecionada={modelo === valor} largura={largura}
                altura={Math.round((largura * arte.altura) / arte.largura)} raio={8} aoEscolher={() => { setModelo(valor); setErro(null); }}>
                <View aria-hidden importantForAccessibility="no-hide-descendants">
                  <PreviaDaArte arte={arte} largura={largura} nome={NOMES_DO_MODELO[valor]} logoUrl={(logoEscura ? logoEscuraUrl : logoUrl) ?? null} foto={() => null} />
                </View>
              </OpcaoDeAmostra>
            ))}
          </GradeDeAmostras>
        ) : null}
        <ListaComIcones itens={[
          { icone: Image, nome: 'Vem em PNG', texto: 'No tamanho do computador ou do celular.' },
          { icone: Sparkles, nome: 'Não gasta créditos', texto: 'Sai na sua cor, com a sua logo quando você já tem uma.' },
        ]} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
});

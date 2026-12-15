import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import type { Marca } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { CLARO, espaco, ESCURO, RAIO } from '../../tema/tokens';
import { MarcaTitulo } from '../../ui/MarcaTitulo';
import { Texto } from '../../ui/Texto';

/** O tamanho em que a logo aparece no app (a `MarcaTitulo` média: topo das telas e menu). */
const LOGO = { largura: 160, altura: 64 } as const;

/**
 * Prévia da logo na Marca (15/12): dois quadros lado a lado, fundo do tema escuro e do claro, com a logo centrada no tamanho
 * em que aparece no app (sem esticar). Sem logo, o nome da consultoria na fonte escolhida, como o aluno vê. Na web os dois
 * quadros aceitam soltar um arquivo (`aoSoltarArquivo`); quem usa confere formato e tamanho, como na galeria.
 */
export function LogoNosFundos({ marca, aoSoltarArquivo }: { marca: Marca; aoSoltarArquivo?: (arquivo: File) => void }) {
  const { cores } = useTema();
  const area = useRef<View>(null);
  const [soltando, setSoltando] = useState(false);
  const soltarRef = useRef(aoSoltarArquivo);
  useEffect(() => { soltarRef.current = aoSoltarArquivo; });
  const aceita = Platform.OS === 'web' && !!aoSoltarArquivo;

  // O react-native-web não repassa os eventos de arrastar arquivo: vão direto no elemento (o mesmo da `ui/AreaDeFoto`).
  useEffect(() => {
    const no = area.current as unknown as HTMLElement | null;
    if (!aceita || !no?.addEventListener) return undefined;
    const sobre = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setSoltando(true); } };
    const saiu = () => setSoltando(false);
    const soltou = (e: DragEvent) => {
      e.preventDefault();
      setSoltando(false);
      const arquivo = e.dataTransfer?.files?.[0];
      if (arquivo) soltarRef.current?.(arquivo);
    };
    no.addEventListener('dragover', sobre);
    no.addEventListener('dragleave', saiu);
    no.addEventListener('drop', soltou);
    return () => { no.removeEventListener('dragover', sobre); no.removeEventListener('dragleave', saiu); no.removeEventListener('drop', soltou); };
  }, [aceita]);

  return (
    <View ref={area} collapsable={false} testID="logo-nos-fundos" style={[estilos.par, soltando ? { borderColor: cores.acao, backgroundColor: cores.acaoSuave } : null]}>
      {([['Fundo escuro', ESCURO], ['Fundo claro', CLARO]] as const).map(([nome, tema]) => (
        <View key={nome} testID={nome === 'Fundo escuro' ? 'logo-fundo-escuro' : 'logo-fundo-claro'}
          accessibilityRole="image" accessibilityLabel={`${marca.logoUrl ? 'Logo' : 'Nome'} da consultoria no ${nome.toLowerCase()}`}
          style={[estilos.quadro, { backgroundColor: tema.fundo, borderColor: tema.borda }]}>
          {marca.logoUrl ? (
            <Image source={{ uri: urlDaApi(marca.logoUrl) }} style={estilos.logo} contentFit="contain" contentPosition="center" />
          ) : (
            <View aria-hidden style={estilos.nome}><MarcaTitulo marca={marca} fundo={tema.fundo} /></View>
          )}
          <Texto aria-hidden variante="pequeno" style={{ color: tema.textoSuave }}>{nome}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Borda transparente que acende ao arrastar um arquivo por cima (o destino de soltar).
  par: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), borderWidth: 2, borderColor: 'transparent', borderStyle: 'dashed', borderRadius: RAIO, margin: -2 },
  quadro: { flexGrow: 1, flexBasis: 200, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: espaco(1), minHeight: LOGO.altura + espaco(6), padding: espaco(2), borderWidth: 1, borderRadius: RAIO },
  logo: { width: LOGO.largura, height: LOGO.altura },
  nome: { maxWidth: '100%', alignItems: 'center' },
});

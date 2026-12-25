// Um peso de cada, pelo caminho do peso (o import pela raiz do pacote levaria todos os pesos para o bundle).
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { Bangers_400Regular } from '@expo-google-fonts/bangers/400Regular';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { BlackOpsOne_400Regular } from '@expo-google-fonts/black-ops-one/400Regular';
import { Graduate_400Regular } from '@expo-google-fonts/graduate/400Regular';
import { MetalMania_400Regular } from '@expo-google-fonts/metal-mania/400Regular';
import { Orbitron_800ExtraBold } from '@expo-google-fonts/orbitron/800ExtraBold';
import { Oswald_700Bold } from '@expo-google-fonts/oswald/700Bold';
import { PermanentMarker_400Regular } from '@expo-google-fonts/permanent-marker/400Regular';
import { PlayfairDisplay_500Medium } from '@expo-google-fonts/playfair-display/500Medium';
import { PlayfairDisplay_900Black } from '@expo-google-fonts/playfair-display/900Black';
import { Righteous_400Regular } from '@expo-google-fonts/righteous/400Regular';
import { RussoOne_400Regular } from '@expo-google-fonts/russo-one/400Regular';
import { SairaExtraCondensed_700Bold } from '@expo-google-fonts/saira-extra-condensed/700Bold';
import { UnifrakturMaguntia_400Regular } from '@expo-google-fonts/unifrakturmaguntia/400Regular';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';

import { fontes } from './tokens';

/**
 * As 15 fontes de estilo do nome da marca, pela família (a de `fontes`). Saíram do boot (14/12): o `useFonts` da raiz
 * espera só a Geist e a Geist Mono; cada uma destas é baixada (web) ou registrada (nativo) só quando um nome de marca
 * nela aparece na tela (a marca da sessão, a de uma página pública ou as 16 opções da Marca). A última é só dos posts.
 */
export const FAMILIA_SERIFADA = 'PlayfairDisplay_500Medium';
const ARQUIVOS: Record<string, Font.FontSource> = {
  [fontes.metal]: MetalMania_400Regular,
  [fontes.esportiva]: BebasNeue_400Regular,
  [fontes.condensada]: Oswald_700Bold,
  [fontes.bloco]: Anton_400Regular,
  [fontes.impacto]: ArchivoBlack_400Regular,
  [fontes.velocidade]: SairaExtraCondensed_700Bold,
  [fontes.tecnica]: RussoOne_400Regular,
  [fontes.militar]: BlackOpsOne_400Regular,
  [fontes.gotica]: UnifrakturMaguntia_400Regular,
  [fontes.pincel]: PermanentMarker_400Regular,
  [fontes.universitaria]: Graduate_400Regular,
  [fontes.elegante]: PlayfairDisplay_900Black,
  [fontes.arredondada]: Righteous_400Regular,
  [fontes.futurista]: Orbitron_800ExtraBold,
  [fontes.quadrinhos]: Bangers_400Regular,
  [FAMILIA_SERIFADA]: PlayfairDisplay_500Medium,
};

/** Fonte de estilo ainda não carregada (a Geist e famílias fora da lista contam como prontas). */
function pendente(familia: string | undefined): familia is string {
  return familia !== undefined && familia in ARQUIVOS && !Font.isLoaded(familia);
}

/** Carrega uma fonte de estilo (o `loadAsync` já junta pedidos repetidos da mesma família). Falha não derruba nada. */
export function carregarFamilia(familia: string | undefined): Promise<void> {
  if (!pendente(familia)) return Promise.resolve();
  return Font.loadAsync({ [familia]: ARQUIVOS[familia] }).catch(() => undefined);
}

/**
 * A família para pôr no `fontFamily`: a pedida quando já está carregada; enquanto carrega (ou se falhar), a Geist em
 * negrito, que o boot já carregou. Assim o nome nunca aparece na fonte padrão do navegador nem numa família que o
 * nativo não conhece: aparece na Geist e troca ao carregar.
 */
export function useFamiliaCarregada(familia: string | undefined): string | undefined {
  // A família que chegou fica no estado: o React Compiler guarda `pendente(familia)` pela `familia` (o expo-font é estado de
  // fora do React) e, só com um contador, nunca a reavaliava; os cartões da Marca e o nome no menu ficavam na Geist.
  const [carregada, setCarregada] = useState<string | undefined>(undefined);
  const falta = pendente(familia) && carregada !== familia;
  useEffect(() => {
    if (!falta) return;
    let ativo = true;
    void carregarFamilia(familia).then(() => {
      if (ativo && !pendente(familia)) setCarregada(familia);
    });
    return () => {
      ativo = false;
    };
  }, [familia, falta]);
  return falta ? fontes.negrito : familia;
}

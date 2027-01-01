import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import type { FontSource } from 'expo-font';

import type { Alfabeto } from '../../../dominio/letreiro';
import type { Familia } from './letra';

/**
 * As imagens e as fontes dos seis estilos. Aqui só há o endereço de cada arquivo: nada é baixado até a tela pedir um estilo
 * (`carregarEstilo`). Os webp são os do pacote de 31/12; as fontes são OFL, com a licença ao lado.
 */
export const ARTES = {
  'fundos/acido-preto-feed': require('../../../../assets/estilos/fundos/acido-preto-feed.webp') as number,
  'fundos/acido-preto-stories': require('../../../../assets/estilos/fundos/acido-preto-stories.webp') as number,
  'fundos/acido-verde-feed': require('../../../../assets/estilos/fundos/acido-verde-feed.webp') as number,
  'fundos/acido-verde-stories': require('../../../../assets/estilos/fundos/acido-verde-stories.webp') as number,
  'fundos/cibersigilismo-cheio-feed': require('../../../../assets/estilos/fundos/cibersigilismo-cheio-feed.webp') as number,
  'fundos/cibersigilismo-cheio-stories': require('../../../../assets/estilos/fundos/cibersigilismo-cheio-stories.webp') as number,
  'fundos/cibersigilismo-emblema-feed': require('../../../../assets/estilos/fundos/cibersigilismo-emblema-feed.webp') as number,
  'fundos/cibersigilismo-emblema-stories': require('../../../../assets/estilos/fundos/cibersigilismo-emblema-stories.webp') as number,
  'fundos/death-metal-cheio-feed': require('../../../../assets/estilos/fundos/death-metal-cheio-feed.webp') as number,
  'fundos/death-metal-cheio-stories': require('../../../../assets/estilos/fundos/death-metal-cheio-stories.webp') as number,
  'fundos/death-metal-emblema-feed': require('../../../../assets/estilos/fundos/death-metal-emblema-feed.webp') as number,
  'fundos/death-metal-emblema-stories': require('../../../../assets/estilos/fundos/death-metal-emblema-stories.webp') as number,
  'fundos/fofo-sombrio-feed': require('../../../../assets/estilos/fundos/fofo-sombrio-feed.webp') as number,
  'fundos/fofo-sombrio-stories': require('../../../../assets/estilos/fundos/fofo-sombrio-stories.webp') as number,
  'fundos/neo-tribal-cheio-feed': require('../../../../assets/estilos/fundos/neo-tribal-cheio-feed.webp') as number,
  'fundos/neo-tribal-cheio-stories': require('../../../../assets/estilos/fundos/neo-tribal-cheio-stories.webp') as number,
  'fundos/neo-tribal-emblema-feed': require('../../../../assets/estilos/fundos/neo-tribal-emblema-feed.webp') as number,
  'fundos/neo-tribal-emblema-stories': require('../../../../assets/estilos/fundos/neo-tribal-emblema-stories.webp') as number,
  'fundos/neon-retro-feed': require('../../../../assets/estilos/fundos/neon-retro-feed.webp') as number,
  'fundos/neon-retro-stories': require('../../../../assets/estilos/fundos/neon-retro-stories.webp') as number,
  'molduras/acido-preto-feed': require('../../../../assets/estilos/molduras/acido-preto-feed.webp') as number,
  'molduras/acido-preto-stories': require('../../../../assets/estilos/molduras/acido-preto-stories.webp') as number,
  'molduras/acido-verde-feed': require('../../../../assets/estilos/molduras/acido-verde-feed.webp') as number,
  'molduras/acido-verde-stories': require('../../../../assets/estilos/molduras/acido-verde-stories.webp') as number,
  'molduras/cibersigilismo-feed': require('../../../../assets/estilos/molduras/cibersigilismo-feed.webp') as number,
  'molduras/cibersigilismo-lista-feed': require('../../../../assets/estilos/molduras/cibersigilismo-lista-feed.webp') as number,
  'molduras/cibersigilismo-lista-stories': require('../../../../assets/estilos/molduras/cibersigilismo-lista-stories.webp') as number,
  'molduras/cibersigilismo-stories': require('../../../../assets/estilos/molduras/cibersigilismo-stories.webp') as number,
  'molduras/death-metal-feed': require('../../../../assets/estilos/molduras/death-metal-feed.webp') as number,
  'molduras/death-metal-stories': require('../../../../assets/estilos/molduras/death-metal-stories.webp') as number,
  'molduras/fofo-sombrio-feed': require('../../../../assets/estilos/molduras/fofo-sombrio-feed.webp') as number,
  'molduras/fofo-sombrio-stories': require('../../../../assets/estilos/molduras/fofo-sombrio-stories.webp') as number,
  'molduras/neo-tribal-feed': require('../../../../assets/estilos/molduras/neo-tribal-feed.webp') as number,
  'molduras/neo-tribal-lista-feed': require('../../../../assets/estilos/molduras/neo-tribal-lista-feed.webp') as number,
  'molduras/neo-tribal-lista-stories': require('../../../../assets/estilos/molduras/neo-tribal-lista-stories.webp') as number,
  'molduras/neo-tribal-stories': require('../../../../assets/estilos/molduras/neo-tribal-stories.webp') as number,
  'molduras/neon-retro-feed': require('../../../../assets/estilos/molduras/neon-retro-feed.webp') as number,
  'molduras/neon-retro-stories': require('../../../../assets/estilos/molduras/neon-retro-stories.webp') as number,
};
export type NomeDaArte = keyof typeof ARTES;

export const FONTES: Record<Familia, FontSource> = {
  CinzelRegular: require('../../../../assets/estilos/fontes/cinzel-400.ttf') as number,
  CinzelSemi: require('../../../../assets/estilos/fontes/cinzel-600.ttf') as number,
  NewRocker: require('../../../../assets/estilos/fontes/new-rocker-400.ttf') as number,
  VT323: require('../../../../assets/estilos/fontes/vt323-400.ttf') as number,
  PlayfairItalica: require('../../../../assets/estilos/fontes/playfair-display-900-italic.ttf') as number,
  DynaPuff: require('../../../../assets/estilos/fontes/dynapuff-700.ttf') as number,
  BagelFatOne: require('../../../../assets/estilos/fontes/bagel-fat-one-400.ttf') as number,
  SpaceMono: require('../../../../assets/estilos/fontes/space-mono-700.ttf') as number,
  Unbounded: require('../../../../assets/estilos/fontes/unbounded-900.ttf') as number,
  Geist_600SemiBold,
};

/** O que um `SvgImagem` recebe: o módulo do arquivo no celular, um `data:` na web. */
export type Imagem = number | string;
export interface EstiloCarregado { imagens: Partial<Record<NomeDaArte, Imagem>>; letras: Alfabeto | null }
export interface PedidoDoEstilo { artes: readonly NomeDaArte[]; familias: readonly Familia[]; letras: boolean }

/** Os letreiros do Neo-tribal e do Death metal (360 KB): só quando um deles é escolhido. */
export const lerLetras = async (): Promise<Alfabeto> => (await import('./letras.json')).default as Alfabeto;

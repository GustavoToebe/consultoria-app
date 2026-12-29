import type { LucideIcon } from 'lucide-react-native';

import { Badge } from '../components/ui/badge';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Texto } from './Texto';

export type TipoSelo = 'sucesso' | 'atencao' | 'perigo' | 'informacao' | 'neutro';

const FUNDO_DO_SELO = { sucesso: 'sucessoSuave', atencao: 'atencaoSuave', perigo: 'perigoSuave', informacao: 'informacaoSuave' } as const;

/**
 * Situação sempre com texto, nunca na cor da marca (11/11, guia pág. 4). O estado normal (`neutro`: em dia, inativo,
 * encerrado, código "3× WS") não ganha selo colorido: é só o texto secundário. O que pede ação ou confirma (`atencao`,
 * `perigo`, `sucesso`) e o que está acontecendo agora, sem juízo (`informacao`, 4.5), viram pílula com o ponto e o texto na cor da situação sobre o fundo `*Suave` dela (≥ 4,5:1 e ponto
 * ≥ 3:1, `tema/tokens.test.ts`; fundo opaco, então vale sobre qualquer faixa). Com `Icone`, o ícone ocupa o lugar do ponto.
 * `ponto` no neutro: o mesmo texto secundário sem pílula com o "●" em `textoSuave` (≥ 4,5:1 sobre qualquer superfície),
 * para separar dois estados neutros de mesmo texto (acesso desativado × nunca teve acesso, 26/11); nos outros tipos o ponto já existe.
 *
 * `pilula`: o neutro também vira pílula (superfície elevada com contorno), para o chip do cabeçalho do item da agenda
 * ("Agendado" solto parecia texto perdido); `corDoIcone` pinta só o ícone (o texto fica na cor do chip).
 *
 * `categoria` (tipo de série, divisão, refeição: `useTema().identificacao[chave]`) é a terceira família: pílula escura
 * tingida com o texto na cor da categoria, sem ponto (guia pág. 17); vale mais que o `tipo`.
 *
 * `corpo` (10/12, cabeçalho dos editores): o mesmo selo no texto do corpo (15 px) e com 28 px de altura, para ficar na linha
 * do título ou ao lado dos botões sem parecer uma legenda perdida.
 *
 * `naAlturaDoBotao` (11/12, cabeçalho da "Prescrição no envio"): 32 px de altura, a do desenho do `Botao pequeno`, para
 * os dois ficarem lado a lado com a mesma altura.
 *
 * `forte` (11/12, o selo de recordes da lista de treinos concluídos): o texto em semi-negrito, para o selo que mais importa
 * na linha se destacar dos outros sem mudar de tamanho.
 */
export function Selo({ texto, tipo = 'neutro', categoria, larguraMinima, Icone, ponto, pilula, corDoIcone, corpo, naAlturaDoBotao, forte }: {
  texto: string; tipo?: TipoSelo; categoria?: { cor: string; fundo: string }; larguraMinima?: number; Icone?: LucideIcon; ponto?: boolean;
  pilula?: boolean; corDoIcone?: string; corpo?: boolean; naAlturaDoBotao?: boolean; forte?: boolean;
}) {
  const { cores } = useTema();
  const normal = tipo === 'neutro' && !categoria && !pilula;
  const cor = categoria ? categoria.cor : normal ? cores.textoSuave : cores[tipo];
  const neutroEmPilula = tipo === 'neutro' && !categoria && !!pilula;
  const fundo = categoria ? categoria.fundo : normal ? 'transparent' : neutroEmPilula ? cores.superficie3 : cores[FUNDO_DO_SELO[tipo as Exclude<TipoSelo, 'neutro'>]];
  return (
    <Badge variant="outline"
      accessibilityRole="text"
      style={[
        estilos.selo,
        larguraMinima ? { minWidth: larguraMinima, justifyContent: 'center' } : null,
        corpo ? estilos.seloCorpo : null,
        naAlturaDoBotao ? estilos.naAlturaDoBotao : null,
        normal ? estilos.semPilula : { borderColor: neutroEmPilula ? cores.borda : 'transparent', backgroundColor: fundo },
      ]}>
      {Icone ? <Icone size={corpo ? 16 : 12} color={corDoIcone ?? cor} strokeWidth={corpo ? 2 : 2.5} aria-hidden />
        : (normal && !ponto) || categoria ? null : <View aria-hidden style={[estilos.ponto, corpo ? estilos.pontoCorpo : null, { backgroundColor: cor }]} />}
      <Texto style={[estilos.texto, corpo ? estilos.textoCorpo : null, forte ? estilos.textoForte : null, { color: cor }]}>{texto}</Texto>
    </Badge>
  );
}

const estilos = StyleSheet.create({
  selo: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: espaco(1),
    paddingVertical: 1,
  },
  // Sem pílula, sem raio: o raio de 999 com o overflow do Badge cortava o início das linhas quando o texto quebra.
  semPilula: { borderColor: 'transparent', backgroundColor: 'transparent', paddingHorizontal: 0, borderRadius: 0 },
  ponto: { width: 6, height: 6, borderRadius: 3 },
  texto: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16 },
  naAlturaDoBotao: { minHeight: 32 },
  seloCorpo: { minHeight: 28, gap: espaco(0.75), paddingHorizontal: espaco(1.25), paddingVertical: 2 },
  pontoCorpo: { width: 8, height: 8, borderRadius: 4 },
  textoCorpo: { fontSize: 15, lineHeight: 20 },
  textoForte: { fontFamily: fontes.semi },
});

import { Keyboard, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../tema/tokens';
import { Campo } from '../ui/Campo';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';
import {
  CATALOGO_DE_ATALHOS,
  ehMacOS,
  formatarAtalho,
  ORDEM_CATEGORIAS_ATALHO,
  partesDoAtalho,
  ROTULOS_CATEGORIA_ATALHO,
  type CategoriaDeAtalho,
  type DefinicaoDeAtalho,
} from './atalhos';

export interface PainelDeAtalhosProps {
  visivel: boolean;
  aoFechar: () => void;
  /** Sobrescreve detecção de macOS (útil em prévia ou testes). */
  mac?: boolean;
}

function normalizarBusca(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function TeclaBadge({ rotulo }: { rotulo: string }) {
  const { cores } = useTema();
  const estiloWeb = Platform.OS === 'web' ? ({ userSelect: 'none' } as Record<string, unknown>) : undefined;

  return (
    <View
      style={[
        estilos.tecla,
        {
          backgroundColor: cores.superficie2,
          borderColor: cores.borda,
          borderBottomColor: cores.bordaCampo,
        },
        estiloWeb,
      ]}
    >
      <Texto style={[estilos.teclaTexto, { color: cores.texto }]}>{rotulo}</Texto>
    </View>
  );
}

function LinhaDeAtalho({
  atalho,
  mac,
  ultimo,
}: {
  atalho: DefinicaoDeAtalho;
  mac: boolean;
  ultimo: boolean;
}) {
  const { cores } = useTema();
  const partes = partesDoAtalho(atalho, mac);
  const textoAtalho = formatarAtalho(atalho, mac);

  return (
    <View
      accessibilityLabel={`${atalho.rotulo}: ${textoAtalho}. ${atalho.descricao}`}
      style={[
        estilos.linha,
        !ultimo && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: cores.divisor },
      ]}
    >
      <View style={estilos.linhaTexto}>
        <Texto variante="corpo" style={estilos.rotuloAtalho}>
          {atalho.rotulo}
        </Texto>
        <Texto variante="pequeno" cor="suave">
          {atalho.descricao}
        </Texto>
      </View>

      <View style={estilos.grupoTeclas} accessibilityElementsHidden>
        {partes.map((parte, indice) => (
          <View key={`${atalho.id}-${parte}-${indice}`} style={estilos.parTecla}>
            {!mac && indice > 0 ? (
              <Texto variante="pequeno" cor="suave" style={estilos.separadorMais}>
                +
              </Texto>
            ) : null}
            <TeclaBadge rotulo={parte} />
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Painel modal pesquisável com todos os atalhos de teclado do Overtraining Desktop,
 * agrupados por categoria (Geral, Navegação, Editores e Janelas).
 */
export function PainelDeAtalhos({ visivel, aoFechar, mac }: PainelDeAtalhosProps) {
  const { cores, bordas } = useTema();
  const [busca, setBusca] = useState('');
  const usarMac = mac ?? ehMacOS();

  useTeclado(visivel, (evento) => {
    if (evento.key === 'Escape') {
      aoFechar();
      return true;
    }
    return undefined;
  });

  const grupos = useMemo(() => {
    const termo = normalizarBusca(busca);
    const filtrados = CATALOGO_DE_ATALHOS.filter((item) => {
      if (!termo) return true;
      const alvo = normalizarBusca(
        `${item.rotulo} ${item.descricao} ${ROTULOS_CATEGORIA_ATALHO[item.categoria]} ${formatarAtalho(item, usarMac)}`,
      );
      return alvo.includes(termo);
    });

    const porCategoria = new Map<CategoriaDeAtalho, DefinicaoDeAtalho[]>();
    for (const categoria of ORDEM_CATEGORIAS_ATALHO) {
      porCategoria.set(categoria, []);
    }
    for (const item of filtrados) {
      porCategoria.get(item.categoria)?.push(item);
    }

    return ORDEM_CATEGORIAS_ATALHO.map((categoria) => ({
      categoria,
      titulo: ROTULOS_CATEGORIA_ATALHO[categoria],
      itens: porCategoria.get(categoria) ?? [],
    })).filter((grupo) => grupo.itens.length > 0);
  }, [busca, usarMac]);

  const fechar = () => {
    setBusca('');
    aoFechar();
  };

  return (
    <Folha
      visivel={visivel}
      titulo="Atalhos de teclado"
      aoFechar={fechar}
      largura={LARGURA_FOLHA_LARGA}
    >
      <View style={estilos.container}>
        <View style={estilos.barraBusca}>
          <Campo
            rotulo="Buscar atalho"
            rotuloOculto
            rotuloAcessivel="Buscar atalho de teclado"
            valor={busca}
            aoMudar={setBusca}
            placeholder="Filtrar por ação, categoria ou tecla..."
            autoFocus={Platform.OS === 'web'}
            returnKeyType="search"
            testID="painel-atalhos-busca"
          />
        </View>

        {grupos.length === 0 ? (
          <View
            style={[
              estilos.vazio,
              {
                backgroundColor: cores.superficie2,
                borderColor: cores.divisor,
                borderWidth: bordas.bloco,
              },
            ]}
          >
            <Search size={20} color={cores.textoSuave} strokeWidth={1.8} />
            <Texto variante="corpo" style={estilos.vazioTitulo}>
              Nenhum atalho encontrado
            </Texto>
            <Texto variante="pequeno" cor="suave" style={estilos.vazioDescricao}>
              Tente buscar por palavras como &ldquo;salvar&rdquo;, &ldquo;janela&rdquo;, &ldquo;busca&rdquo; ou &ldquo;agenda&rdquo;.
            </Texto>
          </View>
        ) : (
          <View style={estilos.listaGrupos}>
            {grupos.map((grupo) => (
              <View key={grupo.categoria} style={estilos.grupo}>
                <Texto
                  variante="secao"
                  nivel={3}
                  style={[estilos.tituloGrupo, { color: cores.textoSuave }]}
                >
                  {grupo.titulo}
                </Texto>
                <View
                  style={[
                    estilos.cartaoGrupo,
                    {
                      backgroundColor: cores.superficie,
                      borderColor: cores.divisor,
                      borderWidth: bordas.bloco,
                    },
                  ]}
                >
                  {grupo.itens.map((item, idx) => (
                    <LinhaDeAtalho
                      key={item.id}
                      atalho={item}
                      mac={usarMac}
                      ultimo={idx === grupo.itens.length - 1}
                    />
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        <View
          style={[
            estilos.rodapeInfo,
            { borderTopColor: cores.divisor },
          ]}
        >
          <Keyboard size={14} color={cores.textoSuave} strokeWidth={1.8} />
          <Texto variante="pequeno" cor="suave">
            {usarMac
              ? 'Exibindo combinações para macOS. Pressione Esc para fechar.'
              : 'Exibindo combinações para Windows e Linux. Pressione Esc para fechar.'}
          </Texto>
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  container: {
    gap: espaco(2.5),
  },
  barraBusca: {
    marginBottom: espaco(0.5),
  },
  listaGrupos: {
    gap: espaco(2.5),
  },
  grupo: {
    gap: espaco(1),
  },
  tituloGrupo: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontSize: 11,
    fontFamily: fontes.semi,
    paddingHorizontal: espaco(0.5),
  },
  cartaoGrupo: {
    borderRadius: RAIO_CONTROLE,
    overflow: 'hidden',
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaco(2),
    paddingVertical: espaco(1.25),
    paddingHorizontal: espaco(1.75),
  },
  linhaTexto: {
    flex: 1,
    gap: 2,
  },
  rotuloAtalho: {
    fontFamily: fontes.medio,
  },
  grupoTeclas: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  parTecla: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  separadorMais: {
    marginHorizontal: 3,
    fontFamily: fontes.mono,
    fontSize: 11,
  },
  tecla: {
    minWidth: 26,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderBottomWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teclaTexto: {
    fontFamily: fontes.monoSemi,
    fontSize: 11,
    lineHeight: 14,
  },
  vazio: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: espaco(4),
    paddingHorizontal: espaco(2),
    borderRadius: RAIO_CONTROLE,
    gap: espaco(1),
  },
  vazioTitulo: {
    fontFamily: fontes.semi,
  },
  vazioDescricao: {
    textAlign: 'center',
  },
  rodapeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingTop: espaco(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

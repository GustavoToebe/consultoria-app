import { StyleSheet, View } from 'react-native';

import type { AutorDoPost, CoresDoPost, DocumentoDoPost } from '../../api/posts';
import { FORMATOS_DA_ARTE } from '../../dominio/arte';
import {
  comContrasteCorrigido, CONTRASTE_MINIMO, contrasteBaixo, contrasteDoPost, LETRAS, mesmasCores, NOMES_DO_FORMATO, paletasDoPost, PROPORCAO_DO_FORMATO, TAMANHOS_DA_MARCA, type MarcaDoPost,
} from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { GradeDeAmostras, OpcaoDeAmostra } from '../marca/GradeDeAmostras';
import type { EnvioDaImagem } from './AbaDaPagina';
import { CorDaPeca } from './CorDaPeca';
import { EscolhaDoEstilo } from './EscolhaDoEstilo';
import { PreviaDaPagina } from './PreviaDaPagina';
import { QuemAssina } from './QuemAssina';

const AMOSTRA = { largura: 72, altura: 44 };
const PECAS: { cor: keyof CoresDoPost; nome: string }[] = [{ cor: 'fundo', nome: 'Do fundo' }, { cor: 'texto', nome: 'Do texto' }, { cor: 'destaque', nome: 'De destaque' }];

/** O que vale para o post inteiro. A marca parte da consultoria, e cada post pode mudar a sua. */
export function AbaDaAparencia({ documento, indice, marca, envio, baixar, aoMudar, aoMudarAutor, aoEscolherFoto, aoSoltarFoto }: {
  documento: DocumentoDoPost;
  /** A página aberta: é ela na prévia do seletor de cor. */
  indice: number;
  marca: MarcaDoPost;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Partial<DocumentoDoPost>) => void;
  /** Quem assina, só no "Post de texto". */
  envio: EnvioDaImagem;
  aoMudarAutor: (mudanca: Partial<AutorDoPost>) => void;
  aoEscolherFoto: () => void;
  aoSoltarFoto?: (arquivo: File) => void;
}) {
  const { cores: tema } = useTema();
  const { cores } = documento;
  const comLogo = !!(marca.logoUrl || marca.logoEscuraUrl);
  // No Neon o fundo e o texto são do estilo: só o destaque (o brilho) se escolhe.
  const neon = documento.estilo === 'NEON';
  const corDaMarca = paletasDoPost(marca.corPrimaria)[0].cores.destaque;
  return (
    <View style={estilos.bloco}>
      <EscolhaDoEstilo documento={documento} indice={indice} marca={marca} baixar={baixar} aoMudar={aoMudar} />
      {documento.estilo === 'TEXTO' ? <QuemAssina documento={documento} marca={marca} envio={envio} baixar={baixar} aoMudar={aoMudarAutor} aoEscolherFoto={aoEscolherFoto} aoSoltarFoto={aoSoltarFoto} /> : null}
      <Escolha rotulo="Formato" distribuida="larguraToda" valor={documento.formato} aoMudar={(formato) => aoMudar({ formato })}
        opcoes={FORMATOS_DA_ARTE.map((f) => ({ valor: f, rotulo: `${NOMES_DO_FORMATO[f]} ${PROPORCAO_DO_FORMATO[f]}` }))} />
      {neon ? null : (
        <GradeDeAmostras rotulo="Paleta" rotuloVisivel minimo={88} maximo={6}>
          {paletasDoPost(marca.corPrimaria).map((p) => (
            <OpcaoDeAmostra key={p.id} nome={p.nome} selecionada={mesmasCores(p.cores, cores)} largura={AMOSTRA.largura} altura={AMOSTRA.altura} raio={8} aoEscolher={() => aoMudar({ cores: p.cores })}>
              <View style={[estilos.amostra, { backgroundColor: p.cores.fundo, borderColor: tema.divisor }]}>
                <Texto aria-hidden cor={p.cores.texto} style={estilos.letra}>Aa</Texto>
                <View style={[estilos.barra, { backgroundColor: p.cores.destaque }]} />
              </View>
            </OpcaoDeAmostra>
          ))}
        </GradeDeAmostras>
      )}
      <View role="group" aria-label="Cores deste post" style={estilos.cores}>
        <Texto variante="rotulo" cor={tema.texto}>Cores deste post</Texto>
        {neon ? <Texto variante="suave">No Neon o fundo é escuro e o texto é claro. A cor vale no brilho.</Texto> : null}
        {PECAS.filter(({ cor }) => !neon || cor === 'destaque').map(({ cor, nome }) => (
          <CorDaPeca key={cor} nome={nome} cor={cores[cor]} aoMudar={(hex) => aoMudar({ cores: { ...cores, [cor]: hex } })}
            previa={(hex, largura) => (
              <PreviaDaPagina documento={{ ...documento, formato: 'QUADRADO', cores: { ...cores, [cor]: hex } }} pagina={documento.paginas[indice]} marca={marca} largura={Math.min(largura, 160)} nome="Prévia da cor" baixar={baixar} />
            )} />
        ))}
        {neon && cores.destaque.toUpperCase() !== corDaMarca.toUpperCase()
          ? <Botao rotulo="Usar a cor da marca" tipo="secundario" aoTocar={() => aoMudar({ cores: { ...cores, destaque: corDaMarca } })} /> : null}
      </View>
      {!neon && contrasteBaixo(cores) ? (
        <Alerta tom="atencao" titulo="Texto difícil de ler"
          texto={`O contraste entre o fundo e o texto é ${contrasteDoPost(cores).toFixed(1).replace('.', ',')}:1. O recomendado é ${CONTRASTE_MINIMO.toFixed(1).replace('.', ',')}:1 ou mais.`}>
          <Botao rotulo="Corrigir contraste" tipo="secundario" aoTocar={() => aoMudar({ cores: comContrasteCorrigido(cores) })} />
        </Alerta>
      ) : null}
      <EscolhaSuspensa rotulo="Letra dos títulos" valor={documento.fonte} opcoes={LETRAS} aoMudar={(fonte) => aoMudar({ fonte })} />
      {documento.estilo === 'TEXTO' ? null : (
        <>
          <Interruptor rotulo={comLogo ? 'Mostrar a logo' : 'Mostrar o nome da consultoria'} valor={documento.comMarca} aoMudar={(comMarca) => aoMudar({ comMarca })}
            ajuda={`${documento.estilo === 'MANCHETE' ? 'No alto' : 'Embaixo'}, em todas as páginas.${comLogo ? '' : ' Com logo cadastrada em Marca, sai a logo.'}`} />
          {documento.comMarca ? (
            <Escolha rotulo="Tamanho da marca" distribuida="larguraToda" valor={documento.tamanhoDaMarca} aoMudar={(tamanhoDaMarca) => aoMudar({ tamanhoDaMarca })}
              // Sem logo já sai só o nome: a opção não mudaria nada.
              opcoes={TAMANHOS_DA_MARCA.filter((t) => comLogo || t.valor !== 'SO_NOME' || documento.tamanhoDaMarca === 'SO_NOME')} />
          ) : null}
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  cores: { gap: espaco(1) },
  amostra: { width: '100%', height: '100%', borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center', gap: 4 },
  letra: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 20 },
  barra: { width: 24, height: 4, borderRadius: 2 },
});

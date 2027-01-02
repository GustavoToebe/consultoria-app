import { ArrowDown, ArrowUp, Check, ImageUp } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { DadosDoPost, DocumentoDoPost } from '../../api/posts';
import type { FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import {
  comEstilo, contagemDePaginas, escritoNaPagina, FORMATOS_DA_IMAGEM_DO_POST, LIMITE_DAS_IMAGENS_DO_POST, LIMITES_DA_IMAGEM_DO_POST, logoDaPagina, moverPagina, novaPagina, PAGINAS_MAXIMAS, paletasDoPost,
  problemasDaPagina, textoDoProblema, TIPOS_DE_PAGINA, type MarcaDoPost, type PaginaEmEdicao,
} from '../../dominio/post';
import { comPapeis, dividirTexto, lugaresDasImagens, motivoDoTexto, nomeDoTexto, podeAjustar } from '../../dominio/textoPronto';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { EnvioDeImagens } from '../../ui/EnvioDeImagens';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { CompararAjuste, PedirAjuste, useAjusteDoTexto } from './AjusteDoTexto';
import { EscolhaDoEstilo } from './EscolhaDoEstilo';
import { PreviaDaPagina } from './PreviaDaPagina';
import { useEnvioDeImagens } from './useEnvioDeImagens';

const MINIATURA = 72;
const MAXIMO = `O post tem até ${PAGINAS_MAXIMAS} imagens.`;

export interface LugarDaFoto { pagina: number; foto: FotoPronta }
/** O que a folha devolve ao editor; `fotos`: o que ainda vai subir, na página de cada uma. */
export interface PostDoTexto extends Pick<DadosDoPost, 'titulo' | 'legenda' | 'documento'> { fotos: LugarDaFoto[] }
interface FotoEscolhida { id: string; foto: FotoPronta }

/**
 * "Já tenho o texto": cola o texto e as imagens, confere a divisão e abre no editor. As imagens sobem depois, no editor. A regra
 * da divisão é `dominio/textoPronto`: nenhuma palavra muda nem some. Só o "Ajustar com o Over" leva o texto à IA, e o que ela
 * propõe só entra quando a pessoa compara e escolhe usar.
 */
export function FolhaTextoPronto({ documento: base, marca, comOver, aoUsar, aoFechar }: {
  documento: DocumentoDoPost;
  marca: MarcaDoPost;
  comOver: boolean;
  aoUsar: (post: PostDoTexto) => void;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const [texto, setTexto] = useState('');
  const [fotos, setFotos] = useState<FotoEscolhida[]>([]);
  const envio = useEnvioDeImagens({
    vagas: PAGINAS_MAXIMAS - fotos.length, limites: LIMITES_DA_IMAGEM_DO_POST, motivoDaSobra: MAXIMO,
    aoReceber: (novas) => setFotos((atuais) => [...atuais, ...novas.map((foto) => ({ id: novoUid(), foto }))]),
  });
  // O começo é o estilo Manchete em fundo claro; daqui a pessoa troca, e no editor troca tudo.
  const [aparencia, setAparencia] = useState<DocumentoDoPost>(() => ({ ...comEstilo(base, 'MANCHETE', marca), cores: paletasDoPost(marca.corPrimaria)[1].cores }));
  const [paginas, setPaginas] = useState<PaginaEmEdicao[] | null>(null);

  const dividido = dividirTexto(texto);
  const comAjuste = comOver && podeAjustar(base.paginas);
  const ajuste = useAjusteDoTexto(texto, comAjuste);
  const { proposta } = ajuste;
  const motivo = envio.preparando ? 'Preparando as imagens.' : ajuste.ajustando ? `Espere o ${NOME_DO_AGENTE} terminar.` : motivoDoTexto(dividido, fotos.length);
  const baixar = async (id: string): Promise<Blob> => {
    const foto = fotos.find((f) => f.id === id)?.foto;
    if (!foto) throw new Error('Imagem fora da folha.');
    return foto.arquivo ?? (await fetch(foto.uri)).blob();
  };

  const montar = () => {
    const lugares = lugaresDasImagens(dividido.paginas.length);
    setPaginas(comPapeis(dividido.paginas.map((p, i) => novaPagina({ ...p, imagemId: fotos[lugares.indexOf(i)]?.id ?? null }))));
  };

  if (!paginas) {
    return (
      <Folha visivel titulo={proposta ? 'Antes e depois' : 'Já tenho o texto'} largura={LARGURA_FOLHA_LARGA} aoFechar={aoFechar} telaCheiaNoCelular
        statusDoRodape={proposta ? <Texto variante="suave">{`${proposta.creditos === 1 ? 'Gastou 1 crédito' : `Gastou ${proposta.creditos} créditos`}. Se fechar agora, o ajuste se perde.`}</Texto>
          : dividido.paginas.length ? <Texto variante="suave" aria-live="polite">{`Vai dar ${contagemDePaginas(dividido.paginas.length)}.`}</Texto> : null}
        rodape={proposta ? (
          <LinhaDeAcoes>
            <Botao rotulo="Ficar com o meu" tipo="secundario" aoTocar={ajuste.descartar} />
            <Botao rotulo="Usar o ajustado" Icone={Check} aoTocar={() => { setTexto(proposta.depois); ajuste.descartar(); }} />
          </LinhaDeAcoes>
        ) : <Botao rotulo="Montar as páginas" desabilitado={motivo !== null} motivo={motivo ?? undefined} aoTocar={montar} />}>
        {proposta ? <CompararAjuste proposta={proposta} /> : (
        <View style={estilos.corpo}>
          <Campo rotulo="Seu texto" valor={texto} aoMudar={(t) => { setTexto(t); ajuste.limparErro(); }} linhas={6} editable={!ajuste.ajustando}
            ajuda="Uma linha em branco começa outra página. Também vale “Página 1”, “Slide 1” ou “1/10”. Com “Legenda:” no fim, o resto vai para a legenda." />
          {comAjuste && texto.trim() ? <PedirAjuste texto={texto} ajuste={ajuste} aoPedir={() => void ajuste.ajustar(base.paginas)} /> : null}
          <View style={estilos.grupo}>
            <Texto variante="rotulo">Imagens (opcional)</Texto>
            <Texto variante="suave">Uma por página, na ordem, a partir da segunda.</Texto>
            <EnvioDeImagens Icone={ImageUp} oQue="as imagens" botao="Escolher imagens" formatos={FORMATOS_DA_IMAGEM_DO_POST} limite={LIMITE_DAS_IMAGENS_DO_POST}
              imagens={fotos.map((f) => ({ chave: f.id, uri: f.foto.uri }))} rotuloDaGrade="Imagens do post" nome="Imagem" rotuloDeTirar="Tirar a imagem" rotuloDoMais="Adicionar mais imagens"
              aoEscolher={envio.aoEscolher} aoSoltar={envio.aoSoltar} aoTirar={(i) => setFotos(fotos.filter((_, j) => j !== i))}
              carregando={envio.preparando} erros={envio.erros} cheia={fotos.length >= PAGINAS_MAXIMAS ? MAXIMO : undefined} />
          </View>
          <Texto variante="suave">
            {`Montar as páginas não muda nenhuma palavra nem gasta créditos.${comOver ? ` No editor, “Refazer” pede ao ${NOME_DO_AGENTE} outra versão de uma página.` : ''}`}
          </Texto>
        </View>
        )}
      </Folha>
    );
  }

  const documento = { ...aparencia, paginas };
  const mover = (de: number, para: number) => setPaginas(comPapeis(moverPagina(paginas, de, para)));
  const abrir = () => aoUsar({
    titulo: nomeDoTexto(paginas), legenda: dividido.legenda || null,
    // `mexida`: o editor já avisa o que não coube. A imagem entra na página quando terminar de subir.
    documento: { ...documento, hashtags: dividido.hashtags, paginas: paginas.map((p) => ({ ...p, imagemId: null, mexida: true })) },
    fotos: paginas.flatMap((p, pagina) => { const foto = fotos.find((f) => f.id === p.imagemId)?.foto; return foto ? [{ pagina, foto }] : []; }),
  });
  return (
    <Folha visivel titulo="Conferir" subtitulo={contagemDePaginas(paginas.length)} largura={LARGURA_FOLHA_LARGA} aoFechar={aoFechar} telaCheiaNoCelular
      rodape={(
        <LinhaDeAcoes>
          <Botao rotulo="Voltar ao texto" tipo="secundario" aoTocar={() => setPaginas(null)} />
          <Botao rotulo="Abrir no editor" Icone={Check} aoTocar={abrir} />
        </LinhaDeAcoes>
      )}>
      <View style={estilos.corpo}>
        <View role="list" aria-label="Páginas do post" style={estilos.grupo}>
          {paginas.map((p, i) => {
            const [problema] = problemasDaPagina(documento, p, { nome: marca.nome, temLogo: !!logoDaPagina(documento, p, marca) });
            return (
              <View role="listitem" key={i} style={[estilos.linha, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.miniatura, { borderColor: cores.divisor }]}>
                  <PreviaDaPagina documento={documento} pagina={p} marca={marca} largura={MINIATURA} nome={`Página ${i + 1}`} baixar={baixar} />
                </View>
                <View style={estilos.textos}>
                  <Texto variante="bloco" numberOfLines={2}>{p.titulo.trim() || escritoNaPagina(p)}</Texto>
                  <Texto variante="suave">{`${i + 1}. ${TIPOS_DE_PAGINA.find((t) => t.valor === p.tipo)?.rotulo}${p.imagemId ? ' com imagem' : ''}`}</Texto>
                  {problema ? <Texto variante="suave" cor={cores.atencao}>{textoDoProblema(problema)}</Texto> : null}
                </View>
                <View>
                  <IconeBotao Icone={ArrowUp} rotulo={`Subir a página ${i + 1}`} desabilitado={i === 0} motivo="Já é a primeira página." aoTocar={() => mover(i, i - 1)} />
                  <IconeBotao Icone={ArrowDown} rotulo={`Descer a página ${i + 1}`} desabilitado={i === paginas.length - 1} motivo="Já é a última página." aoTocar={() => mover(i, i + 1)} />
                </View>
              </View>
            );
          })}
        </View>
        <EscolhaDoEstilo documento={documento} indice={0} marca={marca} baixar={baixar} aoMudar={(mudanca) => setAparencia((a) => ({ ...a, ...mudanca }))} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  miniatura: { width: MINIATURA + 2, borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: espaco(0.25) },
});

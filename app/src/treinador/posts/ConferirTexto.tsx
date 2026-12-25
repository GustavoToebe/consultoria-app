import { StyleSheet, View } from 'react-native';

import type { AlertaDoPost, PaginaDoPost, Post } from '../../api/posts';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { alertasDoTexto, comDestaques, quantosNumeros, textosDoPost, type TextoDoPost } from '../../dominio/geracaoDoPost';
import { TIPOS_DE_PAGINA } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { COLUNAS_DO_MITO } from './AbaDaPagina';

/** Tudo o que a IA escreveu, página por página, com números e afirmações de saúde em destaque. "Editar" leva ao lugar certo no editor. */
export function ConferirTexto({ post, aoEditar }: { post: Post; aoEditar: (pagina: number | null) => void }) {
  const { cores } = useTema();
  const textos = textosDoPost(post);
  const travas = post.alertas.filter((a) => a.bloqueia).length;
  const grupos = [...post.documento.paginas.keys(), null].map((pagina) => ({ pagina, textos: textos.filter((t) => t.pagina === pagina) })).filter((g) => g.textos.length);
  return (
    <View style={estilos.corpo}>
      {travas ? <Alerta tom="perigo" titulo={quantosNumeros(travas)} texto="Edite ou tire para poder baixar. Escreva um número só se você sabe de onde ele vem." /> : null}
      <Texto>{`Leia antes de publicar. O ${NOME_DO_AGENTE} escreveu sem consultar fontes. Números e afirmações de saúde estão sublinhados.`}</Texto>
      {grupos.map(({ pagina, textos: doGrupo }) => {
        const tipo = pagina === null ? null : TIPOS_DE_PAGINA.find((t) => t.valor === post.documento.paginas[pagina].tipo)?.rotulo;
        const nome = pagina === null ? 'Legenda e hashtags' : `Página ${pagina + 1}`;
        return (
          <View key={nome} role="group" aria-label={nome} style={[estilos.grupo, { backgroundColor: cores.superficie2 }]}>
            <View style={estilos.topo}>
              <Texto variante="rotulo" nivel={3} style={estilos.nome}>{tipo ? `${nome} · ${tipo}` : nome}</Texto>
              <Botao rotulo="Editar" rotuloAcessivel={pagina === null ? 'Editar legenda' : `Editar página ${pagina + 1}`} tipo="secundario" tamanho="pequeno" aoTocar={() => aoEditar(pagina)} />
            </View>
            {doGrupo.map((t) => <Trecho key={t.campo} texto={t} alertas={alertasDoTexto(t, post.alertas)} lado={pagina === null ? undefined : ladoDoMito(post.documento.paginas[pagina], t.campo)} />)}
          </View>
        );
      })}
    </View>
  );
}

/** Coluna sem título sai "Mito" ou "Realidade" na arte: aqui também, senão a frase do mito seria lida como verdade. */
const ladoDoMito = (p: PaginaDoPost, campo: string): string | undefined =>
  p.tipo === 'MITO_REALIDADE' ? COLUNAS_DO_MITO.find((_, i) => campo === `colunas[${i}].itens[0]` && !p.colunas[i].titulo.trim()) : undefined;

function Trecho({ texto, alertas, lado }: { texto: TextoDoPost; alertas: readonly AlertaDoPost[]; lado?: string }) {
  const { cores } = useTema();
  const travas = [...new Set(alertas.filter((a) => a.bloqueia).map((a) => `“${a.trecho}”`))];
  const alternativo = texto.campo === 'textoAlternativo';
  return (
    <View style={estilos.trecho}>
      {alternativo || lado ? <Texto variante="pequeno">{lado ?? texto.nome}</Texto> : null}
      <Texto variante={texto.campo === 'titulo' ? 'bloco' : alternativo ? 'suave' : 'corpo'}>
        {comDestaques(texto.campo.startsWith('hashtags') ? `#${texto.valor}` : texto.valor, alertas).map((p, i) => (p.alerta
          ? <Texto key={i} cor={p.alerta.bloqueia ? cores.perigo : cores.atencao} style={estilos.destaque}>{p.texto}</Texto> : p.texto))}
      </Texto>
      {travas.length ? <MensagemDeErro erro={`Sem fonte: ${travas.join(', ')}.`} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  grupo: { gap: espaco(1), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nome: { flexShrink: 1 },
  trecho: { gap: espaco(0.25) },
  destaque: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});

import { Fragment, useMemo, type ReactNode } from 'react';
import { Linking, StyleSheet, Text as Trecho, View } from 'react-native';

import type { FormatoDoContrato } from '../../api/contratos';
import { PapelClaro, useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Texto } from '../Texto';
import { TextoFormatado } from '../TextoFormatado';

export interface PreviaFolhaDocumentoProps {
  conteudo: string | null | undefined;
  titulo?: string;
  consultoriaNome?: string | null;
  assuntoEmail?: string | null;
  selecionavel?: boolean;
  /** `false` no contrato: o `<a>` aparece só como texto, sem abrir nada ao tocar. */
  permitirLinks?: boolean;
  /**
   * O formato que a API mandou (contrato: o do modelo). Sem ele (editores, prévia de layout) decide pelo próprio texto, que é o que
   * a pessoa está escrevendo; no contrato preenchido isso erraria com um valor como "Ana <b>" num modelo de texto simples.
   */
  formato?: FormatoDoContrato | null;
  /** A folha estica até a altura que o pai der (a coluna do Editar layout, 11/12, que rola por fora). */
  preencher?: boolean;
  /**
   * Papel branco com a tinta da paleta clara em qualquer tema (o documento como sai impresso: contrato e prévia do modelo,
   * 14/12). O título, fora da folha, segue o tema da pessoa. Sem isto, a folha acompanha o tema (o que já era).
   */
  papel?: boolean;
}

type BlocoDocumento =
  | { tipo: 'h1' | 'h2' | 'h3' | 'p'; inline: NoInline[] }
  | { tipo: 'blockquote'; blocos: BlocoDocumento[] }
  | { tipo: 'ul' | 'ol'; itens: NoInline[][] }
  | { tipo: 'hr' };

type NoInline =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'br' }
  | { tipo: 'strong' | 'em' | 'u' | 's' | 'code'; filhos: NoInline[] }
  | { tipo: 'a'; href: string; filhos: NoInline[] };

const PADRAO_HTML =
  /<\/?(?:h[1-3]|p|br|strong|b|em|i|u|s|del|strike|ul|ol|li|blockquote|hr|a|div|span|code)\b/i;

export function pareceHtmlDocumento(texto: string): boolean {
  return PADRAO_HTML.test(texto);
}

function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function limparHtmlPerigoso(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg)\b[^>]*\/?>/gi, '');
}

function extrairHrefSeguro(atributos: string): string | null {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(atributos);
  const url = (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
  if (/^https:\/\//i.test(url)) return url;
  return null;
}

function parsearInline(html: string): NoInline[] {
  const nos: NoInline[] = [];
  const regex = /<br\s*\/?>|<(strong|b|em|i|u|s|del|strike|code|a)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let ultimo = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(html)) !== null) {
    if (m.index > ultimo) {
      const trecho = decodificarEntidades(html.slice(ultimo, m.index).replace(/<[^>]+>/g, ''));
      if (trecho) nos.push({ tipo: 'texto', texto: trecho });
    }
    if (/^<br/i.test(m[0])) {
      nos.push({ tipo: 'br' });
    } else {
      const tag = m[1].toLowerCase();
      const atributos = m[2] ?? '';
      const filhos = parsearInline(m[3] ?? '');
      if (tag === 'strong' || tag === 'b') nos.push({ tipo: 'strong', filhos });
      else if (tag === 'em' || tag === 'i') nos.push({ tipo: 'em', filhos });
      else if (tag === 'u') nos.push({ tipo: 'u', filhos });
      else if (tag === 's' || tag === 'del' || tag === 'strike') nos.push({ tipo: 's', filhos });
      else if (tag === 'code') nos.push({ tipo: 'code', filhos });
      else if (tag === 'a') {
        const href = extrairHrefSeguro(atributos);
        if (href) nos.push({ tipo: 'a', href, filhos });
        else nos.push(...filhos);
      }
    }
    ultimo = regex.lastIndex;
  }

  if (ultimo < html.length) {
    const resto = decodificarEntidades(html.slice(ultimo).replace(/<[^>]+>/g, ''));
    if (resto) nos.push({ tipo: 'texto', texto: resto });
  }
  return nos;
}

function parsearItensLista(htmlLista: string): NoInline[][] {
  const itens: NoInline[][] = [];
  const regex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(htmlLista)) !== null) {
    const inline = parsearInline(m[1].trim());
    if (inline.length > 0) itens.push(inline);
  }
  return itens;
}

function parsearBlocos(htmlBruto: string): BlocoDocumento[] {
  const html = limparHtmlPerigoso(htmlBruto.replace(/\r\n?/g, '\n'));
  const blocos: BlocoDocumento[] = [];
  const regex =
    /<hr\s*\/?>|<(h1|h2|h3|p|div|blockquote|ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  let ultimo = 0;
  let m: RegExpExecArray | null;

  const adicionarTextoSolto = (fatia: string) => {
    const limpo = fatia.trim();
    if (!limpo) return;
    const inline = parsearInline(limpo);
    if (inline.length > 0) blocos.push({ tipo: 'p', inline });
  };

  while ((m = regex.exec(html)) !== null) {
    if (m.index > ultimo) {
      adicionarTextoSolto(html.slice(ultimo, m.index));
    }
    if (/^<hr/i.test(m[0])) {
      blocos.push({ tipo: 'hr' });
    } else {
      const tag = m[1].toLowerCase();
      const miolo = m[2] ?? '';
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'div') {
        const inline = parsearInline(miolo.trim());
        if (inline.length > 0) {
          blocos.push({ tipo: tag === 'div' ? 'p' : (tag as 'h1' | 'h2' | 'h3' | 'p'), inline });
        }
      } else if (tag === 'blockquote') {
        const internos = parsearBlocos(miolo);
        if (internos.length > 0) blocos.push({ tipo: 'blockquote', blocos: internos });
      } else if (tag === 'ul' || tag === 'ol') {
        const itens = parsearItensLista(miolo);
        if (itens.length > 0) blocos.push({ tipo: tag, itens });
      }
    }
    ultimo = regex.lastIndex;
  }

  if (ultimo < html.length) {
    adicionarTextoSolto(html.slice(ultimo));
  }

  return blocos;
}

export function PreviaFolhaDocumento({ papel = false, ...props }: PreviaFolhaDocumentoProps) {
  if (!papel) return <FolhaDoDocumento {...props} />;
  const { titulo, ...semTitulo } = props;
  return (
    <View style={[estilos.wrapper, props.preencher ? estilos.cresce : null]}>
      {titulo ? <Texto variante="secao" nivel={3}>{titulo}</Texto> : null}
      <PapelClaro>
        <FolhaDoDocumento {...semTitulo} />
      </PapelClaro>
    </View>
  );
}

function FolhaDoDocumento({
  conteudo,
  titulo,
  consultoriaNome,
  assuntoEmail,
  selecionavel = false,
  permitirLinks = true,
  formato,
  preencher = false,
}: Omit<PreviaFolhaDocumentoProps, 'papel'>) {
  const { cores, modo } = useTema();
  const escuro = modo === 'ESCURO';
  const conteudoSeguro = conteudo ?? '';

  const ehHtml = useMemo(() => (formato ? formato === 'HTML' : pareceHtmlDocumento(conteudoSeguro)), [formato, conteudoSeguro]);
  const blocos = useMemo(() => (ehHtml ? parsearBlocos(conteudoSeguro) : []), [conteudoSeguro, ehHtml]);

  // A folha sobe um degrau de superfície no escuro (sobre o cartão) e é o próprio papel no claro.
  const fundoFolha = escuro ? cores.superficie2 : cores.superficie;
  const corTextoFolha = cores.texto;
  const corSuaveFolha = cores.textoSuave;
  const fundoCitacao = escuro ? cores.superficie3 : cores.superficie2;

  const renderizarInline = (nos: NoInline[], chaveBase: string): ReactNode =>
    nos.map((no, idx) => {
      const chave = `${chaveBase}-${idx}`;
      if (no.tipo === 'br') return <Fragment key={chave}>{'\n'}</Fragment>;
      if (no.tipo === 'texto') return <Fragment key={chave}>{no.texto}</Fragment>;
      if (no.tipo === 'strong') {
        return (
          <Trecho key={chave} style={estilos.negrito}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      if (no.tipo === 'em') {
        return (
          <Trecho key={chave} style={estilos.italico}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      if (no.tipo === 'u') {
        return (
          <Trecho key={chave} style={estilos.sublinhado}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      if (no.tipo === 's') {
        return (
          <Trecho key={chave} style={estilos.tachado}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      if (no.tipo === 'code') {
        return (
          <Trecho key={chave} style={estilos.codigo}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      if (no.tipo === 'a') {
        if (!permitirLinks) return <Fragment key={chave}>{renderizarInline(no.filhos, chave)}</Fragment>;
        return (
          <Trecho
            key={chave}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(no.href)}
            style={[estilos.link, { color: corTextoFolha }]}>
            {renderizarInline(no.filhos, chave)}
          </Trecho>
        );
      }
      return null;
    });

  const renderizarBloco = (bloco: BlocoDocumento, idx: number, prefixo = 'b'): ReactNode => {
    const chave = `${prefixo}-${idx}`;
    if (bloco.tipo === 'hr') {
      return <View key={chave} style={[estilos.divisorHorizontal, { backgroundColor: cores.divisor }]} />;
    }
    if (bloco.tipo === 'h1') {
      return (
        <Texto
          key={chave}
          nivel={1}
          selectable={selecionavel}
          style={[estilos.h1, { color: corTextoFolha }]}>
          {renderizarInline(bloco.inline, chave)}
        </Texto>
      );
    }
    if (bloco.tipo === 'h2') {
      return (
        <Texto
          key={chave}
          nivel={2}
          selectable={selecionavel}
          style={[estilos.h2, { color: corTextoFolha }]}>
          {renderizarInline(bloco.inline, chave)}
        </Texto>
      );
    }
    if (bloco.tipo === 'h3') {
      return (
        <Texto
          key={chave}
          nivel={3}
          selectable={selecionavel}
          style={[estilos.h3, { color: corTextoFolha }]}>
          {renderizarInline(bloco.inline, chave)}
        </Texto>
      );
    }
    if (bloco.tipo === 'p') {
      return (
        <Texto key={chave} selectable={selecionavel} style={[estilos.paragrafo, { color: corTextoFolha }]}>
          {renderizarInline(bloco.inline, chave)}
        </Texto>
      );
    }
    if (bloco.tipo === 'blockquote') {
      return (
        <View
          key={chave}
          style={[
            estilos.citacao,
            { backgroundColor: fundoCitacao, borderLeftColor: cores.bordaCampo },
          ]}>
          {bloco.blocos.map((interno, i) => renderizarBloco(interno, i, chave))}
        </View>
      );
    }
    if (bloco.tipo === 'ul' || bloco.tipo === 'ol') {
      return (
        <View key={chave} style={estilos.lista}>
          {bloco.itens.map((item, i) => (
            <View key={`${chave}-li-${i}`} style={estilos.itemLista}>
              <Texto style={[estilos.marcadorLista, { color: corSuaveFolha }]}>
                {bloco.tipo === 'ol' ? `${i + 1}.` : '•'}
              </Texto>
              <Texto selectable={selecionavel} style={[estilos.textoItemLista, { color: corTextoFolha }]}>
                {renderizarInline(item, `${chave}-li-${i}`)}
              </Texto>
            </View>
          ))}
        </View>
      );
    }
    return null;
  };

  const vazio = !conteudoSeguro.trim();

  return (
    <View style={[estilos.wrapper, preencher ? estilos.cresce : null]}>
      {titulo ? (
        <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
          {titulo}
        </Texto>
      ) : null}

      <View
        style={[
          estilos.folha,
          preencher ? estilos.cresce : null,
          { backgroundColor: fundoFolha, borderColor: cores.divisor },
        ]}>
        {consultoriaNome ? (
          <View style={[estilos.cabecalhoConsultoria, { borderBottomColor: cores.divisor }]}>
            <Texto variante="pequeno" style={[estilos.nomeConsultoria, { color: corSuaveFolha }]}>
              {consultoriaNome}
            </Texto>
          </View>
        ) : null}

        {assuntoEmail ? (
          <View style={[estilos.barraAssunto, { borderBottomColor: cores.divisor }]}>
            <Texto variante="pequeno" style={{ color: corSuaveFolha }}>
              Assunto:{' '}
              <Trecho style={[estilos.negrito, { color: corTextoFolha }]}>{assuntoEmail}</Trecho>
            </Texto>
          </View>
        ) : null}

        {vazio ? (
          <Texto variante="pequeno" style={{ color: corSuaveFolha }}>
            O conteúdo do documento aparecerá aqui na folha de prévia.
          </Texto>
        ) : ehHtml ? (
          <View style={[estilos.leitura, estilos.corpo]}>{blocos.map((b, i) => renderizarBloco(b, i))}</View>
        ) : (
          <View style={estilos.leitura}>
            <TextoFormatado texto={conteudoSeguro} selecionavel={selecionavel} />
          </View>
        )}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cresce: { flexGrow: 1 },
  wrapper: {
    gap: espaco(1),
  },
  folha: {
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(3),
    gap: espaco(1.5),
    minHeight: 240,
  },
  cabecalhoConsultoria: {
    borderBottomWidth: 1,
    paddingBottom: espaco(1),
  },
  nomeConsultoria: {
    fontFamily: fontes.semi,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  barraAssunto: {
    borderBottomWidth: 1,
    paddingBottom: espaco(1),
  },
  // O papel enche a coluna; só o texto corrido para na medida de leitura, centrado no papel como uma página com margens.
  leitura: {
    width: '100%',
    maxWidth: LARGURA_TEXTO_CORRIDO,
    alignSelf: 'center',
  },
  corpo: {
    gap: espaco(1.25),
  },
  h1: {
    fontFamily: fontes.negrito,
    fontSize: 19,
    lineHeight: 26,
    marginBottom: espaco(0.5),
  },
  h2: {
    fontFamily: fontes.semi,
    fontSize: 16,
    lineHeight: 22,
    marginTop: espaco(0.75),
  },
  h3: {
    fontFamily: fontes.semi,
    fontSize: 15,
    lineHeight: 21,
    marginTop: espaco(0.5),
  },
  paragrafo: {
    fontSize: 14,
    lineHeight: 21,
  },
  lista: {
    gap: espaco(0.75),
    paddingLeft: espaco(0.5),
  },
  itemLista: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaco(1),
  },
  marcadorLista: {
    minWidth: 18,
    fontSize: 14,
    lineHeight: 21,
    fontFamily: fontes.semi,
  },
  textoItemLista: {
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
  },
  citacao: {
    borderLeftWidth: 3,
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(1),
    borderRadius: 6,
    gap: espaco(0.5),
  },
  divisorHorizontal: {
    height: 1,
    marginVertical: espaco(1),
  },
  negrito: {
    fontFamily: fontes.negrito,
  },
  italico: {
    fontStyle: 'italic',
  },
  sublinhado: {
    textDecorationLine: 'underline',
  },
  tachado: {
    textDecorationLine: 'line-through',
  },
  codigo: {
    fontFamily: fontes.mono,
    fontSize: 13,
  },
  link: {
    textDecorationLine: 'underline',
  },
});

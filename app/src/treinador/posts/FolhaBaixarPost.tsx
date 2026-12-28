import { Download, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { exportarPost, type DadosDoPost } from '../../api/posts';
import { FORMATOS_DA_ARTE, type FormatoDaArte } from '../../dominio/arte';
import { contagemDePaginas, contrasteBaixo, nomeDoArquivo, NOMES_DO_FORMATO, PROPORCAO_DO_FORMATO, textoDoProblema, type ProblemaDaPagina } from '../../dominio/post';
import { baixarComparacao } from '../../fotos/baixarComparacao';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

const WEB = Platform.OS === 'web';
type Saida = FormatoDaArte | 'TODOS';

/** Só os cortes que acontecem no que vai ser baixado. */
const daSaida = (problemas: readonly ProblemaDaPagina[], saida: Saida): ProblemaDaPagina[] => problemas.flatMap((p) => {
  if (p.tipo !== 'cortado' || saida === 'TODOS') return [p];
  return p.formatos.includes(saida) ? [{ ...p, formatos: [saida] }] : [];
});

/** Confere, salva o que falta e entrega as imagens numeradas na ordem das páginas. Nada é publicado. */
export function FolhaBaixarPost({ visivel, post, problemas, alterado, salvar, aoFechar }: {
  visivel: boolean; post: DadosDoPost; problemas: readonly ProblemaDaPagina[][];
  /** Há o que salvar antes: o arquivo sai do que está no servidor. */
  alterado: boolean;
  /** Salva o que falta e devolve o id do post; `null` quando não deu (a tela mostra o motivo). */
  salvar: () => Promise<string | null>;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [escolhida, setEscolhida] = useState<Saida | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const saida = escolhida ?? post.documento.formato;
  const formato = saida === 'TODOS' ? null : saida;
  const total = post.documento.paginas.length;
  const alertas = problemas.flatMap((p, i) => daSaida(p, saida).map((x) => `Página ${i + 1}: ${textoDoProblema(x)}`));
  if (contrasteBaixo(post.documento.cores)) alertas.push('As cores do fundo e do texto têm pouco contraste. Corrija em Aparência.');
  const uma = total === 1 && formato !== null;
  const conteudo = uma ? 'Sai uma imagem JPEG.'
    : formato ? `Saem ${total} imagens numeradas na ordem das páginas, num arquivo ZIP com a legenda.`
      : `Sai um arquivo ZIP com uma pasta por formato. Em cada uma, ${contagemDePaginas(total)} na ordem, com a legenda à parte.`;

  const baixar = async () => {
    setBaixando(true);
    setErro(null);
    try {
      const id = await salvar();
      if (!id) { aoFechar(); return; }
      await baixarComparacao(await exportarPost(id, formato), nomeDoArquivo(post.titulo, formato, total));
      if (WEB) avisar(uma ? 'Imagem baixada.' : 'Imagens baixadas.', 'sucesso');
      aoFechar();
    } catch (e) {
      setErro(textoDoErro(e));
    } finally {
      setBaixando(false);
    }
  };
  const verbo = WEB ? 'Baixar' : 'Compartilhar';

  return (
    <Folha visivel={visivel} titulo={`${verbo} imagens`} aoFechar={() => { setErro(null); aoFechar(); }}
      statusDoRodape={erro ? <Alerta tom="perigo" texto={erro} /> : undefined}
      rodape={<Botao rotulo={`${alterado ? 'Salvar e ' : ''}${alterado ? verbo.toLowerCase() : verbo}`} Icone={WEB ? Download : Share2} carregando={baixando} aoTocar={() => void baixar()} />}>
      <View style={estilos.corpo}>
        <Escolha<Saida> rotulo="Formato" valor={saida} aoMudar={setEscolhida} distribuida="larguraToda"
          opcoes={[...FORMATOS_DA_ARTE.map((f) => ({ valor: f as Saida, rotulo: `${NOMES_DO_FORMATO[f]} ${PROPORCAO_DO_FORMATO[f]}` })), { valor: 'TODOS', rotulo: 'Os três' }]} />
        <Texto>{conteudo}</Texto>
        {alertas.length ? <Alerta tom="atencao" titulo="Confira antes de publicar" texto={alertas.join('\n')} /> : null}
        <Texto variante="suave">O app não publica nada. Você escolhe quando e onde postar.</Texto>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(2) } });

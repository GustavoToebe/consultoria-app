import { router } from 'expo-router';
import { ImageUp, Sparkles, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lerReferencia, previsaoDaReferencia } from '../../api/posts';
import { anexarFoto } from '../../aluno/atualizacao/fotos/enviarFotoDoAparelho';
import { escolherFoto, FotoRecusada, prepararArquivosDeFoto, type FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { caminhoDaReferencia, enderecoComOver, ideiaDeReferencia, LINK_SEM_LEITURA } from '../../dominio/emAlta';
import { inteiroComMilhar, plural } from '../../dominio/formatos';
import { LIMITES_DA_IMAGEM_DO_POST } from '../../dominio/post';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { AreaDeEnvio } from '../../ui/AreaDeEnvio';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { descartarPrints } from './postsParaLer';

const NOTA_MAXIMA = 300;
const LINK_MAXIMO = 500;

/**
 * "Trazer um link ou print": a IA diz o assunto e o formato do que a pessoa viu, e o pedido segue para o Over, que escreve a versão
 * dela. Só o texto, sem link nem print, vai direto ao Over sem gastar.
 */
export function FolhaTrazerReferencia({ aoFechar }: { aoFechar: () => void }) {
  const [link, setLink] = useState('');
  const [nota, setNota] = useState('');
  const [print, setPrint] = useState<FotoPronta | null>(null);
  const [erroDoPrint, setErroDoPrint] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [lendo, setLendo] = useState(false);
  const previsao = useCarregar('previsao-referencia', previsaoDaReferencia);
  const aberta = useRef(true);
  const { avisar } = useAviso();
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);
  // A cópia do print no cache do celular sai quando ele sai da folha: tirado, trocado ou folha fechada.
  useEffect(() => (print ? () => descartarPrints([print]) : undefined), [print]);

  const caminho = caminhoDaReferencia({ link, nota, temPrint: !!print });
  const saldo = previsao.dados;
  const gasta = caminho === 'PRINT' || caminho === 'LINK';
  const motivo = !caminho ? 'Cole um link, envie um print ou escreva o que gostou.'
    : gasta && previsao.erro ? textoDoErro(previsao.erro)
      : gasta && !saldo ? 'Conferindo os créditos.' : null;
  const custo = !saldo || !caminho ? null
    : caminho === 'DIRETO' ? 'Vai direto para o pedido, sem gastar créditos agora.'
      : `Previsto para ler ${caminho === 'PRINT' ? `o print: ${plural(saldo.creditosDoPrint, 'crédito', 'créditos')}` : `uma notícia: ${plural(saldo.creditosDoLink, 'crédito', 'créditos')}`} de ${inteiroComMilhar(saldo.disponivel)} disponíveis.`;

  const receber = async (escolher: () => Promise<FotoPronta | null>) => {
    setErroDoPrint(null);
    setErro(null);
    try {
      const foto = await escolher();
      if (!foto) return;
      if (aberta.current) setPrint(foto);
      else descartarPrints([foto]);
    } catch (e) {
      setErroDoPrint(e instanceof FotoRecusada ? e.message : textoDoErro(e));
    }
  };

  const seguir = (ideia: string) => { aoFechar(); router.push(enderecoComOver(ideia)); };
  const criar = async () => {
    if (lendo || motivo) return;
    if (caminho === 'DIRETO') { seguir(ideiaDeReferencia([nota])); return; }
    setLendo(true);
    setErro(null);
    try {
      const dados = new FormData();
      if (print) await anexarFoto(dados, print);
      else dados.append('link', link.trim());
      const { resumo } = await lerReferencia(dados);
      if (aberta.current) seguir(ideiaDeReferencia([resumo, nota]));
    } catch (e) {
      if (!aberta.current) return;
      if (caminho === 'LINK' && nota.trim() && LINK_SEM_LEITURA.includes(codigoApi(e) ?? '')) {
        avisar('O link não foi lido: o pedido leva só o seu texto.', 'atencao');
        seguir(ideiaDeReferencia([nota]));
        return;
      }
      setErro(e);
      setLendo(false);
    }
  };

  return (
    <Folha visivel titulo="Trazer um link ou print" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={lendo ? () => undefined : aoFechar}
      statusDoRodape={erro ? <MensagemErro erro={erro} texto={erroDeConexao(erro)
        ? `${textoDoErro(erro)} Se a leitura já tinha começado, ela pode ter sido cobrada: confira os créditos antes de repetir.`
        : textoDoErro(erro)} /> : undefined}
      rodape={<Botao rotulo="Criar a minha versão" Icone={Sparkles} carregando={lendo} desabilitado={!!motivo && !lendo} motivo={motivo ?? undefined} aoTocar={() => void criar()} />}>
      <Campo rotulo="Cole o link do Instagram, TikTok ou de uma notícia" valor={link} aoMudar={(t) => { setLink(t); setErro(null); }} maxLength={LINK_MAXIMO}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!lendo} />
      {saldo && !saldo.leImagem ? <Texto variante="pequeno">A leitura de print está desligada. Escreva abaixo do que se trata.</Texto>
        : print ? (
          <View style={estilos.print}>
            <Texto style={estilos.textoDoPrint} aria-live="polite">Print pronto para ler.</Texto>
            <IconeBotao Icone={X} rotulo="Tirar o print" desabilitado={lendo} motivo="Espere a leitura terminar." aoTocar={() => setPrint(null)} />
          </View>
        ) : (
          <AreaDeEnvio Icone={ImageUp} oQue="o print" botao="Escolher print" formatos="JPG ou PNG" limite="1 imagem" desabilitada={lendo} motivo="Espere a leitura terminar."
            erros={erroDoPrint ? [{ motivo: erroDoPrint }] : []}
            aoEscolher={() => void receber(() => escolherFoto('galeria', LIMITES_DA_IMAGEM_DO_POST))}
            aoSoltar={(arquivos) => void receber(async () => {
              const { fotos, recusa } = await prepararArquivosDeFoto(arquivos, LIMITES_DA_IMAGEM_DO_POST);
              if (recusa) throw new FotoRecusada(recusa);
              return fotos[0] ?? null;
            })} />
        )}
      <Campo rotulo="O que você gostou nele? (opcional)" valor={nota} aoMudar={setNota} maxLength={NOTA_MAXIMA} linhas={3} editable={!lendo} />
      <View style={estilos.notas}>
        <Texto variante="pequeno">{`Se o link não abrir para leitura, o ${NOME_DO_AGENTE} pede o print. O print vai ao provedor de IA e não é guardado: não envie um com dados de aluno.`}</Texto>
        {custo ? <Texto variante="pequeno" numerico aria-live="polite">{custo}</Texto> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  print: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textoDoPrint: { flex: 1 },
  notas: { gap: espaco(0.5) },
});

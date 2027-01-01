import { Image } from 'expo-image';
import { CircleCheck, Coins, ImageUp, PenLine, ShieldCheck, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { FotoPronta } from '../../aluno/atualizacao/fotos/prepararFoto';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { erroDaLegenda } from '../../dominio/aprenderComPosts';
import { plural } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { AreaDeEnvio, ErrosDoEnvio, type ErroDoEnvio } from '../../ui/AreaDeEnvio';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

const COMO_FUNCIONA = [
  { icone: PenLine, texto: `O ${NOME_DO_AGENTE} anota o seu jeito de falar, os assuntos, o formato e o que evitar. Ele não diz qual post foi melhor.` },
  { icone: ShieldCheck, texto: 'Nome de aluno, @ e telefone são retirados das legendas; confira se sobrou outro nome.' },
  { icone: Coins, texto: 'Gasta créditos: você vê o previsto antes de confirmar.' },
  { icone: CircleCheck, texto: 'Só passa a valer depois de “Usar nos meus posts”.' },
] as const;
const ESPERE = 'Espere a leitura terminar.';

/** O primeiro passo: um campo por legenda (legenda tem linha em branco, e um campo só não separaria) e os prints. */
export function PassoDosPosts({ legendas, prints, vagas, leImagem, travado, preparando, erros, aoMudarLegenda, aoTirarLegenda, aoEscolher, aoSoltar, aoTirarPrint }: {
  legendas: readonly string[];
  prints: readonly FotoPronta[];
  /** Quantos posts ainda cabem. */
  vagas: number;
  leImagem: boolean;
  travado: boolean;
  preparando: boolean;
  erros: readonly ErroDoEnvio[];
  aoMudarLegenda: (indice: number, texto: string) => void;
  aoTirarLegenda: (indice: number) => void;
  aoEscolher: () => void;
  aoSoltar: (arquivos: File[]) => void;
  aoTirarPrint: (indice: number) => void;
}) {
  const { cores } = useTema();
  return (
    <View style={estilos.corpo}>
      <ListaComIcones compacta itens={COMO_FUNCIONA} />
      <View role="group" aria-label="Legendas" style={estilos.grupo}>
        {legendas.map((legenda, i) => (
          <CampoQueCresce key={i} rotulo={`Legenda ${i + 1}`} valor={legenda} aoMudar={(t) => aoMudarLegenda(i, t)} linhas={2} maximoDeLinhas={8} editable={!travado}
            placeholder="Cole aqui a legenda de um post seu" erro={erroDaLegenda(legenda)}
            acao={legenda && !travado ? <IconeBotao Icone={X} rotulo={`Tirar a legenda ${i + 1}`} aoTocar={() => aoTirarLegenda(i)} /> : undefined} />
        ))}
      </View>
      {leImagem ? (
        <View role="group" aria-label="Prints" style={estilos.grupo}>
          <Texto variante="rotulo" aria-live="polite">{prints.length ? plural(prints.length, 'print escolhido', 'prints escolhidos') : 'Prints dos seus posts'}</Texto>
          {prints.length ? (
            <View role="list" style={estilos.prints}>
              {prints.map((p, i) => (
                <View key={i} role="listitem" style={estilos.print}>
                  <Image source={{ uri: p.uri }} contentFit="cover" contentPosition="top" accessibilityLabel={`Print ${i + 1}`}
                    style={[estilos.imagem, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]} />
                  <IconeBotao Icone={X} rotulo={`Tirar o print ${i + 1}`} desabilitado={travado} motivo={ESPERE} aoTocar={() => aoTirarPrint(i)} />
                </View>
              ))}
            </View>
          ) : null}
          {vagas > 0 ? (
            <AreaDeEnvio Icone={ImageUp} oQue="os prints" botao="Escolher prints" formatos="JPG ou PNG" limite={`até ${plural(vagas, 'imagem', 'imagens')}`} varios
              carregando={preparando} desabilitada={travado} motivo={ESPERE} erros={erros} aoEscolher={aoEscolher} aoSoltar={aoSoltar} />
          ) : <ErrosDoEnvio erros={erros} />}
          <Texto variante="pequeno">O print vai inteiro ao provedor de IA: não envie um com nome, foto ou dado de aluno. Legendas e prints não ficam guardados.</Texto>
        </View>
      ) : <Texto variante="pequeno">A leitura de print está desligada: cole as legendas. Elas vão ao provedor de IA e não ficam guardadas.</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1.5) },
  prints: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  print: { alignItems: 'center' },
  imagem: { width: 72, height: 96, borderWidth: 1, borderRadius: RAIO_CONTROLE },
});

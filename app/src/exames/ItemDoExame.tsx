import { Download, FileCheck, Pencil, Sparkles, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Exame } from '../api/exames';
import {
  avisoDaFaixa, contagemDeMarcadores, podeAlterarOExame, podeConferirOExame, rotuloDoArquivo, seloDoExame, textoDaFaixa, textoDoResultado, tituloDoExame,
} from '../dominio/exames';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Divisor } from '../ui/Divisor';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';

export interface AcoesDoExame {
  aoEditar: (e: Exame) => void;
  aoBaixar: (e: Exame) => void;
  aoConferir: (e: Exame) => void;
  aoApagar: (e: Exame) => void;
  aoLerComIa: (e: Exame) => void;
}

/**
 * Um exame na lista: data, laboratório, situação, os valores como o laudo traz (a faixa e o "Fora da faixa no laudo" só quando
 * o laudo os trouxe) e as ações que a pessoa pode fazer. O app nunca diz se um valor está alto, baixo ou normal.
 */
export function ItemDoExame({ exame, daEquipe, leituraPorIa, ocupado, ...acoes }: {
  exame: Exame; daEquipe: boolean; leituraPorIa: boolean;
  /** Uma ação em andamento (baixar, ler, conferir): os botões esperam. */
  ocupado: string | null;
} & AcoesDoExame) {
  const selo = seloDoExame(exame);
  const alteravel = podeAlterarOExame(exame, daEquipe);
  const lendo = ocupado === `ler:${exame.id}`;
  return (
    <View style={estilos.item}>
      <View style={estilos.topo}>
        <View style={estilos.titulo}>
          <Texto variante="subtitulo" nivel={3}>{tituloDoExame(exame)}</Texto>
          <Texto variante="pequeno">{[contagemDeMarcadores(exame), exame.temArquivo ? `${rotuloDoArquivo(exame)} anexado` : null].filter(Boolean).join(' · ')}</Texto>
        </View>
        <Selo texto={selo.texto} tipo={selo.tipo} />
      </View>
      {exame.marcadores.length > 0 ? (
        <View role="list" aria-label={`Valores do exame de ${tituloDoExame(exame)}`}>
          {exame.marcadores.map((m, i) => (
            <View key={m.id} role="listitem">
              {i > 0 ? <Divisor /> : null}
              <View style={estilos.marcador}>
                <View style={estilos.nome}>
                  <Texto variante="corpo">{m.nome}</Texto>
                  {textoDaFaixa(m) ? <Texto variante="pequeno">{textoDaFaixa(m)}</Texto> : null}
                </View>
                <View style={estilos.valor}>
                  <Texto variante="subtitulo" numerico>{textoDoResultado(m)}</Texto>
                  {avisoDaFaixa(m) ? <Selo texto={avisoDaFaixa(m) as string} tipo="atencao" /> : null}
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <View style={estilos.acoes}>
        {exame.temArquivo ? (
          <Botao rotulo="Baixar o original" rotuloAcessivel={`Baixar o original do exame de ${tituloDoExame(exame)}`} tipo="secundario" Icone={Download}
            aoTocar={() => acoes.aoBaixar(exame)} carregando={ocupado === `baixar:${exame.id}`} desabilitado={ocupado !== null} />
        ) : null}
        {exame.temArquivo && leituraPorIa && alteravel ? (
          <Botao rotulo="Ler com IA" rotuloAcessivel={`Ler o laudo do exame de ${tituloDoExame(exame)} com IA`} tipo="secundario" Icone={Sparkles}
            aoTocar={() => acoes.aoLerComIa(exame)} carregando={lendo} desabilitado={ocupado !== null} />
        ) : null}
        {alteravel ? <Botao rotulo="Editar" rotuloAcessivel={`Editar o exame de ${tituloDoExame(exame)}`} tipo="secundario" Icone={Pencil} aoTocar={() => acoes.aoEditar(exame)} desabilitado={ocupado !== null} /> : null}
        {podeConferirOExame(exame, daEquipe) ? (
          <Botao rotulo="Conferir" rotuloAcessivel={`Marcar o exame de ${tituloDoExame(exame)} como conferido`} tipo="acao" Icone={FileCheck}
            aoTocar={() => acoes.aoConferir(exame)} desabilitado={ocupado !== null} />
        ) : null}
        {alteravel ? <Botao rotulo="Apagar" rotuloAcessivel={`Apagar o exame de ${tituloDoExame(exame)}`} tipo="perigoTexto" Icone={Trash2} aoTocar={() => acoes.aoApagar(exame)} desabilitado={ocupado !== null} /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  item: { gap: espaco(2) },
  topo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco(2) },
  titulo: { flexShrink: 1, gap: espaco(0.25) },
  marcador: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: espaco(2), paddingVertical: espaco(1) },
  nome: { flexShrink: 1, gap: espaco(0.25) },
  valor: { alignItems: 'flex-end', gap: espaco(0.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});

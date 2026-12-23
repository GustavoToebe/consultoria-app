import { Download, Eye, FileCheck, Pencil, ScanText, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { Exame } from '../api/exames';
import {
  contagemDeMarcadores, podeAlterarOExame, podeConferirOExame, seloDoExame, textoDosArquivos, tituloDoExame,
} from '../dominio/exames';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { ValoresDoExame } from './ValoresDoExame';

export interface AcoesDoExame {
  aoEditar: (e: Exame) => void;
  /** O mesmo modal, só leitura: para quem não altera e para abrir os vários arquivos do laudo. */
  aoVer: (e: Exame) => void;
  aoBaixar: (e: Exame) => void;
  aoConferir: (e: Exame) => void;
  aoApagar: (e: Exame) => void;
  aoLerLaudo: (e: Exame) => void;
}

/**
 * Um exame na lista: data, laboratório, situação, os valores como o laudo traz (a faixa e o "Fora da faixa no laudo" só quando
 * o laudo os trouxe) e as ações que a pessoa pode fazer. O app nunca diz se um valor está alto, baixo ou normal.
 */
export function ItemDoExame({ exame, daEquipe, podeAlterar, podeLer, ocupado, ...acoes }: {
  exame: Exame; daEquipe: boolean;
  /** A leitura do laudo alcança os arquivos deste exame. */
  podeLer: boolean;
  /** A permissão de alterar (`EXAME_ALTERAR` na equipe); sem ela, a pessoa só vê e baixa. */
  podeAlterar: boolean;
  /** Uma ação em andamento (baixar, ler, conferir): os botões esperam. */
  ocupado: string | null;
} & AcoesDoExame) {
  const selo = seloDoExame(exame);
  const alteravel = podeAlterar && podeAlterarOExame(exame, daEquipe);
  const varios = exame.arquivos.length > 1;
  const lendo = ocupado === `ler:${exame.id}`;
  return (
    <View style={estilos.item}>
      <View style={estilos.topo}>
        <View style={estilos.titulo}>
          <Texto variante="subtitulo" nivel={3}>{tituloDoExame(exame)}</Texto>
          <Texto variante="pequeno">{[contagemDeMarcadores(exame), textoDosArquivos(exame)].filter(Boolean).join(' · ')}</Texto>
        </View>
        <Selo texto={selo.texto} tipo={selo.tipo} />
      </View>
      {exame.marcadores.length > 0 ? <ValoresDoExame exame={exame} /> : null}
      <View style={estilos.acoes}>
        {!alteravel || varios ? (
          <Botao rotulo={varios ? `Ver os ${exame.arquivos.length} arquivos` : 'Ver exame'} rotuloAcessivel={varios ? `Ver os ${exame.arquivos.length} arquivos do exame de ${tituloDoExame(exame)}` : `Ver exame de ${tituloDoExame(exame)}`}
            tipo="secundario" Icone={Eye} aoTocar={() => acoes.aoVer(exame)} desabilitado={ocupado !== null} />
        ) : null}
        {exame.arquivos.length === 1 ? (
          <Botao rotulo="Baixar o original" rotuloAcessivel={`Baixar o original do exame de ${tituloDoExame(exame)}`} tipo="secundario" Icone={Download}
            aoTocar={() => acoes.aoBaixar(exame)} carregando={ocupado === `baixar:${exame.id}`} desabilitado={ocupado !== null} />
        ) : null}
        {exame.arquivos.length > 0 && podeLer && alteravel ? (
          <Botao rotulo="Ler laudo" rotuloAcessivel={`Ler o laudo do exame de ${tituloDoExame(exame)}`} tipo="secundario" Icone={ScanText}
            aoTocar={() => acoes.aoLerLaudo(exame)} carregando={lendo} desabilitado={ocupado !== null} />
        ) : null}
        {alteravel ? <Botao rotulo="Editar" rotuloAcessivel={`Editar o exame de ${tituloDoExame(exame)}`} tipo="secundario" Icone={Pencil} aoTocar={() => acoes.aoEditar(exame)} desabilitado={ocupado !== null} /> : null}
        {podeAlterar && podeConferirOExame(exame, daEquipe) ? (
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
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});

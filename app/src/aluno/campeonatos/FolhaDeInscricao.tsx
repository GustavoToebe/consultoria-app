import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Desafio, MarcaDoDesafio } from '../../api/comunidadeTipos';
import { avisoAoParticipar, oQueVale } from '../../dominio/campeonatoDeMarca';
import { plural } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { MensagemDeErro } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

/** Entrar no campeonato de marca: ler as regras, saber quem vê o quê e aceitar. Monta só aberta (o aceite nasce desmarcado). */
export function FolhaDeInscricao({ desafio, marca, enviando, erro, aoParticipar, aoFechar }: {
  desafio: Desafio; marca: MarcaDoDesafio; enviando: boolean; erro: string | null; aoParticipar: () => void; aoFechar: () => void;
}) {
  const unidade = useUnidadeDeCarga();
  const [aceito, setAceito] = useState(false);
  return (
    <Folha visivel titulo="Participar do campeonato" subtitulo={desafio.titulo} aoFechar={() => { if (!enviando) aoFechar(); }}
      statusDoRodape={erro ? <MensagemDeErro erro={erro} /> : null}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={enviando} aoTocar={aoFechar} />
        <Botao rotulo="Participar" carregando={enviando} desabilitado={!aceito} motivo="Leia e aceite as regras." aoTocar={aoParticipar} />
      </>}>
      <View style={estilos.blocos}>
        <View style={estilos.bloco}>
          <Texto variante="secao" nivel={3}>Regras</Texto>
          <Texto variante="bloco">{`${marca.exercicioNome} · ${oQueVale(marca, unidade)}`}</Texto>
          <Texto>{desafio.descricao}</Texto>
          <Texto>{`Você tem ${plural(marca.tentativasMaximas, 'tentativa', 'tentativas')}, cada uma com um vídeo de até 30 segundos. A equipe confere o vídeo, e só a marca validada entra no placar.`}</Texto>
        </View>
        <View style={estilos.bloco}>
          <Texto variante="secao" nivel={3}>Quem vê</Texto>
          <Texto>{avisoAoParticipar(marca)}</Texto>
        </View>
        <CaixaSelecao rotulo="Li e aceito as regras" marcado={aceito} aoMudar={setAceito} desabilitado={enviando} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({ blocos: { gap: espaco(3) }, bloco: { gap: espaco(1) } });

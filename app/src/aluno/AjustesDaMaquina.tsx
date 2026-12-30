import { Ellipsis, Plus, SlidersHorizontal, X } from 'lucide-react-native';
import { useState, type Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { AJUSTES_MAXIMO, APELIDO_MAXIMO, NOME_DO_AJUSTE_MAXIMO, perfisDoFormulario, POSICAO_MAXIMA, type FormularioDaMontagem } from '../dominio/aparelho';
import { diferencasDoConflito, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { AJUSTES_COMUNS } from '../dominio/cargaEAjustes';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { CampoNumerico } from '../ui/Campos';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Alerta } from '../ui/Estados';
import { IconeBotao } from '../ui/IconeBotao';
import { ItemDeLista } from '../ui/ItemDeLista';
import { Texto } from '../ui/Texto';
import { LinhaDePosicao } from './TelasDosAjustes';

/**
 * A tela "Ajustes da máquina" da folha "Carga e ajustes": qual máquina, uma linha por posição (− e +; nome, total e remover no ⋯),
 * a linha da alavanca de resistência e, no topo, a máquina com duas versões. "Outro ajuste" e a alavanca são outras telas da folha.
 * O nome da máquina é opcional: a tela só o pede ao pôr a segunda ou em "Renomear".
 */
export function AjustesDaMaquina({ f, aoMudar, maquinas, maquinaId, nomeAutomatico, editando, aoEditar, erro, campoComErro, conflitos, aoEscolher, aoAdicionar, aoArquivar, aoResolver, aoAbrirOutro, aoAbrirAlavanca, podeTerAlavanca }: {
  f: FormularioDaMontagem;
  aoMudar: (parcial: Partial<FormularioDaMontagem>) => void;
  maquinas: readonly { id: string; apelido: string }[];
  /** Nulo = máquina nova, ainda fora da lista. */
  maquinaId: string | null;
  /** O nome que a máquina nova ganha se o aluno não der um ("Máquina 2"). */
  nomeAutomatico: string;
  /** O ajuste aberto no ⋯ (nome, total e remover); a folha o abre no que tem erro. */
  editando: number | null;
  aoEditar: (i: number | null) => void;
  /** Ajuste que não dá para gravar (sem nome, sem posição ou com o total menor que ela). */
  erro: string | null;
  campoComErro: Ref<TextInput>;
  conflitos: readonly AparelhoLocal[];
  aoEscolher: (id: string) => void;
  aoAdicionar: () => void;
  /** Nulo = não há o que arquivar. */
  aoArquivar: (() => void) | null;
  aoResolver: (a: AparelhoLocal, escolha: 'APARELHO' | 'SERVIDOR') => void;
  aoAbrirOutro: () => void;
  aoAbrirAlavanca: () => void;
  /** Halter e peso do corpo não têm a alavanca; a posição já salva aparece sempre. */
  podeTerAlavanca: boolean;
}) {
  const { cores } = useTema();
  const [renomeando, setRenomeando] = useState(false);
  const daAlavanca = perfisDoFormulario(f).find((p) => p.id === f.perfilId);
  const trocarDeMaquina = (trocar: () => void) => {
    setRenomeando(false);
    aoEditar(null);
    trocar();
  };
  const comNome = maquinaId ? renomeando : maquinas.length > 0;
  return (
    <>
      {conflitos.map((a) => (
        <View key={a.id} style={estilos.secao}>
          <Alerta tom="atencao" titulo={`"${a.apelido}" mudou em outro aparelho`} texto="Escolha qual versão do cadastro fica. As séries registradas não mudam.">
            {diferencasDoConflito(a).map((d) => (
              <View key={d.campo}>
                <Texto variante="rotulo">{d.campo}</Texto>
                <Texto variante="pequeno">Neste aparelho: {d.aqui}</Texto>
                <Texto variante="pequeno">No servidor: {d.servidor}</Texto>
              </View>
            ))}
            <View style={estilos.chips}>
              <Botao rotulo="Ficar com o deste aparelho" rotuloAcessivel={`Ficar com o ${a.apelido} deste aparelho`} tipo="secundario" tamanho="pequeno" aoTocar={() => aoResolver(a, 'APARELHO')} />
              <Botao rotulo="Ficar com o do servidor" rotuloAcessivel={`Ficar com o ${a.apelido} do servidor`} tipo="secundario" tamanho="pequeno" aoTocar={() => aoResolver(a, 'SERVIDOR')} />
            </View>
          </Alerta>
        </View>
      ))}

      {maquinas.length ? (
        <View style={estilos.secao}>
          <ChipsDeUmaOpcao rotulo="Qual máquina" opcoes={maquinas.map((m) => ({ valor: m.id, rotulo: m.id === maquinaId ? f.apelido.trim() || m.apelido : m.apelido }))} valor={maquinaId ?? ''}
            aoMudar={(id) => trocarDeMaquina(() => aoEscolher(id))} />
          {comNome ? (
            <Campo rotulo="Nome da máquina (opcional)" valor={f.apelido} maxLength={APELIDO_MAXIMO} placeholder={maquinaId ? 'Ex.: Perto da janela' : nomeAutomatico} aoMudar={(v) => aoMudar({ apelido: v })} />
          ) : null}
          <View style={estilos.chips}>
            {maquinaId ? <Botao rotulo="Outra máquina" tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={() => trocarDeMaquina(aoAdicionar)} /> : null}
            {maquinaId && !renomeando ? <Botao rotulo="Renomear" rotuloAcessivel="Renomear a máquina" tipo="fantasma" tamanho="pequeno" aoTocar={() => setRenomeando(true)} /> : null}
            {aoArquivar ? <Botao rotulo="Arquivar" rotuloAcessivel="Arquivar a máquina" tipo="fantasma" tamanho="pequeno" aoTocar={() => trocarDeMaquina(aoArquivar)} /> : null}
          </View>
        </View>
      ) : null}

      <View style={estilos.secao}>
        <Texto variante="rotulo" nivel={3} cor={cores.texto}>Posições</Texto>
        {f.ajustes.map((a, i) => {
          const trocar = (parcial: Partial<typeof a>) => aoMudar({ ajustes: f.ajustes.map((x, j) => (j === i ? { ...x, ...parcial } : x)) });
          const qual = a.nome.trim() || `ajuste ${i + 1}`;
          const aberto = editando === i;
          return (
            <LinhaDePosicao key={i} nome={a.nome.trim() || 'Sem nome'} rotulo={qual} detalhe={a.limite != null ? `de ${a.limite}` : null} valor={a.posicao} maximo={a.limite ?? POSICAO_MAXIMA} aoMudar={(posicao) => trocar({ posicao })}
              acao={<IconeBotao Icone={Ellipsis} rotulo={`Mais opções de ${qual}`} expandido={aberto} aoTocar={() => aoEditar(aberto ? null : i)} />}>
              {aberto ? (
                <View style={estilos.edicao}>
                  <Campo ref={campoComErro} rotulo="Nome do ajuste" rotuloAcessivel={`Nome do ajuste ${i + 1}`} valor={a.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} aoMudar={(v) => trocar({ nome: v })} />
                  <CampoNumerico rotulo="Total de posições (opcional)" rotuloAcessivel={`Total de posições de ${qual}`} inteiro valor={a.limite} aoMudar={(v) => trocar({ limite: v })} />
                  <View style={estilos.chips}>
                    <Botao rotulo="Remover" rotuloAcessivel={`Remover ${qual}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={() => { aoEditar(null); aoMudar({ ajustes: f.ajustes.filter((_, j) => j !== i) }); }} />
                  </View>
                </View>
              ) : null}
            </LinhaDePosicao>
          );
        })}
        {erro ? <MensagemDeErro erro={erro} /> : null}
        {f.ajustes.length < AJUSTES_MAXIMO ? (
          <View style={estilos.chips}>
            {AJUSTES_COMUNS.filter((n) => !f.ajustes.some((a) => a.nome === n)).map((n) => (
              <Botao key={n} rotulo={n} rotuloAcessivel={`Adicionar ajuste ${n}`} tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={() => aoMudar({ ajustes: [...f.ajustes, { nome: n, posicao: null, limite: null }] })} />
            ))}
            <Botao rotulo="Outro ajuste" tipo="acao" tamanho="pequeno" Icone={Plus} aoTocar={aoAbrirOutro} />
          </View>
        ) : null}
      </View>

      {podeTerAlavanca || f.perfis.length ? (
        <ItemDeLista titulo="Alavanca de resistência" detalhe={daAlavanca ? `Posição ${daAlavanca.rotulo}` : 'Não informada'} Icone={SlidersHorizontal} aoTocar={aoAbrirAlavanca} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1), marginBottom: espaco(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1) },
  edicao: { gap: espaco(1), paddingTop: espaco(1) },
});

import { Pencil, Plus, X } from 'lucide-react-native';
import { useState, type Ref } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import {
  AJUSTES_MAXIMO, APELIDO_MAXIMO, NOME_DO_AJUSTE_MAXIMO, perfilNovo, perfisDoFormulario, PERFIS_MAXIMO, POSICAO_MAXIMA, ROTULO_DO_PERFIL_MAXIMO, type FormularioDaMontagem,
} from '../dominio/aparelho';
import { diferencasDoConflito, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { AJUSTES_COMUNS } from '../dominio/cargaEAjustes';
import { novoUid } from '../dominio/uid';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { BotaoDePasso } from '../ui/AjusteDeCarga';
import { Botao } from '../ui/Botao';
import { Campo, MensagemDeErro } from '../ui/Campo';
import { CampoNumerico } from '../ui/Campos';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Alerta } from '../ui/Estados';
import { SecaoRecolhivel } from '../ui/SecaoRecolhivel';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

const SEM_POSICAO = '';

/**
 * A tela "Ajustes da máquina" da folha "Carga e ajustes": qual máquina, as posições (− e +), a alavanca de resistência recolhida
 * e, no topo, a máquina com duas versões. O nome é opcional: a tela só o pede ao pôr a segunda máquina ou em "Renomear".
 */
export function AjustesDaMaquina({ f, aoMudar, maquinas, maquinaId, nomeAutomatico, editando, aoEditar, erro, campoComErro, conflitos, aoEscolher, aoAdicionar, aoArquivar, aoResolver, podeTerAlavanca }: {
  f: FormularioDaMontagem;
  aoMudar: (parcial: Partial<FormularioDaMontagem>) => void;
  maquinas: readonly { id: string; apelido: string }[];
  /** Nulo = máquina nova, ainda fora da lista. */
  maquinaId: string | null;
  /** O nome que a máquina nova ganha se o aluno não der um ("Máquina 2"). */
  nomeAutomatico: string;
  /** O ajuste aberto (nome, posição digitada, total e remover); a folha o abre no que tem erro. */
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
  /** Halter e peso do corpo não têm a alavanca; a posição já salva aparece sempre. */
  podeTerAlavanca: boolean;
}) {
  const { cores } = useTema();
  const [renomeando, setRenomeando] = useState(false);
  const mostraAlavanca = podeTerAlavanca || f.perfis.length > 0;
  const [comAlavanca, setComAlavanca] = useState(f.perfis.length > 0);
  const [editandoPosicoes, setEditandoPosicoes] = useState(false);
  const perfis = perfisDoFormulario(f);
  const trocarDeMaquina = (trocar: () => void) => {
    setRenomeando(false);
    aoEditar(null);
    setEditandoPosicoes(false);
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
          const andar = (sentido: 1 | -1) => trocar({ posicao: Math.min(a.limite ?? POSICAO_MAXIMA, Math.max(0, (a.posicao ?? 0) + sentido)) });
          const aberto = editando === i;
          return (
            <View key={i} role="group" aria-label={qual} style={[estilos.ajuste, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <View style={estilos.linha}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${qual}`} aria-expanded={aberto} accessibilityState={{ expanded: aberto }} onPress={() => aoEditar(aberto ? null : i)}
                  style={(estado) => [estilos.nome, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
                  <Texto style={estilos.titulo}>{a.nome.trim() || 'Outro ajuste'}</Texto>
                  {a.limite != null ? <Texto variante="pequeno">de {a.limite}</Texto> : null}
                  <Pencil size={16} color={cores.textoSuave} strokeWidth={2} />
                </Pressable>
                <BotaoDePasso estreito sentido={-1} passo={1} textoDoPassoNaTela="1 posição" rotulo={qual} aoAjustar={andar} />
                <Texto numerico accessibilityLiveRegion="polite" accessibilityLabel={`${qual}: ${a.posicao ?? 'sem posição'}`} style={estilos.posicao}>{a.posicao ?? '—'}</Texto>
                <BotaoDePasso estreito sentido={1} passo={1} textoDoPassoNaTela="1 posição" rotulo={qual} aoAjustar={andar} />
              </View>
              {aberto ? (
                <View style={estilos.edicao}>
                  <Campo ref={campoComErro} rotulo="Nome do ajuste" rotuloAcessivel={`Nome do ajuste ${i + 1}`} valor={a.nome} maxLength={NOME_DO_AJUSTE_MAXIMO} aoMudar={(v) => trocar({ nome: v })} />
                  <View style={estilos.linhaDosNumeros}>
                    <View style={estilos.campo}><CampoNumerico rotulo="Posição" rotuloAcessivel={`Posição de ${qual}`} inteiro valor={a.posicao} aoMudar={(v) => trocar({ posicao: v })} /></View>
                    <View style={estilos.campo}><CampoNumerico rotulo="De (opcional)" rotuloAcessivel={`Total de posições de ${qual}`} inteiro valor={a.limite} aoMudar={(v) => trocar({ limite: v })} /></View>
                  </View>
                  <View style={estilos.chips}>
                    <Botao rotulo="Remover" rotuloAcessivel={`Remover ${qual}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={() => { aoEditar(null); aoMudar({ ajustes: f.ajustes.filter((_, j) => j !== i) }); }} />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
        {erro ? <MensagemDeErro erro={erro} /> : null}
        {f.ajustes.length < AJUSTES_MAXIMO ? (
          <View style={estilos.chips}>
            {[...AJUSTES_COMUNS.filter((n) => !f.ajustes.some((a) => a.nome === n)), ''].map((n) => (
              <Botao key={n} rotulo={n || 'Outro ajuste'} rotuloAcessivel={`Adicionar ajuste ${n || 'de outro nome'}`} tipo="acao" tamanho="pequeno" Icone={Plus}
                aoTocar={() => { if (!n) aoEditar(f.ajustes.length); aoMudar({ ajustes: [...f.ajustes, { nome: n, posicao: null, limite: null }] }); }} />
            ))}
          </View>
        ) : null}
      </View>

      {mostraAlavanca ? <View style={[estilos.ajuste, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
        <SecaoRecolhivel titulo="Alavanca de resistência" seta="na-borda" aberta={comAlavanca} aoMudar={setComAlavanca}>
          {perfis.length ? (
            <ChipsDeUmaOpcao rotulo="Posição nesta série" opcoes={[...perfis.map((p) => ({ valor: p.id, rotulo: p.rotulo })), { valor: SEM_POSICAO, rotulo: 'Não informar' }]}
              valor={f.perfilId ?? SEM_POSICAO} aoMudar={(v) => aoMudar({ perfilId: v === SEM_POSICAO ? null : v })} />
          ) : <Texto variante="pequeno">Use a numeração ou o nome que está na alavanca.</Texto>}
          {editandoPosicoes ? f.perfis.map((p, i) => (
            <View key={p.id} style={estilos.linhaDosNumeros}>
              <View style={estilos.campo}>
                <Campo rotulo={`Nome da posição ${i + 1}`} valor={p.rotulo} maxLength={ROTULO_DO_PERFIL_MAXIMO}
                  aoMudar={(v) => aoMudar({ perfis: f.perfis.map((x) => (x.id === p.id ? { ...x, rotulo: v } : x)) })} />
              </View>
              <Botao rotulo="Remover" rotuloAcessivel={`Remover a posição ${i + 1}`} tipo="fantasma" tamanho="pequeno" aoTocar={() => aoMudar({ perfis: f.perfis.filter((x) => x.id !== p.id) })} />
            </View>
          )) : null}
          <View style={estilos.chips}>
            {f.perfis.length < PERFIS_MAXIMO ? (
              <Botao rotulo="Adicionar posição" tipo="acao" tamanho="pequeno" Icone={Plus}
                aoTocar={() => { setEditandoPosicoes(true); aoMudar({ perfis: [...f.perfis, perfilNovo(f.perfis, novoUid())] }); }} />
            ) : null}
            {f.perfis.length && !editandoPosicoes ? <Botao rotulo="Editar posições" tipo="fantasma" tamanho="pequeno" aoTocar={() => setEditandoPosicoes(true)} /> : null}
          </View>
        </SecaoRecolhivel>
        {comAlavanca ? null : <Texto variante="pequeno" style={estilos.explicacao}>Só para máquina que tem essa alavanca</Texto>}
      </View> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1), marginBottom: espaco(3) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1) },
  ajuste: { borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  nome: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: espaco(0.75), borderRadius: espaco(1) },
  titulo: { fontFamily: fontes.semi, flexShrink: 1 },
  posicao: { fontFamily: fontes.semi, fontSize: 18, lineHeight: 24, minWidth: 32, textAlign: 'center' },
  edicao: { gap: espaco(1), paddingTop: espaco(1) },
  linhaDosNumeros: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
  campo: { flex: 1, minWidth: 0 },
  explicacao: { paddingBottom: espaco(0.75) },
});

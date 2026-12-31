import { Check } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { usarEstiloDoElo } from '../../api/gamificacao';
import type { EstiloDoElo, ResumoDaGamificacao } from '../../api/gamificacaoTipos';
import { estiloDoElo, ESTILOS_DO_ELO } from '../../dominio/estilosDoElo';
import { nomeDaPatente } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PatenteComEnfeites } from '../../ui/EnfeitesDaPatente';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Três por linha na folha do PC; duas no celular. */
const colunas = (largura: number) => (largura >= 480 ? 3 : 2);

/** Os estilos que este aluno pode usar, na ordem do catálogo. */
export const estilosLiberados = (resumo: ResumoDaGamificacao) => ESTILOS_DO_ELO.filter((e) => e.id === 'LAPIDADO' || resumo.estilosDoElo?.includes(e.id));

/**
 * "Estilo do elo": o aluno vê o próprio elo, na divisão de agora, em cada estilo liberado pela consultoria, e salva um. Só o
 * desenho muda. A escolha só vale ao salvar: as setas do teclado passeiam pelos estilos sem gravar nada.
 */
export function FolhaDoEstiloDoElo({ aberta, resumo, online, aoSalvar, aoRecusar, aoFechar }: {
  aberta: boolean;
  resumo: ResumoDaGamificacao;
  online: boolean;
  aoSalvar: (estilo: EstiloDoElo) => void;
  /** A consultoria desligou o estilo com a folha aberta: a lista precisa vir de novo. */
  aoRecusar: () => void;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [escolhido, setEscolhido] = useState<EstiloDoElo | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<{ texto: string; erro: unknown } | null>(null);
  const opcoes = estilosLiberados(resumo);
  const salvo = estiloDoElo(resumo.estiloDoElo);
  const atual = opcoes.some((e) => e.id === escolhido) ? escolhido! : salvo;

  const fechar = () => {
    if (salvando) return;
    setEscolhido(null);
    setFalha(null);
    aoFechar();
  };
  const salvar = async () => {
    setSalvando(true);
    setFalha(null);
    try {
      await usarEstiloDoElo(atual);
      aoSalvar(atual);
      avisar('Estilo do elo salvo', 'sucesso');
      setEscolhido(null);
      aoFechar();
    } catch (erro) {
      const desligado = codigoApi(erro) === 'ESTILO_DO_ELO_INDISPONIVEL';
      setFalha({ texto: desligado ? 'Sua consultoria desligou este estilo. Escolha outro.' : textoDoErro(erro), erro });
      if (desligado) aoRecusar();
    } finally {
      setSalvando(false);
    }
  };
  const motivo = !online ? 'Sem conexão: salvar precisa de internet.' : atual === salvo ? 'Este já é o seu estilo.' : undefined;

  return (
    <Folha
      visivel={aberta}
      titulo="Estilo do elo"
      aoFechar={fechar}
      statusDoRodape={falha ? <MensagemErro texto={falha.texto} erro={falha.erro} /> : null}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} aoTocar={fechar} />
          <Botao rotulo="Salvar estilo" carregando={salvando} desabilitado={!!motivo} motivo={motivo} aoTocar={() => void salvar()} />
        </>
      )}
    >
      <Texto variante="suave">
        {`Muda só o desenho: ${nomeDaPatente(resumo.patente)}, o XP e as regras continuam iguais. Seus colegas também veem o estilo que você salvar.`}
      </Texto>
      <Opcoes opcoes={opcoes} atual={atual} patente={resumo.patente} travado={salvando} aoEscolher={(e) => { setEscolhido(e); setFalha(null); }} />
      {opcoes.length < ESTILOS_DO_ELO.length ? <Texto variante="pequeno">Aqui aparecem os estilos que a sua consultoria deixou ligados.</Texto> : null}
    </Folha>
  );
}

function Opcoes({ opcoes, atual, patente, travado, aoEscolher }: {
  opcoes: typeof ESTILOS_DO_ELO; atual: EstiloDoElo; patente: ResumoDaGamificacao['patente']; travado: boolean; aoEscolher: (e: EstiloDoElo) => void;
}) {
  const { cores } = useTema();
  const radios = useRef<(View | null)[]>([]);
  // O `radiogroup` da APG, como na `FaixaDeEstilos`: só o escolhido no Tab, setas movem foco e escolha, Espaço escolhe.
  const aoTeclar = (i: number) => (e: { key: string; preventDefault: () => void }) => {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, ' ': 0 }[e.key];
    if (passo === undefined) return;
    e.preventDefault();
    if (travado) return;
    const novo = (i + passo + opcoes.length) % opcoes.length;
    aoEscolher(opcoes[novo]!.id);
    radios.current[novo]?.focus();
  };
  return (
    <View role="radiogroup" aria-label="Estilo do elo">
      <Grade colunas={colunas} ultimaLinha="esticar">
        {opcoes.map(({ id, rotulo }, i) => {
          const escolhido = id === atual;
          return (
            <Pressable key={id} ref={(no) => { radios.current[i] = no; }} accessibilityRole="radio" accessibilityState={{ checked: escolhido, disabled: travado }}
              aria-checked={escolhido} accessibilityLabel={rotulo} tabIndex={escolhido ? 0 : -1} disabled={travado} onPress={() => aoEscolher(id)}
              {...({ onKeyDown: aoTeclar(i) } as object)}
              style={(e) => [estilos.opcao, {
                backgroundColor: escolhido ? cores.sobre : sobre(e) ? cores.superficie2 : cores.superficie,
                borderColor: escolhido ? cores.bordaCampo : cores.divisor,
              }]}>
              <PatenteComEnfeites patente={patente} estilo={id} tamanho={96} />
              <View style={estilos.nome}>
                {escolhido ? <Check size={16} color={cores.texto} strokeWidth={3} aria-hidden /> : null}
                <Texto style={escolhido ? estilos.semi : null}>{rotulo}</Texto>
              </View>
            </Pressable>
          );
        })}
      </Grade>
    </View>
  );
}

const estilos = StyleSheet.create({
  opcao: { alignItems: 'center', gap: espaco(0.5), padding: espaco(1), borderWidth: 2, borderRadius: RAIO },
  nome: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 24 },
  semi: { fontFamily: fontes.semi },
});

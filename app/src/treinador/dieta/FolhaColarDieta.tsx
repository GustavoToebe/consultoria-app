import { ClipboardPaste, Replace, Salad, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Alimento, ConteudoDieta, Refeicao } from '../../api/tipos';
import {
  alimentoUnicoPeloNome, chaveDoAlimento, lerDietaDeTexto, modoDeTrazerDieta, quantidadeNaPrevia, REFEICOES_POR_SECAO, refeicoesQueCabem, rotuloDeTrazerDieta,
  textoDoResumoDaDieta, type LeituraDaDieta,
} from '../../dominio/importarDietaDeTexto';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useDicionarioDoColar } from '../importacao/useDicionarioDoColar';
import { LIMITE_DO_TEXTO_COLADO } from '../treino/FolhaImportarDeTexto';
import { FolhaAlimentos } from './FolhaAlimentos';

const EXEMPLO = 'Refeição 1 – Café da manhã (07:00)\n2 ovos\n100 g Pão integral\n1 colher de sopa de azeite\n\nAlmoço\nArroz branco – 150g\nFrango grelhado 120 g\nOu: Tilápia 150 g';

const COMO_COLAR: ItemComIcone[] = [
  { icone: ClipboardPaste, texto: 'Copie a dieta do PDF, do Google Docs, do Word ou do WhatsApp e cole aqui.' },
  { icone: Utensils, texto: 'Reconhecemos refeições (Café da manhã, Refeição 1, Almoço 12:30...).' },
  { icone: Salad, texto: 'Reconhecemos alimentos como “100 g Arroz”, “Arroz – 100g” ou “2 ovos”.' },
  { icone: Replace, texto: '“Ou: …” vira substituição.' },
];

/**
 * Colar dieta (Docs / PDF): o treinador cola o texto copiado de um PDF, Google Docs, Word ou WhatsApp e vê, na hora, o que
 * o sistema entendeu (refeições, alimentos, o que ficou sem vínculo com a biblioteca). "Trazer para o editor" só mexe no
 * rascunho (o editor oferece Desfazer e só salva quando o treinador mandar). O texto fica só nesta tela: nem em log nem no aparelho.
 */
export function FolhaColarDieta({
  conteudo,
  refeicoesDaSecao,
  variacaoAberta,
  alimentos,
  bibliotecaCarregando = false,
  bibliotecaIndisponivel = false,
  aoFechar,
  aoTrazer,
}: {
  conteudo: ConteudoDieta;
  /** Quantas refeições a seção aberta já tem (acrescentar respeita o limite de 12). */
  refeicoesDaSecao: number;
  /** Rótulo da variação aberta, quando há: o "Adicionar ao plano" acrescenta nela. */
  variacaoAberta: string | null;
  alimentos: Alimento[];
  bibliotecaCarregando?: boolean;
  bibliotecaIndisponivel?: boolean;
  aoFechar: () => void;
  aoTrazer: (lida: LeituraDaDieta) => void;
}) {
  const [texto, setTexto] = useState('');
  // O dicionário da consultoria (A1, 21/12): o termo que ela já ensinou liga sozinho; o "Corrigir" de um item sem vínculo ensina.
  const dicionario = useDicionarioDoColar('ALIMENTO', chaveDoAlimento, alimentos, alimentoUnicoPeloNome);
  const [corrigindo, setCorrigindo] = useState<string | null>(null);
  const leitura = lerDietaDeTexto(texto, alimentos, dicionario.dicionario);
  const temTexto = texto.trim().length > 0;
  const comAlimento = leitura.resumo.alimentos > 0;
  const acrescenta = modoDeTrazerDieta(conteudo, leitura) === 'ADICIONAR';
  const rotulo = rotuloDeTrazerDieta(conteudo, leitura);
  const cabem = refeicoesQueCabem(refeicoesDaSecao, leitura);
  const semEspaco = acrescenta && comAlimento && cabem === 0;
  const secoes: { rotulo: string | null; refeicoes: Refeicao[] }[] = leitura.variacoes.length
    ? leitura.variacoes.map((v) => ({ rotulo: v.rotulo, refeicoes: v.refeicoes }))
    : [{ rotulo: null, refeicoes: leitura.refeicoes }];

  return (
    <Folha
      visivel
      titulo="Colar dieta (Docs / PDF)"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={rotulo} aoTocar={() => { aoTrazer(leitura); dicionario.ensinarCorrecoes(); }} desabilitado={!comAlimento || semEspaco}
            motivo={semEspaco ? `O dia já tem ${REFEICOES_POR_SECAO} refeições, o limite.` : temTexto ? 'Nenhum alimento foi reconhecido neste texto.' : 'Cole o texto da dieta primeiro.'} />
        </>
      }>
      <ListaComIcones itens={COMO_COLAR} />
      <Campo
        rotulo="Texto da dieta"
        valor={texto}
        aoMudar={setTexto}
        linhas={10}
        maxLength={LIMITE_DO_TEXTO_COLADO}
        placeholder={EXEMPLO}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {bibliotecaIndisponivel ? (
        <Alerta tom="atencao" texto="Sem acesso à biblioteca de alimentos: os alimentos entram só com o nome, sem vínculo e sem kcal." />
      ) : bibliotecaCarregando ? (
        <Texto variante="suave">Carregando a biblioteca de alimentos para ligar os nomes…</Texto>
      ) : null}
      {temTexto ? (
        <View style={estilos.bloco} testID="resumo-da-dieta" accessibilityLiveRegion="polite">
          <Texto variante="bloco" nivel={2}>{comAlimento ? textoDoResumoDaDieta(leitura.resumo) : 'Nada reconhecido ainda'}</Texto>
          {comAlimento ? (
            <Texto variante="suave">
              {leitura.resumo.semVinculo > 0
                ? `${leitura.resumo.semVinculo} sem vínculo com a biblioteca: ${leitura.resumo.semVinculo === 1 ? 'vai' : 'vão'} com o nome do texto e sem kcal; troque pelo da biblioteca ou informe os valores no editor.`
                : 'Todos os alimentos foram ligados à biblioteca, com kcal e macros.'}
              {leitura.resumo.orientacoes > 0 ? ` ${leitura.resumo.orientacoes === 1 ? '1 orientação entra' : `${leitura.resumo.orientacoes} orientações entram`} nos Complementos.` : ''}
            </Texto>
          ) : <Texto variante="suave">Ponha o nome da refeição numa linha e os alimentos nas seguintes, um por linha, com a quantidade (ex.: “Almoço” e “Arroz – 150 g”).</Texto>}
        </View>
      ) : null}
      {comAlimento && acrescenta ? (
        <Texto variante="suave">{`O plano já tem alimentos: as refeições do texto entram no fim${variacaoAberta ? ` da variação “${variacaoAberta}”` : ''}.`}</Texto>
      ) : null}
      {comAlimento && rotulo === 'Trocar as refeições do plano' ? (
        <Alerta tom="atencao" texto="O texto traz variações por dia: as refeições do plano serão trocadas pelas do texto. Dá para desfazer." />
      ) : null}
      {acrescenta && comAlimento && cabem > 0 && cabem < leitura.refeicoes.length ? (
        <Alerta tom="atencao" texto={`Cabem só ${cabem} das ${leitura.refeicoes.length} refeições (limite de ${REFEICOES_POR_SECAO} por dia): as últimas ficam de fora.`} />
      ) : null}
      {comAlimento ? leitura.avisos.map((a) => <Alerta key={a} tom="atencao" texto={a} />) : null}
      {secoes.map((s, si) => (
        <View key={s.rotulo ?? si} style={estilos.secao}>
          {s.rotulo ? <Texto variante="bloco" nivel={3}>{s.rotulo}</Texto> : null}
          {s.refeicoes.map((r) => (
            <View key={r.uid} style={estilos.refeicao} testID="refeicao-lida">
              <Texto variante="bloco" nivel={3}>{r.horario ? `${r.nome} · ${r.horario}` : r.nome}</Texto>
              {r.opcoes[0].itens.map((i) => (
                <View key={i.uid} style={estilos.alimento} testID="alimento-lido">
                  <View style={estilos.linha}>
                    <Texto style={estilos.nome}>{`${i.nome} · ${quantidadeNaPrevia(i)}`}</Texto>
                    {i.alimentoId ? null : <Selo texto="Sem vínculo" tipo="neutro" />}
                    {i.alimentoId || alimentos.length === 0 ? null : (
                      <Botao rotulo="Corrigir" rotuloAcessivel={`Corrigir ${i.nome}`} tipo="secundario" tamanho="pequeno" aoTocar={() => setCorrigindo(i.nome)} />
                    )}
                  </View>
                  {i.observacao ? <Texto variante="suave">{i.observacao}</Texto> : null}
                </View>
              ))}
              {r.observacao ? <Texto variante="suave">{`Obs.: ${r.observacao}`}</Texto> : null}
            </View>
          ))}
        </View>
      ))}
      {dicionario.corrigiu && dicionario.podeEnsinar ? (
        <Interruptor rotulo="Lembrar para as próximas vezes" valor={dicionario.lembrar} aoMudar={dicionario.setLembrar}
          ajuda="A consultoria passa a reconhecer esses termos no Colar e na importação assistida." />
      ) : null}
      {leitura.ignoradas.length ? (
        <View style={estilos.bloco}>
          <Texto variante="suave">Linhas que não viraram nada: {leitura.ignoradas.map((l) => `“${l}”`).join(', ')}.</Texto>
        </View>
      ) : null}
      {corrigindo !== null ? (
        <FolhaAlimentos titulo="Corrigir alimento" explicacao={`Escolha o alimento da biblioteca para “${corrigindo}”.`} alimentos={alimentos}
          buscaInicial={corrigindo} aoFechar={() => setCorrigindo(null)}
          aoEscolher={(a) => { dicionario.corrigir(corrigindo, a); setCorrigindo(null); }} />
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 4 },
  secao: { gap: espaco(1) },
  refeicao: { gap: espaco(1) },
  alimento: { gap: 2, paddingLeft: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  nome: { flexShrink: 1 },
});

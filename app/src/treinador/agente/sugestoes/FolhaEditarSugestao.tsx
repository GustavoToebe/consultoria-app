import { useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { aceitarSugestaoDoAgente } from '../../../api/rotas';
import type { SugestaoDoAgente } from '../../../api/tipos';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { erroDoCombinado, OPCOES_DE_SECAO, recusaDoCombinado, TEXTO_MAXIMO_DO_COMBINADO } from '../../../dominio/comoEuTrabalho';
import { espaco } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { Escolha } from '../../../ui/Escolha';
import { MensagemErro } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { ContadorDeCaracteres } from '../../dieta/ContadorDeCaracteres';

const ID_DO_CONTADOR = 'contador-do-combinado';
const NO_CAMPO = new Set(['AGENTE_INVALIDO', 'AGENTE_PREFERENCIA_REPETIDA']);

/** O "Editar" da sugestão: ajusta o texto ou a seção e já aceita. */
export function FolhaEditarSugestao({ sugestao, aoFechar, aoSalvar, aoFalhar, desligou }: {
  sugestao: SugestaoDoAgente; aoFechar: () => void; aoSalvar: (s: SugestaoDoAgente) => void;
  /** Verdadeiro = quem abriu já resolveu (a sugestão foi decidida em outro lugar) e fechou a folha. */
  aoFalhar: (e: unknown) => boolean; desligou: (e: unknown) => boolean;
}) {
  const [texto, setTexto] = useState(sugestao.texto);
  const [secao, setSecao] = useState(sugestao.secao);
  const [salvando, setSalvando] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campo = useRef<TextInput>(null);
  const { fechar, aviso } = useFecharComAviso(true, texto.trim() !== sugestao.texto || secao !== sugestao.secao, aoFechar);
  const doServidor = erro && NO_CAMPO.has(codigoApi(erro) ?? '') ? textoDoErro(erro) : null;
  const noTexto = doServidor ?? (tentou || texto.length > TEXTO_MAXIMO_DO_COMBINADO ? erroDoCombinado(texto) : null);

  const salvar = () => {
    if (salvando) return;
    setTentou(true);
    if (erroDoCombinado(texto)) { campo.current?.focus(); return; }
    setSalvando(true);
    setErro(null);
    aceitarSugestaoDoAgente(sugestao.id, { secao, texto: texto.trim() }).then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      if (!desligou(e) && !aoFalhar(e)) setErro(e);
    });
  };

  return (
    <Folha visivel titulo="Editar sugestão" aoFechar={salvando ? () => undefined : fechar}
      statusDoRodape={erro && !doServidor ? <MensagemErro texto={recusaDoCombinado(codigoApi(erro), textoDoErro(erro))} erro={erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} motivo="Guardando o combinado." aoTocar={fechar} />
        <Botao rotulo="Guardar combinado" carregando={salvando} aoTocar={salvar} />
      </>}>
      <View style={estilos.campo}>
        <Campo ref={campo} rotulo="Combinado" valor={texto} aoMudar={(t) => { setTexto(t); setErro(null); }} linhas={3} erro={noTexto}
          ajuda="Vale para toda a consultoria. Não escreva nome, contato nem dado de aluno."
          ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `${texto.length} de ${TEXTO_MAXIMO_DO_COMBINADO} caracteres` }} />
        <ContadorDeCaracteres usados={texto.length} maximo={TEXTO_MAXIMO_DO_COMBINADO} nativeID={ID_DO_CONTADOR} />
      </View>
      <Escolha rotulo="Seção" opcoes={OPCOES_DE_SECAO} valor={secao} aoMudar={setSecao} chips />
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({ campo: { gap: espaco(1) } });

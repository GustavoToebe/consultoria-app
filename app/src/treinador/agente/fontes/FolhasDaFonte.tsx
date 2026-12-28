import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alterarFonte, corrigirTrechoDaFonte } from '../../../api/rotas';
import type { FonteDoAgente, TrechoDaFonte } from '../../../api/tipos';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { NOME_MAXIMO_DA_FONTE, TITULO_MAXIMO_DO_TRECHO, TRECHO_MAXIMO } from '../../../dominio/fontesDoAgente';
import { inteiroComMilhar } from '../../../dominio/formatos';
import { espaco, LARGURA_FOLHA_LARGA } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Campo } from '../../../ui/Campo';
import { CampoQueCresce } from '../../../ui/CampoQueCresce';
import { MensagemErro } from '../../../ui/Estados';
import { separarErros } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { ContadorDeCaracteres } from '../../dieta/ContadorDeCaracteres';
import { ehConflito } from '../agente';
import { corpoDaFonte } from './useFontes';

const CONFLITO = 'Esta fonte mudou em outro lugar. O que você escreveu está aqui: confira e salve de novo.';

/** Salvar de uma folha: um envio por vez; no conflito a tela relê e o texto digitado fica. Desligado, quem chama fecha tudo. */
function useSalvar<T>(enviar: () => Promise<T>, aoSalvar: (r: T) => void | Promise<void>, aoConflito: () => void, desligou: (e: unknown) => boolean) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const salvar = () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    enviar().then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      if (desligou(e)) return;
      if (ehConflito(e)) aoConflito();
      setErro(e);
    });
  };
  return { salvar, salvando, erro, limpar: () => setErro(null) };
}
const lerErros = (erro: unknown, naTela: string[]) => (erro ? separarErros(erro, naTela, ehConflito(erro) ? CONFLITO : undefined) : { campos: {} as Record<string, string>, geral: null });

interface Comum { fonte: FonteDoAgente; aoFechar: () => void; aoConflito: () => void; desligou: (e: unknown) => boolean }

export function FolhaRenomear({ fonte, aoFechar, aoSalvar, aoConflito, desligou }: Comum & { aoSalvar: (f: FonteDoAgente) => void }) {
  const [nome, setNome] = useState(fonte.nome);
  const [tentou, setTentou] = useState(false);
  const alterado = nome.trim() !== fonte.nome;
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);
  const envio = useSalvar(() => alterarFonte(fonte.id, { ...corpoDaFonte(fonte), nome: nome.trim() }), aoSalvar, aoConflito, desligou);
  const { campos, geral } = lerErros(envio.erro, ['nome']);
  const salvar = () => {
    setTentou(true);
    if (!nome.trim()) return;
    if (alterado) envio.salvar(); else aoFechar();
  };
  return (
    <Folha visivel titulo="Renomear fonte" aoFechar={envio.salvando ? () => undefined : fechar}
      statusDoRodape={geral ? <MensagemErro texto={geral} erro={envio.erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={envio.salvando} motivo="Salvando o nome." aoTocar={fechar} />
        <Botao rotulo="Salvar nome" carregando={envio.salvando} aoTocar={salvar} />
      </>}>
      <Campo rotulo="Nome" valor={nome} aoMudar={(t) => { setNome(t); envio.limpar(); }} maxLength={NOME_MAXIMO_DA_FONTE} returnKeyType="done" onSubmitEditing={salvar}
        erro={campos.nome ?? (tentou && !nome.trim() ? 'Escreva o nome.' : null)} />
      {aviso}
    </Folha>
  );
}

const ID_DO_CONTADOR = 'contador-do-trecho';

export function FolhaDoTrecho({ fonte, trecho, aoFechar, aoSalvar, aoConflito, desligou }: Comum & { trecho: TrechoDaFonte; aoSalvar: (t: TrechoDaFonte) => Promise<void> }) {
  const [titulo, setTitulo] = useState(trecho.titulo ?? '');
  const [texto, setTexto] = useState(trecho.texto);
  const [tentou, setTentou] = useState(false);
  const alterado = titulo.trim() !== (trecho.titulo ?? '') || texto !== trecho.texto;
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);
  // A versão é a do trecho na tela: depois de um conflito, a que a releitura trouxe.
  const envio = useSalvar(() => corrigirTrechoDaFonte(fonte.id, trecho.id, { versao: trecho.versao, titulo: titulo.trim() || null, texto }), aoSalvar, aoConflito, desligou);
  const { campos, geral } = lerErros(envio.erro, ['titulo', 'texto']);
  const passou = texto.length > TRECHO_MAXIMO;
  const doTexto = campos.texto ?? (tentou && !texto.trim() ? 'Escreva o texto. Para tirar tudo, exclua a fonte.' : passou ? `O trecho pode ter até ${inteiroComMilhar(TRECHO_MAXIMO)} caracteres.` : null);
  const salvar = () => {
    setTentou(true);
    if (!texto.trim() || passou) return;
    if (alterado) envio.salvar(); else aoFechar();
  };
  return (
    <Folha visivel titulo="Editar trecho" subtitulo={trecho.pagina ? `Página ${trecho.pagina}` : undefined} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={envio.salvando ? () => undefined : fechar}
      statusDoRodape={geral ? <MensagemErro texto={geral} erro={envio.erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={envio.salvando} motivo="Salvando o trecho." aoTocar={fechar} />
        <Botao rotulo="Salvar trecho" carregando={envio.salvando} aoTocar={salvar} />
      </>}>
      <Campo rotulo="Título (opcional)" valor={titulo} aoMudar={(t) => { setTitulo(t); envio.limpar(); }} maxLength={TITULO_MAXIMO_DO_TRECHO} erro={campos.titulo} />
      <View style={estilos.campo}>
        <CampoQueCresce rotulo="Texto" valor={texto} aoMudar={(t) => { setTexto(t); envio.limpar(); }} linhas={8} maximoDeLinhas={18} erro={doTexto}
          ajuda="Tire nome, contato ou qualquer dado de aluno. O texto passa pela mesma limpeza ao salvar."
          ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `${texto.length} de ${TRECHO_MAXIMO} caracteres` }} />
        <ContadorDeCaracteres usados={texto.length} maximo={TRECHO_MAXIMO} nativeID={ID_DO_CONTADOR} />
      </View>
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({ campo: { gap: espaco(1) } });

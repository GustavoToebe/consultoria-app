import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dataParaTela } from '../../dominio/formatos';
import { TERMO_DO_APELIDO_MAXIMO } from '../../dominio/dicionarioDoColar';
import { filtrarDicionario, rotuloDoTipoDoApelido, textoDoErroDaImportacao, TIPOS_DO_DICIONARIO, type TipoDoDicionario } from '../../dominio/importacaoAssistida';
import { editarApelido, ensinarApelido, listarApelidos, removerApelido, type ApelidoDto } from '../../servicos/importacaoAssistida';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

const FILTROS: { valor: TipoDoDicionario | null; rotulo: string }[] = [{ valor: null, rotulo: 'Todos' }, ...TIPOS_DO_DICIONARIO];

/**
 * Dicionário da consultoria: os termos que os editores, a importação assistida e os exames consultam ("Supino máq." → o
 * exercício certo), separados por tipo, com busca, "Novo termo", editar e remover. Ler pede `ALUNO_LER` e mudar
 * `ALUNO_ALTERAR`, como a API. Marcador é só o nome: nada de faixa, alto ou baixo.
 * shortcut: lista inteira sem página (a API devolve tudo); trocar quando o dicionário de uma consultoria passar de ~500 termos.
 */
export function DicionarioDaImportacao() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const lista = useCarregar('apelidos', () => listarApelidos());
  const [remover, setRemover] = useState<ApelidoDto | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);
  // `null` = fechada; `'novo'` ou o termo em edição.
  const [aberto, setAberto] = useState<ApelidoDto | 'novo' | null>(null);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoDoDicionario | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const podeAlterar = pode('ALUNO_ALTERAR');

  const confirmarRemocao = async () => {
    const alvo = remover;
    setRemover(null);
    if (!alvo) return;
    setRemovendo(alvo.id);
    setErro(null);
    try {
      await removerApelido(alvo.id);
      lista.definir((lista.dados ?? []).filter((a) => a.id !== alvo.id));
      avisar(`“${alvo.termoOriginal}” saiu do dicionário.`, 'sucesso');
    } catch (e: unknown) {
      setErro(e);
    } finally {
      setRemovendo(null);
    }
  };

  if (lista.erro) return <MensagemErro texto={textoDoErroDaImportacao(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
  if (!lista.dados) return <Esqueleto texto="Carregando o dicionário" />;
  const termos = filtrarDicionario(lista.dados, busca, tipo);
  const novoTermo = podeAlterar ? <Botao rotulo="Novo termo" tipo="acao" Icone={Plus} aoTocar={() => setAberto('novo')} /> : null;
  return (
    <>
      {lista.dados.length === 0 ? (
        <View style={estilos.pilha}>
          <Vazio titulo="Nenhum termo no dicionário"
            texto="O que você corrige no “Trazer pronto” e na importação assistida, com “Lembrar” ligado, aparece aqui. Também dá para cadastrar à mão." />
          {novoTermo}
        </View>
      ) : (
        <Cartao titulo="Termos do dicionário" descricao={`${lista.dados.length} ${lista.dados.length === 1 ? 'termo' : 'termos'}.`}>
          <View style={estilos.pilha}>
            {novoTermo ? <View style={estilos.acoes}>{novoTermo}</View> : null}
            <Campo rotulo="Buscar termo" valor={busca} aoMudar={setBusca} autoCapitalize="none" autoCorrect={false} />
            <Escolha descricao="Tipo do termo" opcoes={FILTROS} valor={tipo} aoMudar={setTipo} chips />
            {erro ? <MensagemErro texto={textoDoErroDaImportacao(erro)} erro={erro} /> : null}
            {termos.length === 0 ? <Texto variante="suave">Nenhum termo com esse filtro.</Texto> : (
              <Tabela
                rotulo="Termos do dicionário"
                larguraMinima={640}
                linhas={termos}
                chave={(a) => a.id}
                colunas={[
                  { chave: 'termo', titulo: 'Escrito assim', flex: 1, minimo: 120, principal: true, render: (a) => <Texto>{a.termoOriginal}</Texto> },
                  { chave: 'valor', titulo: 'Vira', flex: 1, minimo: 120, render: (a) => <Texto>{a.valorMapeado}</Texto> },
                  { chave: 'tipo', titulo: 'Tipo', largura: 140, render: (a) => <Texto variante="suave">{rotuloDoTipoDoApelido(a.tipo)}</Texto> },
                  { chave: 'criado', titulo: 'Desde', largura: 120, render: (a) => <Texto variante="suave" numerico>{dataParaTela(a.criadoEm)}</Texto> },
                  ...(podeAlterar ? [{
                    chave: 'acao', titulo: 'Ações', largura: 240, acao: true, alinhar: 'direita' as const,
                    render: (a: ApelidoDto) => (
                      <View style={estilos.acoes}>
                        <Botao rotulo="Editar" rotuloAcessivel={`Editar “${a.termoOriginal}”`} tipo="fantasma" Icone={Pencil} aoTocar={() => setAberto(a)} />
                        <Botao rotulo="Remover" rotuloAcessivel={`Remover “${a.termoOriginal}” do dicionário`} tipo="perigoTexto" Icone={Trash2}
                          carregando={removendo === a.id} desabilitado={!!removendo && removendo !== a.id} motivo="Removendo outro termo…"
                          aoTocar={() => setRemover(a)} />
                      </View>
                    ),
                  }] : []),
                ]}
              />
            )}
          </View>
        </Cartao>
      )}
      {aberto ? (
        <FolhaDoTermo termo={aberto === 'novo' ? null : aberto} tipoInicial={tipo ?? 'EXERCICIO'} aoFechar={() => setAberto(null)}
          aoSalvar={() => { setAberto(null); avisar('Termo salvo no dicionário.', 'sucesso'); lista.recarregar(); }} />
      ) : null}
      <PainelConfirmacao
        visivel={!!remover}
        titulo={`Remover “${remover?.termoOriginal ?? ''}” do dicionário?`}
        mensagem="A próxima leitura volta a perguntar este termo. O que já foi gravado não muda."
        rotuloConfirmar="Remover do dicionário"
        perigo
        aoConfirmar={() => void confirmarRemocao()}
        aoCancelar={() => setRemover(null)}
      />
    </>
  );
}

function FolhaDoTermo({ termo, tipoInicial, aoFechar, aoSalvar }: {
  termo: ApelidoDto | null; tipoInicial: TipoDoDicionario; aoFechar: () => void; aoSalvar: () => void;
}) {
  const [tipo, setTipo] = useState<TipoDoDicionario>(TIPOS_DO_DICIONARIO.find((t) => termo?.tipo.startsWith(t.valor))?.valor ?? tipoInicial);
  const [escrito, setEscrito] = useState(termo?.termoOriginal ?? '');
  const [vira, setVira] = useState(termo?.valorMapeado ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const completo = escrito.trim() !== '' && vira.trim() !== '';

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    // O vínculo com o item só continua se o nome não mudou.
    const corpo = { tipo, termoOriginal: escrito.trim(), valorMapeado: vira.trim(), referenciaId: termo && vira.trim() === termo.valorMapeado ? termo.referenciaId ?? null : null };
    try {
      if (termo) await editarApelido(termo.id, corpo);
      else await ensinarApelido(corpo);
      aoSalvar();
    } catch (e: unknown) {
      setErro(e);
      setSalvando(false);
    }
  };

  return (
    <Folha visivel titulo={termo ? 'Editar termo' : 'Novo termo'} aoFechar={aoFechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={salvando} />
          <Botao rotulo="Salvar" aoTocar={() => void salvar()} carregando={salvando} desabilitado={!completo} motivo="Preencha os dois nomes." />
        </>
      )}>
      {termo ? <Texto variante="suave">{rotuloDoTipoDoApelido(termo.tipo)}</Texto>
        : <Escolha descricao="Tipo do termo" opcoes={[...TIPOS_DO_DICIONARIO]} valor={tipo} aoMudar={setTipo} chips />}
      <Campo rotulo="Escrito assim" valor={escrito} aoMudar={setEscrito} maxLength={TERMO_DO_APELIDO_MAXIMO} ajuda="Como aparece no texto ou no documento." autoCorrect={false} />
      <Campo rotulo={TIPOS_DO_DICIONARIO.find((t) => t.valor === tipo)?.vira ?? 'Vira'} valor={vira} aoMudar={setVira} maxLength={TERMO_DO_APELIDO_MAXIMO} autoCorrect={false} />
      {erro ? <MensagemErro texto={textoDoErroDaImportacao(erro)} erro={erro} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1) },
});

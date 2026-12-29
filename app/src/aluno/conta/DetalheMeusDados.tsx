import { Pencil } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { salvarMeusDados } from '../../api/rotas';
import type { MeusDadosResponse } from '../../api/tipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { CAMPOS_DO_ENDERECO, CPF_EM_USO, enderecoParaLeitura, MENSAGEM_CPF_EM_USO, mascaraCpf } from '../../dominio/cadastroDoAluno';
import { cpfMascarado } from '../../dominio/contaDoAluno';
import { dataParaTela } from '../../dominio/formatos';
import {
  AJUDA_REDES_NA_COMUNIDADE, ALUNO_ANONIMIZADO, corpoDoPut, cpfEditavel, CPF_SO_PELO_TREINADOR, DATA_NASCIMENTO_SO_PELO_TREINADOR, dataNascimentoEditavel,
  EFEITO_DA_DATA_DE_NASCIMENTO, ehConflitoDeEdicao, emailParaLeitura, errosDoForm, errosDoServidor, formDeMeusDados,
  houveMudanca, mensagemDeErroMeusDados, ROTULO_REDES_NA_COMUNIDADE, subtituloDasRedes, temErros, TEXTO_SO_LEITURA, type ErrosMeusDados,
  type FormMeusDados,
} from '../../dominio/meusDados';
import { LIMITES_QUESTIONARIO } from '../../dominio/questionario';
import { redesDoAluno, REDES_SOCIAIS_DO_ALUNO } from '../../dominio/redesSociais';
import { OPCOES_DE_SEXO, rotuloDoSexo, sexoDoCampo } from '../../dominio/sexo';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoDeTelefone } from '../../ui/CampoDeTelefone';
import { CamposDeEndereco } from '../../ui/CamposDeEndereco';
import { CampoData, Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeDado, ListaDeDados } from '../../ui/ListaDeDados';
import { RedesSociais } from '../../ui/RedesSociais';
import { Texto } from '../../ui/Texto';
import { avisarQueOSexoMudou } from '../versaoDoSexo';
import type { Carga } from './tipos';

const SEM_ERROS: ErrosMeusDados = { endereco: {} };
const OPCOES_DO_SEXO = [{ valor: '', rotulo: 'Não informado' }, ...OPCOES_DE_SEXO];
const NAO_INFORMADO = 'Não informado';
/** Recusas em que o que está na tela já não vale: a edição volta à leitura com os dados do servidor e o aviso neutro. */
const RECARREGAM = new Set([CPF_SO_PELO_TREINADOR, DATA_NASCIMENTO_SO_PELO_TREINADOR, ALUNO_ANONIMIZADO]);

/**
 * Detalhe "Meus dados" da Conta (23/11; antes o cartão `CartaoMeusDados`): lê primeiro (nome e e-mail só leitura, com quem
 * muda) numa `ListaDeDados` (24/11) e, em "Editar", data de nascimento e CPF (só se vazios), telefone,
 * redes sociais, sexo, profissão e endereço com a busca de CEP. A data diz o efeito dela antes de salvar e, salva, chama `aoSalvarNascimento`: a reserva do perfil pode ter mudado.
 * As redes (26/11) são uma seção própria depois do telefone, com a dica de privacidade no subtítulo ("Só a sua consultoria vê."
 * ou, com o interruptor "Mostrar minhas redes no meu perfil na Comunidade" ligado, V129, "A sua consultoria e os colegas da
 * Comunidade veem."): na edição, a peça `RedesSociais` (uma linha por rede adicionada, "Adicionar rede") e o interruptor, que
 * vai no mesmo Salvar; na leitura, a fileira de botões (sem rede, a seção some).
 * O `PUT` leva sempre as seis redes (a removida vai em branco e apaga). O CPF aparece mascarado, com "Mostrar CPF". O rodapé da folha segue a barra de salvar do app ("Tudo salvo" / "Alterações não salvas", Cancelar e
 * Salvar); fechar com alteração pergunta "Sair sem salvar?". Só com internet; nada fica no aparelho. Versão velha (409)
 * recarrega e avisa sem cor de erro. Salvar outro sexo avisa o ciclo, que consulta de novo.
 */
export function DetalheMeusDados({ dados, aoFechar, aoSalvarNascimento }: { dados: Carga<MeusDadosResponse>; aoFechar: () => void; aoSalvarNascimento: () => void }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { cicloHabilitado, recarregarPerfil } = useSessao();
  const [form, setForm] = useState<FormMeusDados | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [doServidor, setDoServidor] = useState<ErrosMeusDados>(SEM_ERROS);
  const [verCpf, setVerCpf] = useState(false);
  const status = useRef<View>(null);
  const resp = dados.dados;
  const mudou = !!form && !!resp && houveMudanca(form, resp);
  const { fechar, aviso } = useFecharComAviso(true, mudou, aoFechar);

  const cancelar = () => {
    setForm(null);
    setDoServidor(SEM_ERROS);
  };

  const salvar = () => {
    if (!form || !resp || salvando) return;
    if (!houveMudanca(form, resp) || temErros(errosDoForm(form, resp))) return;
    setSalvando(true);
    const sexoAntes = sexoDoCampo(resp.sexo);
    salvarMeusDados(corpoDoPut(form, resp)).then(
      (novo) => {
        setSalvando(false);
        dados.definir(novo);
        setForm(null);
        if (sexoDoCampo(novo.sexo) !== sexoAntes) {
          avisarQueOSexoMudou();
          void recarregarPerfil().catch(() => undefined);
        }
        if (novo.dataNascimento !== resp.dataNascimento) aoSalvarNascimento();
        avisar('Seus dados foram salvos.', 'sucesso');
      },
      (erro: unknown) => {
        setSalvando(false);
        if (ehConflitoDeEdicao(erro) || RECARREGAM.has(codigoApi(erro) ?? '')) {
          setForm(null);
          dados.recarregar();
          avisar(mensagemDeErroMeusDados(erro), 'neutro');
          return;
        }
        const campos = errosDoServidor(erro);
        if (codigoApi(erro) === CPF_EM_USO) campos.cpf = MENSAGEM_CPF_EM_USO;
        setDoServidor(campos);
        avisar(mensagemDeErroMeusDados(erro), 'perigo');
      },
    );
  };

  const locais = form && resp ? errosDoForm(form, resp) : SEM_ERROS;
  const invalido = temErros(locais);
  const rodape = !resp ? undefined : form ? (
    <>
      <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} motivo="Salvando seus dados." aoTocar={() => { cancelar(); requestAnimationFrame(() => status.current?.focus()); }} />
      {mudou ? <Botao rotulo="Salvar" carregando={salvando} desabilitado={invalido} motivo="Corrija os campos marcados." aoTocar={salvar} /> : null}
    </>
  ) : (
    <Botao rotulo="Editar" tipo="secundario" Icone={Pencil} desabilitado={dados.carregando} motivo="Atualizando seus dados."
      aoTocar={() => setForm(formDeMeusDados(resp))} />
  );
  const statusDoRodape = form ? (
    <View ref={status} tabIndex={-1} aria-live="polite" style={estilos.status}>
      <Texto variante="suave" cor={mudou ? cores.texto : undefined}>{mudou ? 'Alterações não salvas' : 'Tudo salvo'}</Texto>
    </View>
  ) : undefined;

  const mudar = (parcial: Partial<FormMeusDados>) => {
    // Qualquer digitação tira os erros do servidor (senão um 422 antigo ficaria marcado no campo já corrigido).
    setDoServidor(SEM_ERROS);
    setForm((atual) => (atual ? { ...atual, ...parcial } : atual));
  };
  const linksDasRedes = resp ? redesDoAluno(resp).links : [];
  const errosDasRedes =Object.fromEntries(REDES_SOCIAIS_DO_ALUNO.map((r) => [r, locais[r] ?? doServidor[r]]));
  const erroDoEndereco = Object.fromEntries(CAMPOS_DO_ENDERECO.map((c) => [c, locais.endereco[c] ?? doServidor.endereco[c]]));
  const cpf = resp?.cpf?.trim() ? resp.cpf : null;
  const linhaDaData = <LinhaDeDado rotulo="Data de nascimento" valor={resp?.dataNascimento ? dataParaTela(resp.dataNascimento) : null} vazio={NAO_INFORMADO} numerico />;
  // Linha do CPF (leitura e edição sem CPF editável): mascarado, com "Mostrar CPF" na coluna de ações.
  const linhaDoCpf = (
    <LinhaDeDado rotulo="CPF" valor={cpf ? (verCpf ? cpf : cpfMascarado(cpf)) : null} vazio={NAO_INFORMADO} numerico
      acoes={cpf ? <Botao rotulo={verCpf ? 'Esconder CPF' : 'Mostrar CPF'} tipo="fantasma" tamanho="pequeno" aoTocar={() => setVerCpf((v) => !v)} /> : undefined} />
  );

  return (
    <Folha visivel lateral detalhe titulo="Meus dados" aoFechar={fechar} rodape={rodape} statusDoRodape={statusDoRodape}>
      <View testID="detalhe-meus-dados" style={estilos.bloco}>
        {!resp ? (
          dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : <Esqueleto cartoes={1} texto="Carregando seus dados" />
        ) : (
          <>
            <SoLeitura resp={resp} />
            <View style={[estilos.bloco, estilos.divisoria, { borderTopColor: cores.divisor }]}>
              {form ? (
                <>
                  {/* Primeiro: quem vem do ranking vê o campo e o efeito inteiro sem rolar. */}
                  {dataNascimentoEditavel(resp) ? (
                    <View style={estilos.campo}>
                      <CampoData rotulo="Data de nascimento (opcional)" nome="Data de nascimento" regra="REGISTRO" valor={form.dataNascimento}
                        aoMudar={(dataNascimento) => mudar({ dataNascimento })} erro={locais.dataNascimento ?? doServidor.dataNascimento} />
                      <Texto variante="pequeno">{EFEITO_DA_DATA_DE_NASCIMENTO}</Texto>
                    </View>
                  ) : null}
                  {/* O e-mail é só leitura aqui (quem muda é o treinador): o telefone fica sozinho, na largura da folha. */}
                  <CampoDeTelefone rotulo="Telefone (opcional)" valor={form.telefone} aoMudar={(telefone) => mudar({ telefone })}
                    erro={locais.telefone ?? doServidor.telefone} autoComplete="tel-national" textContentType="telephoneNumber" />
                  <SecaoDeRedes naComunidade={form.mostrarRedes}>
                    <RedesSociais modo="edicao" redesPermitidas={REDES_SOCIAIS_DO_ALUNO} valores={form.redes} aoMudar={(redes) => mudar({ redes })} erros={errosDasRedes} />
                    <Interruptor rotulo={ROTULO_REDES_NA_COMUNIDADE} ajuda={AJUDA_REDES_NA_COMUNIDADE} valor={form.mostrarRedes}
                      aoMudar={(mostrarRedes) => mudar({ mostrarRedes })} />
                  </SecaoDeRedes>
                  <View style={estilos.campo}>
                    <Escolha rotulo="Sexo" valor={form.sexo} aoMudar={(sexo) => mudar({ sexo })} opcoes={OPCOES_DO_SEXO} />
                    {cicloHabilitado && !form.sexo ? <Texto variante="pequeno">Alguns recursos, como o ciclo menstrual, dependem deste campo.</Texto> : null}
                    {doServidor.sexo ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{doServidor.sexo}</Texto> : null}
                  </View>
                  <Campo rotulo="Profissão (opcional)" valor={form.profissao} aoMudar={(profissao) => mudar({ profissao })} erro={doServidor.profissao}
                    maxLength={LIMITES_QUESTIONARIO.profissaoTamanho} autoComplete="organization-title" />
                  {cpfEditavel(resp) ? (
                    <Campo rotulo="CPF (opcional)" valor={form.cpf} aoMudar={(t) => mudar({ cpf: mascaraCpf(t) })} erro={locais.cpf ?? doServidor.cpf}
                      keyboardType="number-pad" inputMode="numeric" maxLength={14} numerico ajuda="Depois de salvo, só o seu treinador pode mudar." />
                  ) : null}
                  {cpfEditavel(resp) && dataNascimentoEditavel(resp) ? null : (
                    <View style={estilos.campo}>
                      <ListaDeDados>
                        {dataNascimentoEditavel(resp) ? null : linhaDaData}
                        {cpfEditavel(resp) ? null : linhaDoCpf}
                      </ListaDeDados>
                      <Texto variante="pequeno">{TEXTO_SO_LEITURA}</Texto>
                    </View>
                  )}
                  <CamposDeEndereco valor={form.endereco} aoMudar={(endereco) => mudar({ endereco })} erros={erroDoEndereco} desabilitado={salvando} />
                </>
              ) : (
                <>
                  <ListaDeDados>
                    {linhaDaData}
                    <LinhaDeDado rotulo="Telefone" valor={resp.telefone} numerico />
                  </ListaDeDados>
                  {/* Sem rede (ou só com link que não abre), a seção inteira some. */}
                  {linksDasRedes.length ? (
                    <SecaoDeRedes naComunidade={resp.mostrarRedesNaComunidade === true}><RedesSociais modo="leitura" redes={linksDasRedes} /></SecaoDeRedes>
                  ) : null}
                  <ListaDeDados>
                    <LinhaDeDado rotulo="Sexo" valor={rotuloDoSexo(resp.sexo)} />
                    <LinhaDeDado rotulo="Profissão" valor={resp.profissao} />
                    {linhaDoCpf}
                    <LinhaDeDado rotulo="Endereço" valor={enderecoParaLeitura(resp.endereco)} />
                  </ListaDeDados>
                </>
              )}
            </View>
          </>
        )}
      </View>
      {aviso}
    </Folha>
  );
}

/** Seção "Redes sociais": título (h3 na folha), o subtítulo com a dica de privacidade (a única, segue o interruptor) e o conteúdo. */
function SecaoDeRedes({ naComunidade, children }: { naComunidade: boolean; children: ReactNode }) {
  return (
    <View style={estilos.secao}>
      <View style={estilos.cabecaDaSecao}>
        <Texto variante="secao" nivel={3}>Redes sociais</Texto>
        <Texto variante="pequeno">{subtituloDasRedes(naComunidade)}</Texto>
      </View>
      {children}
    </View>
  );
}

/** Nome e um e-mail (o de acesso); quem muda é o treinador. Se o cadastro tem outro e-mail, a nota diz qual. */
function SoLeitura({ resp }: { resp: MeusDadosResponse }) {
  const email = emailParaLeitura(resp);
  return (
    <ListaDeDados>
      <LinhaDeDado rotulo="Nome" valor={resp.nome} />
      <LinhaDeDado rotulo={email.rotulo} valor={email.valor} nota={(
        <>
          <Texto variante="pequeno">{TEXTO_SO_LEITURA}</Texto>
          {email.nota ? <Texto variante="pequeno">{email.nota}</Texto> : null}
        </>
      )} />
    </ListaDeDados>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  // Linha fina entre o que só o treinador muda e o que o aluno muda.
  divisoria: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: espaco(2) },
  campo: { gap: espaco(0.5) },
  secao: { gap: espaco(1.5) },
  cabecaDaSecao: { gap: espaco(0.5) },
  status: { minHeight: 44, justifyContent: 'center' },
});

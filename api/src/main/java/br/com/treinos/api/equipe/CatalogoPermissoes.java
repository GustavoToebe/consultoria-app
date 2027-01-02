package br.com.treinos.api.equipe;
import br.com.plataforma.comum.web.BadRequestException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.LinkedHashSet;
import java.util.stream.Collectors;

/** Catálogo fixo; dependências validadas no servidor antes de gravar um perfil. */
public final class CatalogoPermissoes {
    private CatalogoPermissoes() { }
    public record Permissao(String codigo,String secao,String modulo,String descricao,boolean sensivel) { }
    public static final List<Permissao> CATALOGO=List.of(
        new Permissao("PAINEL_VER","Início","Painel","Ver: painel.",false),
        new Permissao("ALUNO_LER","Alunos","Cadastro","Consultar: lista e ficha dos alunos. Sem ela, a área Alunos não aparece.",false),
        new Permissao("ALUNO_ALTERAR","Alunos","Cadastro","Criar e editar: cadastro dos alunos (inclui inativar e trocar o responsável). Sem ela, a ficha fica só para consulta.",false),
        new Permissao("ALUNO_CONVITE","Alunos","Cadastro","Gerar convite: cadastro.",false),
        new Permissao("ALUNO_SENSIVEL_LER","Alunos","Dados sensíveis","Consultar: objetivo, observações, CPF, endereço, peso e meta, cuidados de saúde, avaliação física, ciclo menstrual, água, fotos, vídeos, comentários e notas do aluno no treino. Sem ela, a ficha esconde esses dados e atualizações, anamnese e contratos ficam fechados.",true),
        new Permissao("ALUNO_SENSIVEL_ALTERAR","Alunos","Dados sensíveis","Criar e editar: objetivo, observações, CPF, endereço, peso e meta, cuidados de saúde e avaliação física. Sem ela, esses dados ficam só para consulta (CPF e endereço enviados são ignorados).",true),
        new Permissao("ALUNO_EXPORTAR","Alunos","Privacidade","Exportar: dados do aluno.",true),
        new Permissao("ALUNO_ANONIMIZAR","Alunos","Privacidade","Anonimizar: aluno que saiu.",true),
        new Permissao("REGISTRO_LER","Alunos","Registros","Consultar: treinos registrados e concluídos, recordes, trocas de exercício, notas e mobilidade feita pelo aluno.",false),
        new Permissao("REGISTRO_REAGIR","Alunos","Registros","Marcar como visto: treinos concluídos. Enviar e responder mensagens das Automações.",false),
        new Permissao("EXAME_LER","Alunos","Exames de sangue","Consultar: exames de sangue dos alunos, com o laudo e os valores. Sem ela, a aba Exames não aparece na ficha.",true),
        new Permissao("EXAME_ALTERAR","Alunos","Exames de sangue","Cadastrar, corrigir, conferir e apagar: exames de sangue dos alunos.",true),
        new Permissao("INSCRICAO_LER","Alunos","Interessados","Consultar: interessados e link de inscrição.",false),
        new Permissao("INSCRICAO_ALTERAR","Alunos","Interessados","Atender, aceitar e recusar: interessados; configurar o link de inscrição.",false),
        new Permissao("AGENDA_LER","Alunos","Agenda","Consultar: agenda (compromissos com alunos, agendas e eventos pessoais).",false),
        new Permissao("AGENDA_ALTERAR","Alunos","Agenda","Marcar, remarcar e cancelar: compromissos com alunos, agendas e eventos pessoais.",false),
        new Permissao("PASTA_ALTERAR","Planos","Pastas","Criar e editar: pastas dos alunos (período, renovar, finalizar). Sem ela, as pastas ficam só para consulta.",false),
        new Permissao("TREINO_LER","Planos","Treino","Consultar: treino e mobilidade dos alunos. Sem ela, eles não aparecem na ficha.",false),
        new Permissao("TREINO_ALTERAR","Planos","Treino","Criar e editar: rascunho do treino e da mobilidade. Sem ela, ficam só para consulta; o aluno só vê depois de Publicar.",false),
        new Permissao("TREINO_PUBLICAR","Planos","Treino","Publicar versões: treino.",false),
        new Permissao("DIETA_LER","Planos","Dieta","Consultar: dieta dos alunos. Sem ela, a dieta não aparece na ficha.",false),
        new Permissao("DIETA_ALTERAR","Planos","Dieta","Criar e editar: rascunho da dieta. Sem ela, a dieta fica só para consulta; o aluno só vê depois de Publicar.",false),
        new Permissao("DIETA_PUBLICAR","Planos","Dieta","Publicar versões: dieta.",false),
        new Permissao("ATUALIZACAO_LER","Atualizações","Check-in","Consultar: atualizações (check-in) dos alunos, com respostas, fotos e regras de atenção.",true),
        new Permissao("ATUALIZACAO_RESPONDER","Atualizações","Check-in","Enviar e editar feedback: check-in.",false),
        new Permissao("REGRA_ATENCAO_ALTERAR","Atualizações","Regras de atenção","Criar, editar e desligar: regras de atenção das atualizações.",false),
        new Permissao("ANAMNESE_LER","Atualizações","Anamnese","Consultar: anamnese dos alunos.",true),
        new Permissao("ANAMNESE_ALTERAR","Atualizações","Anamnese","Enviar, dispensar e marcar revisada: anamnese dos alunos.",true),
        new Permissao("FOTO_HISTORICA_ALTERAR","Atualizações","Fotos antigas","Adicionar fotos antigas dos alunos, com a data original (migração de outra plataforma), e excluir fotos de evolução.",true),
        new Permissao("BIBLIOTECA_LER","Conteúdo","Biblioteca","Consultar: exercícios, alimentos e suplementos da biblioteca.",false),
        new Permissao("BIBLIOTECA_ALTERAR","Conteúdo","Biblioteca","Criar e editar: exercícios, alimentos e suplementos da biblioteca. Sem ela, a biblioteca fica só para consulta.",false),
        new Permissao("ERGOGENICO_LER","Conteúdo","Biblioteca","Consultar: medicação e ergogênicos (aba Outros da biblioteca e da dieta). Sem ela, eles não aparecem.",true),
        new Permissao("ERGOGENICO_ALTERAR","Conteúdo","Biblioteca","Criar e editar: medicação e ergogênicos. Sem ela, ficam só para consulta e a dieta mantém os gravados.",true),
        new Permissao("MODELO_LER","Conteúdo","Modelos","Consultar: modelos do Planejamento (treino, dieta, pacotes e mobilidade).",false),
        new Permissao("MODELO_ALTERAR","Conteúdo","Modelos","Criar e editar: modelos do Planejamento. Sem ela, os modelos ficam só para consulta.",false),
        new Permissao("MODELO_APLICAR","Conteúdo","Modelos","Aplicar ao aluno: modelos.",false),
        new Permissao("QUESTIONARIO_LER","Conteúdo","Questionários","Consultar: questionários de atualização e de anamnese.",false),
        new Permissao("QUESTIONARIO_ALTERAR","Conteúdo","Questionários","Criar, editar e publicar: questionários de atualização e de anamnese.",false),
        new Permissao("COMUNIDADE_MODERAR","Conteúdo","Comunidade","Publicar e moderar: posts e aulões da comunidade, comentários, reações, fixar, grupos e apelidos. Sem ela, a equipe só lê e vota.",false),
        new Permissao("MARCA_ALTERAR","Consultoria","Marca","Criar e editar: marca, cores e logo da consultoria.",false),
        new Permissao("EQUIPE_LER","Consultoria","Equipe","Consultar: membros da equipe e perfis de acesso.",false),
        new Permissao("USUARIO_ALTERAR","Consultoria","Equipe","Criar e editar: membros da equipe.",false),
        new Permissao("PERFIL_ALTERAR","Consultoria","Equipe","Criar e editar: perfis de acesso.",false),
        new Permissao("AUDITORIA_LER","Consultoria","Auditoria","Consultar: auditoria (quem fez o quê e quando).",false),
        new Permissao("CONTA_LER","Consultoria","Conta","Consultar: plano e cobranças.",false),
        new Permissao("FINANCEIRO_LER","Consultoria","Financeiro","Consultar: planos comerciais, cobranças dos alunos, painel e lançamentos.",true),
        new Permissao("FINANCEIRO_ALTERAR","Consultoria","Financeiro","Criar, editar e registrar pagamento: planos comerciais, contratações, cobranças e lançamentos.",true),
        new Permissao("WHATSAPP_ALTERAR","Consultoria","WhatsApp","Configurar: conexão e modelos de mensagem do WhatsApp da consultoria.",true),
        new Permissao("WHATSAPP_CONVERSAS_VER","Consultoria","WhatsApp","Consultar: conversas do WhatsApp com alunos e interessados.",true),
        new Permissao("WHATSAPP_CONVERSAS_RESPONDER","Consultoria","WhatsApp","Responder e arquivar: conversas do WhatsApp.",true),
        new Permissao("VITRINE_LER","Consultoria","Vitrine","Consultar: itens da vitrine.",false),
        new Permissao("VITRINE_ALTERAR","Consultoria","Vitrine","Criar, editar, ordenar e apagar: itens da vitrine e fotos. Publicar o próprio perfil profissional.",false),
        new Permissao("CONTRATO_LER","Consultoria","Contratos","Consultar: modelos de contrato e contratos dos alunos (o texto leva CPF e endereço).",true),
        new Permissao("CONTRATO_ALTERAR","Consultoria","Contratos","Criar, editar e gerar: modelos de contrato e contratos dos alunos; cancelar e prorrogar o prazo.",true),
        new Permissao("SATISFACAO_LER","Consultoria","Satisfação","Consultar: respostas, NPS e médias da pesquisa de satisfação (motivos e relatos dos alunos).",true),
        new Permissao("SATISFACAO_ALTERAR","Consultoria","Satisfação","Configurar e pedir: pesquisa de satisfação (ligar, áreas e convidar os alunos).",true),
        new Permissao("LAYOUT_LER","Consultoria","Layouts","Consultar: layouts de comunicação da consultoria.",false),
        new Permissao("LAYOUT_ALTERAR","Consultoria","Layouts","Criar, editar e definir padrão: layouts de comunicação da consultoria.",false),
        new Permissao("POST_ALTERAR","Consultoria","Posts","Criar, editar, baixar e apagar: posts e carrosséis da consultoria.",false),
        new Permissao("AGENTE_USAR","Consultoria","Assistente de IA","Usar: o assistente de IA da consultoria. Cada mensagem gasta créditos; ele só mostra e edita o que as outras permissões do perfil permitem.",true));
    public static final Set<String> CODIGOS=CATALOGO.stream().map(Permissao::codigo).collect(Collectors.toUnmodifiableSet());
    public static final Map<String,Set<String>> DEPENDENCIAS=Map.ofEntries(
        Map.entry("ALUNO_ALTERAR",Set.of("ALUNO_LER")),
        Map.entry("ALUNO_CONVITE",Set.of("ALUNO_LER")),
        Map.entry("WHATSAPP_CONVERSAS_VER",Set.of("ALUNO_LER")),
        Map.entry("WHATSAPP_CONVERSAS_RESPONDER",Set.of("WHATSAPP_CONVERSAS_VER","ALUNO_LER")),
        Map.entry("ALUNO_SENSIVEL_LER",Set.of("ALUNO_LER")),
        Map.entry("ALUNO_SENSIVEL_ALTERAR",Set.of("ALUNO_SENSIVEL_LER")),
        Map.entry("ALUNO_EXPORTAR",Set.of("ALUNO_LER","ALUNO_SENSIVEL_LER")),
        Map.entry("ALUNO_ANONIMIZAR",Set.of("ALUNO_ALTERAR","ALUNO_SENSIVEL_ALTERAR")),
        Map.entry("PASTA_ALTERAR",Set.of("ALUNO_LER")),
        Map.entry("REGISTRO_REAGIR",Set.of("REGISTRO_LER")),
        Map.entry("INSCRICAO_ALTERAR",Set.of("INSCRICAO_LER")),
        Map.entry("AGENDA_LER",Set.of("ALUNO_LER")),
        Map.entry("AGENDA_ALTERAR",Set.of("AGENDA_LER")),
        Map.entry("FINANCEIRO_LER",Set.of("ALUNO_LER")),
        Map.entry("FINANCEIRO_ALTERAR",Set.of("FINANCEIRO_LER")),
        Map.entry("TREINO_ALTERAR",Set.of("TREINO_LER")),
        Map.entry("TREINO_PUBLICAR",Set.of("TREINO_LER","TREINO_ALTERAR")),
        Map.entry("DIETA_ALTERAR",Set.of("DIETA_LER")),
        Map.entry("DIETA_PUBLICAR",Set.of("DIETA_LER","DIETA_ALTERAR")),
        Map.entry("ATUALIZACAO_LER",Set.of("ALUNO_SENSIVEL_LER")),
        Map.entry("ATUALIZACAO_RESPONDER",Set.of("ATUALIZACAO_LER")),
        Map.entry("REGRA_ATENCAO_ALTERAR",Set.of("ATUALIZACAO_LER")),
        Map.entry("EXAME_LER",Set.of("ALUNO_SENSIVEL_LER")),
        Map.entry("EXAME_ALTERAR",Set.of("EXAME_LER")),
        Map.entry("ANAMNESE_LER",Set.of("ALUNO_SENSIVEL_LER")),
        Map.entry("ANAMNESE_ALTERAR",Set.of("ANAMNESE_LER")),
        Map.entry("FOTO_HISTORICA_ALTERAR",Set.of("ATUALIZACAO_LER")),
        Map.entry("BIBLIOTECA_ALTERAR",Set.of("BIBLIOTECA_LER")),
        Map.entry("ERGOGENICO_LER",Set.of("BIBLIOTECA_LER")),
        Map.entry("ERGOGENICO_ALTERAR",Set.of("ERGOGENICO_LER")),
        Map.entry("MODELO_ALTERAR",Set.of("MODELO_LER")),
        Map.entry("MODELO_APLICAR",Set.of("MODELO_LER")),
        Map.entry("QUESTIONARIO_ALTERAR",Set.of("QUESTIONARIO_LER")),
        Map.entry("COMUNIDADE_MODERAR",Set.of("TREINO_LER")),
        Map.entry("VITRINE_ALTERAR",Set.of("VITRINE_LER")),
        Map.entry("CONTRATO_LER",Set.of("ALUNO_LER","ALUNO_SENSIVEL_LER")),
        Map.entry("CONTRATO_ALTERAR",Set.of("CONTRATO_LER")),
        Map.entry("SATISFACAO_LER",Set.of("ALUNO_LER")),
        Map.entry("SATISFACAO_ALTERAR",Set.of("SATISFACAO_LER")),
        Map.entry("LAYOUT_ALTERAR",Set.of("LAYOUT_LER")),
        Map.entry("USUARIO_ALTERAR",Set.of("EQUIPE_LER")),
        Map.entry("PERFIL_ALTERAR",Set.of("EQUIPE_LER")));
    public static Set<String> validar(Set<String> codigos) {
        if(codigos==null || codigos.stream().anyMatch(java.util.Objects::isNull) || !CODIGOS.containsAll(codigos))
            throw new BadRequestException("Há permissões inválidas no perfil.");
        for(String codigo:codigos) if(!codigos.containsAll(DEPENDENCIAS.getOrDefault(codigo,Set.of())))
            throw new BadRequestException("Marque também as permissões necessárias para esta ação.");
        return Set.copyOf(codigos);
    }
    public static Set<String> comDependencias(Set<String> codigos) {
        var resultado=new LinkedHashSet<>(codigos);
        boolean mudou;
        do { int antes=resultado.size();
            for(String codigo:Set.copyOf(resultado)) resultado.addAll(DEPENDENCIAS.getOrDefault(codigo,Set.of()));
            mudou=antes!=resultado.size();
        } while(mudou);
        return Set.copyOf(resultado);
    }
}

# Pendências antigas: defeitos, telas e melhorias (27/12)

Aprovado pelo Gustavo em 27/12/2026: defeitos, melhorias e limpezas das "Pendências soltas" ainda válidas, mais as mudanças de
tela abaixo. Base: `13e0a7778`. Os números "#N" são os da conferência de 27/12 (arquivo local fora do repositório).

Fora deste plano: Financeiro (outra frente), passo de aceite no cadastro, envio offline na pausa, cobranças no teste grátis,
guarda de 5 anos, rotas antigas de inadimplência, Spring Boot e `DROP` de tabelas (não aprovados).

## Ondas

Um dono por arquivo por onda. O que toca arquivo das PRs do Over ou dos posts espera o merge delas.

| ID | O que | Depende | Estado |
| --- | --- | --- | --- |
| T1 | Perfil da equipe depois de conflito (#154); "Copiar" que falha (#295); retornos da Agenda fora da faixa (S9); mensagem do cadastro em conflito que não é de e-mail (#349) | — | Feito (`9c14897f6`, `be49494d0`) |
| T2 | Campo de escolha que parece desabilitado (#13a); índice de seções (#30); índice dos Termos (#111) e "Volume" em duas linhas (#116); barra de baixo a 320 px com letra grande (#149) | — | Feito (`2823050ec`) |
| T3 | Contagem por tag no filtro (#306); dúzias no PDF da lista (#337); Padrões em duas colunas a 1280 (#57); valor em R$ sem quebrar linha (#300); contraste da etiqueta (#28) | — | Feito (`2823050ec`, `96446a7ff`) |
| T4 | Fotos e vídeo do "Salvar treino" na web sobrevivem a recarregar (#36) | — | Feito (`2823050ec`, `628e8260b`) |
| T5 | Meta de peso em kg (#18) e descrição nos modelos de treino e dieta (#63) | Over publicado (migration depois da V366) | Na branch `meta-peso-e-descricao` |
| T6 | Comparar avaliações com um só "Fechar" (#108); Ajuda desatualizada (#321) | Over publicado | Feito (`19dda012c`) |
| T7 | Demais melhorias e limpezas da conferência | T1 a T4 | — |

## Verificações

Desenvolvedor roda só o unitário relacionado, o e2e da tela mexida e a classe Java da área. Typecheck, lint e suítes completas
na CI. Cadastro e permissões passam por revisão separada antes de publicar.

-- V166: nomes dos campos alterados no evento de auditoria (plano docs/planos/ajustes-e-acabamento-21-12.md, A6). Só os nomes de
-- exibição ("Telefone"), separados por vírgula (a API recusa nome com vírgula); nunca valores nem conteúdo. Nulo = o evento não os registra.
ALTER TABLE auditoria ADD COLUMN campos_alterados text;

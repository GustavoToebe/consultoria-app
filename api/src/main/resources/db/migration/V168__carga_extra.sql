-- Carga extra (21/12, plano docs/planos/registro-e-acompanhamento-21-12.md, passo 1; número PROVISÓRIO, a coordenadora renumera
-- no merge com a origin/main).
-- A série guarda, além da carga em kg (sempre = base + adicional, arredondada uma vez), os dois componentes COMO O ALUNO OS
-- DIGITOU (valor e unidade): trocar a unidade de exibição nunca os reescreve. As quatro colunas vêm juntas ou nenhuma e sem
-- CHECK de propósito: constraint em tabela que já existe sai `quebra` no deploy sem queda (expand/contract, 14/12); quem confere
-- é o `SincronizacaoService` (RegrasDeCargaExtra), que recusa o registro, e o upsert grava as quatro de uma vez.
ALTER TABLE execucao_serie ADD COLUMN carga_base_valor numeric(8,2);
ALTER TABLE execucao_serie ADD COLUMN carga_base_unidade varchar(2);
ALTER TABLE execucao_serie ADD COLUMN carga_adicional_valor numeric(8,2);
ALTER TABLE execucao_serie ADD COLUMN carga_adicional_unidade varchar(2);

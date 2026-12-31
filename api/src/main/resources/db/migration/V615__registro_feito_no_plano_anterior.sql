-- D6 revista (29/12, docs/planos/pedidos-saraiva-01-12.md): o que o aluno fez no plano anterior passa a ser aceito. A marca é
-- decidida quando o servidor recebe o registro pela primeira vez. Sem cópia de dados: antes disso ele era recusado.
ALTER TABLE execucao_serie ADD COLUMN plano_anterior boolean NOT NULL DEFAULT false;
ALTER TABLE mobilidade_registro ADD COLUMN plano_anterior boolean NOT NULL DEFAULT false;
ALTER TABLE registro_cardio ADD COLUMN plano_anterior boolean NOT NULL DEFAULT false;

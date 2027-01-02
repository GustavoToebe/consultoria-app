-- Item 24 parte 4 (docs/planos/financeiro-24-4-reajuste-e-repasse.md; número provisório). Porcentagem do repasse de cada membro,
-- só para o relatório. Coluna anulável, sem constraint (deploy sem queda): a faixa é conferida na API.
ALTER TABLE usuario ADD COLUMN repasse_percentual numeric(5, 2);

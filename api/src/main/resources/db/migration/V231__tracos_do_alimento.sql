-- A marca de traço (`Tr`) do catálogo passa a acompanhar a cópia na biblioteca: os nutrientes (proteina, carboidrato,
-- gordura, fibra) que a fonte marca como traço, gravados como 0, separados por vírgula, como `catalogo_alimento.tracos`.
-- Nula = sem marca. As cópias já feitas ficam como estão: nada é deduzido de um zero.
ALTER TABLE alimento ADD COLUMN tracos varchar(60);

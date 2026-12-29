-- O "sim" do aluno para as fotos de antes e depois na página da consultoria (nula = não autorizou) e se o rosto pode aparecer.
ALTER TABLE aluno
    ADD COLUMN fotos_na_pagina_em timestamptz,
    ADD COLUMN rosto_na_pagina    boolean NOT NULL DEFAULT false;

export interface ItemExameAgenda {
  cd_procedimento: number | string;
  ds_procedimento: string;
  ds_modalidade?: string;
  cd_modalidade?: number | string;
  nr_tempo?: string;
  nr_valor?: string | number;
  sn_especial?: boolean;
  sn_preparo?: boolean;
  quantidade?: number;
}

export interface ParamsJsExameBase64 {
  exames: ItemExameAgenda[];
  cd_plano: number | string;
  cd_subplano?: number | string;
  cd_empresa: number | string;
  medicosSelecionados?: Record<string | number, number | string>;
}

function formatarNrValor(valor: string | number | undefined): string {
  if (typeof valor === "string" && valor.includes(",")) {
    return valor.trim();
  }
  const num = Number(String(valor ?? "0").replace(",", "."));
  const seguro = Number.isFinite(num) ? num : 0;
  return seguro.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function montarJsExameBase64(params: ParamsJsExameBase64): string {
  const {
    exames = [],
    cd_plano,
    cd_subplano = 0,
    cd_empresa,
    medicosSelecionados = {},
  } = params;

  const listaValida = (Array.isArray(exames) ? exames : []).filter(
    (e) => e && e.cd_procedimento != null && e.ds_procedimento,
  );

  // 1. Contar quantidade por cd_procedimento (suporta array repetido ou campo quantidade)
  const quantidadePorProcedimento = new Map<string, number>();
  for (const item of listaValida) {
    const chave = String(item.cd_procedimento);
    const qtdItem =
      typeof item.quantidade === "number" && item.quantidade > 0
        ? item.quantidade
        : 1;
    quantidadePorProcedimento.set(
      chave,
      (quantidadePorProcedimento.get(chave) ?? 0) + qtdItem,
    );
  }

  // 2. Deduplicar por cd_procedimento mantendo o primeiro registro completo
  const unicosPorCodigo = new Map<string, ItemExameAgenda>();
  for (const item of listaValida) {
    const chave = String(item.cd_procedimento);
    if (!unicosPorCodigo.has(chave)) {
      unicosPorCodigo.set(chave, item);
    }
  }

  // 3. Montar objetos no formato esperado pela API de horários
  const examesConvertidos = Array.from(unicosPorCodigo.values()).map((ex) => {
    const cdModalidade = Number(ex.cd_modalidade ?? 0);
    const cdMedico = Number(
      medicosSelecionados?.[cdModalidade] ??
        medicosSelecionados?.[String(cdModalidade)] ??
        0,
    );
    const nrTempo = String(ex.nr_tempo ?? "00:15:00");

    return {
      cd_modalidade: cdModalidade,
      cd_procedimento: Number(ex.cd_procedimento),
      ds_procedimento: String(ex.ds_procedimento),
      cd_medico: cdMedico,
      cd_plano: Number(cd_plano ?? 0),
      cd_subplano: Number(cd_subplano ?? 0),
      cd_empresa: Number(cd_empresa ?? 0),
      nr_tempo: nrTempo,
      nr_tempo_total: nrTempo,
      nr_valor: formatarNrValor(ex.nr_valor),
      sn_especial: Boolean(ex.sn_especial ?? false),
      sn_preparo: Boolean(ex.sn_preparo ?? false),
      nr_quantidade:
        quantidadePorProcedimento.get(String(ex.cd_procedimento)) ?? 1,
    };
  });

  const json = JSON.stringify(examesConvertidos);
  return Buffer.from(json, "utf-8").toString("base64");
}

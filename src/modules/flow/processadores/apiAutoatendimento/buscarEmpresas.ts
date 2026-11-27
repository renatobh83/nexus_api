import { buscarEmpresaAPI } from "../../../../integrations/genesis/services/autoatendimento/index.js";
import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";

function normalizarTexto(texto = ""): string {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buscarCandidatoOriginal(
  examesCandidatos: any[],
  item: { cd_procedimento?: any; ds_procedimento?: string },
) {
  const grupos = Array.isArray(examesCandidatos) ? examesCandidatos : [];
  const codAlvo =
    item?.cd_procedimento != null && item?.cd_procedimento !== ""
      ? String(item.cd_procedimento)
      : null;
  const descAlvo = normalizarTexto(item?.ds_procedimento ?? "");

  for (const grupo of grupos) {
    const candidatos = Array.isArray(grupo?.candidatos) ? grupo.candidatos : [];
    if (codAlvo) {
      const porCodigo = candidatos.find(
        (c: any) => String(c?.cd_procedimento ?? "") === codAlvo,
      );
      if (porCodigo) return porCodigo;
    }
    if (descAlvo) {
      const porDesc = candidatos.find(
        (c: any) => normalizarTexto(c?.ds_procedimento ?? "") === descAlvo,
      );
      if (porDesc) return porDesc;
    }
  }

  return null;
}

function consolidarExamesSelecionados(context: any) {
  const examesCandidatos = Array.isArray(context.examesCandidatos)
    ? context.examesCandidatos
    : [];

  const confirmadosIA = Array.isArray(
    context.dados_confirmar_exames?.exames_confirmados,
  )
    ? context.dados_confirmar_exames.exames_confirmados.filter(
        (item: any) => item && item.ds_procedimento,
      )
    : [];

  const baseItens =
    confirmadosIA.length > 0
      ? confirmadosIA
      : examesCandidatos
          .map((grupo: any) => {
            const proc = Array.isArray(grupo?.candidatos)
              ? grupo.candidatos[0]
              : null;
            if (!proc?.ds_procedimento) return null;
            return proc;
          })
          .filter(Boolean);

  return baseItens.map((item: any) => {
    const original = buscarCandidatoOriginal(examesCandidatos, item) ?? {};
    const cdProcedimento =
      item.cd_procedimento ?? original.cd_procedimento ?? null;
    const nrTempo = String(original.nr_tempo ?? item.nr_tempo ?? "00:15:00");

    return {
      cd_procedimento: cdProcedimento != null ? Number(cdProcedimento) : null,
      ds_procedimento: String(
        item.ds_procedimento ?? original.ds_procedimento ?? "",
      ).trim(),
      cd_modalidade: Number(original.cd_modalidade ?? item.cd_modalidade ?? 0),
      ds_modalidade: String(
        item.ds_modalidade ?? original.ds_modalidade ?? "",
      ).trim(),
      nr_tempo: nrTempo,
      nr_tempo_total: String(original.nr_tempo_total ?? nrTempo),
      nr_valor: original.nr_valor ?? item.nr_valor ?? "0,00",
      sn_preparo: Boolean(original.sn_preparo ?? item.sn_preparo ?? false),
      sn_especial: Boolean(original.sn_especial ?? item.sn_especial ?? false),
    };
  });
}

export async function buscarEmpresas(context: any) {
  const ticketId = context.ticket?.id;
  const sessao = await SessaoPacienteService.obter(ticketId);
  if (!sessao) {
    return {
      ...context,
      route: "output_2",
    };
  }

  const {
    examesCandidatos,
    examesCandidatosTexto,
    examesBuscaStatus,
    dados_coleta_exames,
    dados_confirmar_exames,
    ...contextLimpo
  } = context;

  const examesSelecionados = consolidarExamesSelecionados(context);
  const cdPlano = context.planoSelecionado?.cd_plano;
  const cdProcedimento = examesSelecionados
    .map((exame: { cd_procedimento: any }) => exame.cd_procedimento)
    .filter((cd: any) => cd != null && cd !== "")
    .join(",");

  const retornoEmpresas = await buscarEmpresaAPI({
    cdPlano,
    cdProcedimento,
  });

  const listaEmpresas = Array.isArray(retornoEmpresas) ? retornoEmpresas : [];

  // Remove duplicados por cd_empresa caso venha repetido
  const mapaUnidades = new Map<string, any>();
  for (const emp of listaEmpresas) {
    if (!emp?.ds_empresa) continue;
    const chave = String(emp.cd_empresa ?? emp.ds_empresa);
    if (!mapaUnidades.has(chave)) {
      mapaUnidades.set(chave, {
        cd_empresa: emp.cd_empresa ?? null,
        ds_empresa: String(emp.ds_empresa).trim(),
        ds_endereco: emp.ds_endereco ? String(emp.ds_endereco).trim() : null,
        ds_web: emp.ds_web ?? null,
        cd_plano_particular: emp.cd_plano_particular ?? null,
      });
    }
  }

  const unidadesDisponiveis = Array.from(mapaUnidades.values());

  const unidadesDisponiveisTexto = unidadesDisponiveis
    .map((u: any, index: number) => {
      const enderecoLinha = u.ds_endereco
        ? `\n   Endereço: ${u.ds_endereco}`
        : "";
      return `${index + 1}. ${u.ds_empresa}${u.cd_empresa != null ? ` (cód: ${u.cd_empresa})` : ""}${enderecoLinha}`;
    })
    .join("\n");

  return {
    ...contextLimpo,
    examesSelecionados,
    unidadesDisponiveis,
    unidadesDisponiveisTexto,
    unidadesStatus:
      unidadesDisponiveis.length === 0
        ? "sem_unidades"
        : unidadesDisponiveis.length === 1
          ? "unica_unidade"
          : "escolher_unidade",
    route: "output_1",
  };
}

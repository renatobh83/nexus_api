import Fuse from "fuse.js";

import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";
import { buscarExamesAPI } from "../../../../integrations/genesis/services/autoatendimento/index.js";

export async function buscarExames(context: any) {
  const ticketId = context.ticket.id;
  const sessao = await SessaoPacienteService.obter(ticketId);
  if (!sessao) {
    // sessão expirou ou não existe mais — precisa reidentificar o paciente
    return {
      ...context,
      route: "output_3",
    };
  }
  function normalizarTexto(texto = "") {
    return String(texto)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const examesSolicitados = Array.isArray(context.dados_coleta_exames?.exames)
    ? context.dados_coleta_exames.exames
    : [];
  // const termoBusca = normalizarTexto(termoOriginal);
  const data = await buscarExamesAPI(context.planoSelecionado.cd_plano);
  const procedimentosApi = Array.isArray(data) ? data : [];
  if (examesSolicitados.length === 0 || procedimentosApi.length === 0) {
    return {
      ...context,
      examesBuscaStatus: "sem_dados",
      examesCandidatos: [],
      examesCandidatosTexto: "",
    };
  }
  const procedimentosIndexados = procedimentosApi.map((proc) => ({
    ...proc,
    _buscaProcedimento: normalizarTexto(proc.ds_procedimento),
    _buscaModalidade: normalizarTexto(proc.ds_modalidade),
  }));
  const resultadosPorExame = examesSolicitados.map(
    (
      itemSolicitado: { codigo: any; modalidade: any; descricao: any },
      idx: number,
    ) => {
      const codigoInformado = itemSolicitado.codigo
        ? String(itemSolicitado.codigo).trim()
        : "";
      const modNorm = normalizarTexto(itemSolicitado.modalidade ?? "");
      const descNorm = normalizarTexto(itemSolicitado.descricao ?? "");

      // 1. Se o paciente informou código do procedimento, prioriza o match exato
      if (codigoInformado) {
        const exatoPorCodigo = procedimentosIndexados.find(
          (p) => String(p.cd_procedimento) === codigoInformado,
        );

        if (exatoPorCodigo) {
          const { _buscaProcedimento, _buscaModalidade, ...procLimpo } =
            exatoPorCodigo;
          return {
            indiceSolicitado: idx + 1,
            solicitado: itemSolicitado,
            status: "encontrado",
            candidatos: [procLimpo],
          };
        }
      }

      // 2. Filtra pela modalidade quando informada para evitar cruzar modalidades diferentes
      const baseCandidatos = modNorm
        ? procedimentosIndexados.filter((p) =>
            p._buscaModalidade.includes(modNorm),
          )
        : procedimentosIndexados;

      const listaParaFuse =
        baseCandidatos.length > 0 ? baseCandidatos : procedimentosIndexados;

      const termoBusca = [modNorm, descNorm].filter(Boolean).join(" ");
      if (!termoBusca) {
        return {
          indiceSolicitado: idx + 1,
          solicitado: itemSolicitado,
          status: "nao_encontrado",
          candidatos: [],
        };
      }

      const fuse = new Fuse(listaParaFuse, {
        keys: ["_buscaProcedimento"],
        includeScore: true,
        threshold: 0.45,
        ignoreLocation: true,
      });

      const matches = fuse.search(descNorm || termoBusca);

      if (matches.length === 0) {
        return {
          indiceSolicitado: idx + 1,
          solicitado: itemSolicitado,
          status: "nao_encontrado",
          candidatos: [],
        };
      }

      const candidatos = matches.slice(0, 5).map((m) => {
        const { _buscaProcedimento, _buscaModalidade, ...procLimpo } = m.item;
        return {
          ...procLimpo,
          score: m.score,
        };
      });

      return {
        indiceSolicitado: idx + 1,
        solicitado: itemSolicitado,
        status: candidatos.length === 1 ? "encontrado" : "escolher_exame",
        candidatos,
      };
    },
  );
  const temPendenciaEscolha = resultadosPorExame.some(
    (r: { status: string }) =>
      r.status === "escolher_exame" || r.status === "nao_encontrado",
  );

  const examesCandidatosTexto = resultadosPorExame
    .map(
      (r: {
        indiceSolicitado: any;
        solicitado: { modalidade: any; descricao: any };
        candidatos: any[];
      }) => {
        const cabecalho =
          `Exame ${r.indiceSolicitado} (${r.solicitado.modalidade ?? ""} ${r.solicitado.descricao ?? ""}):`.trim();
        if (r.candidatos.length === 0) {
          return `${cabecalho}\n- Nenhum procedimento correspondente encontrado`;
        }
        const linhas = r.candidatos
          .map(
            (
              c: {
                cd_procedimento: any;
                ds_procedimento: any;
                ds_modalidade: any;
              },
              i: number,
            ) =>
              `  ${i + 1}. [${c.cd_procedimento}] ${c.ds_procedimento} (${c.ds_modalidade})`,
          )
          .join("\n");
        return `${cabecalho}\n${linhas}`;
      },
    )
    .join("\n\n");

  return {
    ...context,
    examesBuscaStatus: temPendenciaEscolha ? "confirmar_exames" : "confirmado",
    examesCandidatos: resultadosPorExame,
    examesCandidatosTexto,
    route: "output_1",
  };
}

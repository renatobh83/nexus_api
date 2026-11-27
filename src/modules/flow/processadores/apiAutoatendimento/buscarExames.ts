import Fuse from "fuse.js";

import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";
import {
  buscarExamesAPI,
  buscarPrecoExameAPI,
} from "../../../../integrations/genesis/services/autoatendimento/index.js";

function parseValorParticular(retorno: any): number {
  const item = Array.isArray(retorno) ? retorno[0] : retorno;
  const raw = item?.nr_vl_particular;
  if (raw == null) return 0;

  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : 0;
  }

  // Trata formatos como "0,00", "1.250,50" ou "150.00"
  const limpo = String(raw).trim().replace(/\s+/g, "");
  const normalizado =
    limpo.includes(",") && limpo.includes(".")
      ? limpo.replace(/\./g, "").replace(",", ".")
      : limpo.replace(",", ".");

  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : 0;
}

function formatarMoedaBR(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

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

  function normalizarDescricaoBusca(desc = ""): string {
    return normalizarTexto(desc)
      .replace(/\babdominal\b/g, "abdome")
      .replace(/\babdomen\b/g, "abdome")
      .replace(/\bcraniano\b/g, "cranio")
      .replace(/\bpelvica\b/g, "pelve")
      .replace(/\btoracica\b/g, "torax")
      .trim();
  }

  function expandirTermosModalidade(modNorm = ""): string {
    if (!modNorm) return "";

    const mapaExpansao: Record<string, string> = {
      tc: "tc tomografia computadorizada",
      tomografia: "tomografia tc computadorizada",
      rm: "rm ressonancia magnetica",
      ressonancia: "ressonancia rm magnetica",
      usg: "usg ultrassom ultrassonografia ecografia",
      ultrassom: "ultrassom ultrassonografia usg ecografia",
      ultrassonografia: "ultrassonografia ultrassom usg ecografia",
      rx: "rx raio x",
      "raio x": "raio x rx",
    };

    return mapaExpansao[modNorm] ?? modNorm;
  }

  const examesSolicitados = Array.isArray(context.dados_coleta_exames?.exames)
    ? context.dados_coleta_exames.exames
    : [];

  const cdPlano = context.planoSelecionado?.cd_plano;
  const data = await buscarExamesAPI(cdPlano);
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
    _buscaDescricao: normalizarDescricaoBusca(proc.ds_procedimento),
    _buscaModalidade: normalizarTexto(proc.ds_modalidade),
  }));

  const resultadosPorExame = examesSolicitados.map(
    (itemSolicitado: { modalidade: any; descricao: any }, idx: number) => {
      const modNorm = normalizarTexto(itemSolicitado.modalidade ?? "");
      const descNorm = normalizarDescricaoBusca(itemSolicitado.descricao ?? "");
      const modExpandida = expandirTermosModalidade(modNorm);
      const tokensMod = modExpandida.split(" ").filter(Boolean);

      const candidatosModalidade =
        tokensMod.length > 0
          ? procedimentosIndexados.filter((p: any) => {
              const textoCompleto = `${p._buscaModalidade} ${p._buscaDescricao}`;
              return tokensMod.some((tok) =>
                new RegExp(`\\b${tok}\\b`).test(textoCompleto),
              );
            })
          : procedimentosIndexados;

      const baseBusca =
        candidatosModalidade.length > 0
          ? candidatosModalidade
          : procedimentosIndexados;

      const termoBusca = descNorm || modNorm;
      if (!termoBusca) {
        return {
          indiceSolicitado: idx + 1,
          solicitado: itemSolicitado,
          status: "nao_encontrado",
          candidatos: [],
        };
      }

      const palavrasChave = descNorm
        .split(" ")
        .filter(
          (w) =>
            w.length >= 3 &&
            !["de", "da", "do", "das", "dos", "com"].includes(w),
        );

      const matchesDiretos =
        palavrasChave.length > 0
          ? baseBusca.filter((p: any) =>
              palavrasChave.every((palavra) =>
                p._buscaDescricao.includes(palavra),
              ),
            )
          : [];

      let candidatosFinais: any[] = [];
      if (matchesDiretos.length > 0) {
        candidatosFinais = matchesDiretos.slice(0, 8).map((item: any) => {
          const { _buscaDescricao, _buscaModalidade, ...procLimpo } = item;
          const valorNum =
            typeof item.vl_particular === "number" ? item.vl_particular : 0;
          return {
            ...procLimpo,
            cd_procedimento: Number(procLimpo.cd_procedimento),
            ds_procedimento: String(procLimpo.ds_procedimento ?? "").trim(),
            cd_modalidade: Number(procLimpo.cd_modalidade ?? 0),
            ds_modalidade: String(procLimpo.ds_modalidade ?? "").trim(),
            nr_tempo: String(procLimpo.nr_tempo ?? "00:15:00"),
            sn_preparo: Boolean(procLimpo.sn_preparo ?? false),
            nr_valor:
              procLimpo.nr_valor ??
              valorNum.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
            score: 0,
          };
        });
      } else {
        const fuse = new Fuse(baseBusca, {
          keys: [
            { name: "_buscaDescricao", weight: 0.8 },
            { name: "_buscaModalidade", weight: 0.2 },
          ],
          includeScore: true,
          threshold: 0.6,
          ignoreLocation: true,
        });

        const matchesFuse = fuse.search(termoBusca);
        candidatosFinais = matchesFuse.slice(0, 5).map((m: any) => {
          const { _buscaDescricao, _buscaModalidade, ...procLimpo } = m.item;
          const valorNum =
            typeof m.item.vl_particular === "number" ? m.item.vl_particular : 0;
          return {
            ...procLimpo,
            cd_procedimento: Number(procLimpo.cd_procedimento),
            ds_procedimento: String(procLimpo.ds_procedimento ?? "").trim(),
            cd_modalidade: Number(procLimpo.cd_modalidade ?? 0),
            ds_modalidade: String(procLimpo.ds_modalidade ?? "").trim(),
            nr_tempo: String(procLimpo.nr_tempo ?? "00:15:00"),
            sn_preparo: Boolean(procLimpo.sn_preparo ?? false),
            nr_valor:
              procLimpo.nr_valor ??
              valorNum.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }),
            score: 0,
          };
        });
      }

      if (candidatosFinais.length === 0) {
        return {
          indiceSolicitado: idx + 1,
          solicitado: itemSolicitado,
          status: "nao_encontrado",
          candidatos: [],
        };
      }

      return {
        indiceSolicitado: idx + 1,
        solicitado: itemSolicitado,
        status:
          candidatosFinais.length === 1 ? "confirmado" : "confirmar_exames",
        candidatos: candidatosFinais,
      };
    },
  );

  // Consulta valores para os candidatos com cd_plano e cd_procedimento (com cache na execução)
  const cacheValores = new Map<string, number>();

  await Promise.all(
    resultadosPorExame.map(async (grupo: any) => {
      if (!Array.isArray(grupo.candidatos)) return;

      await Promise.all(
        grupo.candidatos.map(async (cand: any) => {
          if (!cdPlano || cand?.cd_procedimento == null) {
            cand.vl_particular = 0;
            return;
          }

          const chave = `${cdPlano}:${cand.cd_procedimento}`;
          if (cacheValores.has(chave)) {
            cand.vl_particular = cacheValores.get(chave) ?? 0;
            return;
          }

          try {
            const respValor = await buscarPrecoExameAPI({
              cdPlano: cdPlano,
              cdProcedimento: cand.cd_procedimento,
            });
            console.log(respValor);
            const valorNum = parseValorParticular(respValor);
            cacheValores.set(chave, valorNum);
            cand.vl_particular = valorNum;
          } catch {
            cand.vl_particular = 0;
          }
        }),
      );
    }),
  );

  const precisaConfirmar = resultadosPorExame.some(
    (r: { status: string }) =>
      r.status === "confirmar_exames" || r.status === "nao_encontrado",
  );

  const examesCandidatosTexto = resultadosPorExame
    .map((r: any) => {
      const rotulo =
        `Exame ${r.indiceSolicitado} (${r.solicitado.modalidade ?? ""} ${r.solicitado.descricao ?? ""}):`.trim();

      if (r.candidatos.length === 0) {
        return `${rotulo}\n- Nenhuma opção encontrada`;
      }

      const linhas = r.candidatos
        .map((c: any, i: number) => {
          const infoExtra = [
            c.ds_modalidade,
            c.cd_procedimento != null ? `cód: ${c.cd_procedimento}` : null,
          ]
            .filter(Boolean)
            .join(" | ");

          const sufixoValor =
            typeof c.vl_particular === "number" && c.vl_particular > 0
              ? ` - Valor: ${formatarMoedaBR(c.vl_particular)}`
              : "";

          return `  ${i + 1}. ${c.ds_procedimento}${infoExtra ? ` (${infoExtra})` : ""}${sufixoValor}`;
        })
        .join("\n");

      return `${rotulo}\n${linhas}`;
    })
    .join("\n\n");

  return {
    ...context,
    examesBuscaStatus: precisaConfirmar ? "confirmar_exames" : "confirmado",
    examesCandidatos: resultadosPorExame,
    examesCandidatosTexto,
  };
}

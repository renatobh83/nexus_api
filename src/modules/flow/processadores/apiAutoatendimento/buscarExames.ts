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
  console.log(procedimentosApi);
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

      // 1. Filtra candidatos que combinem com a modalidade (seja em ds_modalidade ou no início/texto de ds_procedimento)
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
      // 2. Match direto por substring/palavra na descrição normalizada (ex: "abdome" acha "us abdome superior", "us abdome total", "us parede abdominal")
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
          return {
            ...procLimpo,
            score: 0,
          };
        });
      } else {
        // 3. Fallback com Fuse.js usando apenas o termo da descrição (mais flexível)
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
        candidatosFinais = matchesFuse.slice(0, 5).map((m) => {
          const { _buscaDescricao, _buscaModalidade, ...procLimpo } = m.item;
          return {
            ...procLimpo,
            score: m.score,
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
        .map(
          (c: any, i: number) =>
            `  ${i + 1}. ${c.ds_procedimento}${c.ds_modalidade ? ` (${c.ds_modalidade})` : ""}`,
        )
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

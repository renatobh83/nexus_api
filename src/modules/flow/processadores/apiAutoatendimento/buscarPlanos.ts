import Fuse from "fuse.js";
import { buscarPlanosAPI } from "../../../../integrations/genesis/services/autoatendimento/index.js";
import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";

function formatarOpcoesPlano(candidatos: any[]) {
  return candidatos
    .map((item: { ds_fornecedor: any; ds_plano: any }, idx: number) => {
      const numero = idx + 1;
      const fornecedor = item.ds_fornecedor ? ` (${item.ds_fornecedor})` : "";
      return `${numero}. ${item.ds_plano}${fornecedor}`;
    })
    .join("\n");
}
export async function buscarPlanos(context: any) {
  const ticketId = context.ticket.id;
  const sessao = await SessaoPacienteService.obter(ticketId);
  if (!sessao) {
    // sessão expirou ou não existe mais — precisa reidentificar o paciente
    return {
      ...context,
      route: "output_3",
    };
  }
  const normalizarTexto = (texto = "") =>
    texto
      .toString()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const modalidade = context.dados_triagem_convenio?.modalidade;

  if (modalidade === "particular") {
    // Não roda Fuse nem consulta plano; já segue como particular
    return {
      ...context,
      planoStatus: "particular",
      planoSelecionado: null,
      opcoesPlano: [],
      opcoesPlanoTexto: "",
      route: "output_2",
    };
  }
  const termoOriginal = context.dados_triagem_convenio?.convenio_nome ?? "";
  const termoBusca = normalizarTexto(termoOriginal);
  const data = await buscarPlanosAPI();
  const listaPlanos = Array.isArray(data) ? data : [];
  if (!termoBusca || listaPlanos.length === 0) {
    return {
      ...context,
      planoStatus: "nao_encontrado",
      route: "output_3",
    };
  }

  // 2. Indexa os planos normalizados para o Fuse
  const planosIndexados = listaPlanos.map((plano) => ({
    ...plano,
    _buscaPlano: normalizarTexto(plano.ds_plano),
  }));

  const fuse = new Fuse(planosIndexados, {
    keys: [{ name: "_buscaPlano", weight: 0.8 }],
    includeScore: true,
    threshold: 0.35, // Ajuste conforme a tolerância desejada (0 = exato, 1 = qualquer coisa)
    ignoreLocation: true,
  });
  const resultados = fuse.search(termoBusca);
  if (resultados.length === 0) {
    return {
      ...context,
      planoStatus: "nao_encontrado",
      planoSelecionado: null,
      opcoesPlano: [],
      opcoesPlanoTexto: "",
      route: "output_3",
    };
  }
  // 3. Sempre monta a lista para o cliente escolher o plano exato
  const candidatos = resultados.slice(0, 5).map((r, index) => {
    const { _buscaPlano, _buscaFornecedor, score, ...planoLimpo } = r.item;
    return {
      indice: index + 1,
      ...planoLimpo,
    };
  });
  return {
    ...context,
    planoStatus: "escolher_plano",
    planoSelecionado: null,
    opcoesPlano: candidatos,
    opcoesPlanoTexto: formatarOpcoesPlano(candidatos),
    route: "output_1",
  };
}

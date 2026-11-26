import { obsPlanoSelecionado } from "../../../../integrations/genesis/services/autoatendimento/index.js";
import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";

function limparHtmlParaTexto(html = ""): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function obsPlano(context: any) {
  const {
    opcoesPlano,
    opcoesPlanoTexto,
    dados_confirmar_plano,
    planoStatus,
    dados_triagem_convenio,
    ...contextLimpo
  } = context;
  const ticketId = context.ticket.id;
  const sessao = await SessaoPacienteService.obter(ticketId);
  if (!sessao) {
    return {
      ...context,
      route: "output_2",
    };
  }
  const escolhido = context.dados_confirmar_plano ?? {};
  const candidatos = Array.isArray(context.opcoesPlano)
    ? context.opcoesPlano
    : [];
  const itemEncontrado =
    candidatos.find(
      (p: { indice: number }) =>
        p.indice === Number(escolhido.indice_plano_escolhido),
    ) ?? null;
  if (!itemEncontrado) {
    return {
      ...contextLimpo,
      planoSelecionado: null,
      orientacao_plano: "",
      possui_orientacao_plano: false,
      route: "output_2",
    };
  }
  const planoSelecionado = {
    modalidade: dados_triagem_convenio?.modalidade ?? "convenio",
    cd_plano: itemEncontrado.cd_plano,
    ds_plano: itemEncontrado.ds_plano,
    cd_fornecedor: itemEncontrado.cd_fornecedor,
    ds_fornecedor: itemEncontrado.ds_fornecedor,
  };
  const data = await obsPlanoSelecionado(itemEncontrado.cd_plano);
  const infoPlano = Array.isArray(data) ? data[0] : data;
  let orientacaoTexto = "";
  if (infoPlano?.ds_infoweb) {
    const decoded = Buffer.from(infoPlano.ds_infoweb, "base64").toString(
      "utf-8",
    );
    orientacaoTexto = limparHtmlParaTexto(decoded);
  }
  return {
    ...contextLimpo,
    planoSelecionado,
    orientacao_plano: orientacaoTexto,
    possui_orientacao_plano: orientacaoTexto.length > 0,
    route: "output_1",
  };
}

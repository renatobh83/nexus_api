import { schedulingApi } from "./services/scheduling_api/index.js";

export const checkBot = async (input: any, config: any) => {
  
  const contatos = Array.isArray(input.contatos) ? input.contatos : [];
  if (!contatos.length) throw new Error("Nenhum contato para enviar");
  const { contatos: _omit, ...restInput } = input;

  const resultado = { enfileirados: 0, ignorados: 0, erros: 0 };
  let ordem = 0;

  for (const contato of contatos) {
  try {
    const payload = ProcessBodyData(contato.notificacao);
    if (payload.bot === "agenda") {
      await schedulingApi(restInput, contato, payload, config, ordem++);
      resultado.enfileirados++;
    } else {
      resultado.ignorados++;                         // outros bots
    }
  } catch (err) {
    resultado.erros++;
    console.error("Falha ao enfileirar contato", contato?.idExterno, err);
  }
}

  return resultado;
};

export const ProcessBodyData = (body: string): any => {
  const parsed = JSON.parse(body);

  parsed.dados_agendamentos = parsed.dados_agendamentos
    .replace(/^\[\(/, "")
    .replace(/\)\]$/, "")
    .split(/\), \(/)
    .map((str: string) => str.split(","))
    .map(([idExterno, Procedimento, Hora]: string[]) => ({
      idExterno: parseInt(idExterno, 10),
      Procedimento: parseInt(Procedimento, 10),
      Hora,
    }));

  return parsed;
};

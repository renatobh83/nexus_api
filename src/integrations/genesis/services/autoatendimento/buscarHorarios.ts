import { ExternalApiClient } from "../../client/ExternalApiClient.js";

export async function buscarHorariosAPI(
  client: ExternalApiClient,
  payload: Record<string, any>,
): Promise<any> {
  const url = `/doAgendaSemanal`;
  const body = new URLSearchParams();
  body.append(
    "cd_horario",
    payload.cd_horario == null ? "" : String(payload.cd_horario),
  );
  body.append("cd_atendimento", String(payload.cd_atendimento ?? 0));
  body.append("cd_paciente", String(payload.cd_paciente ?? 0));
  body.append("cd_empresa", String(payload.cd_empresa ?? 0));
  body.append("cd_plano", String(payload.cd_plano ?? 0));
  body.append("cd_subplano", String(payload.cd_subplano ?? 0));
  body.append("dt_data", String(payload.dt_data ?? ""));
  body.append("dt_hora", String(payload.dt_hora ?? "07:00"));
  body.append("dt_hora_fim", String(payload.dt_hora_fim ?? "18:00"));
  body.append("sn_consulta", String(Boolean(payload.sn_consulta ?? false)));
  body.append("js_exame", String(payload.js_exame ?? ""));
  body.append("cd_plano_particular", String(payload.cd_plano_particular ?? 0));
  for (const [chave, valor] of Object.entries(payload)) {
    if (body.has(chave) || valor === undefined) continue;
    if (valor === null) {
      body.append(chave, "");
    } else if (typeof valor === "object") {
      body.append(chave, JSON.stringify(valor));
    } else {
      body.append(chave, String(valor));
    }
  }
  try {
    return await client.post(url, body, {
      formEncoded: true,
    });
  } catch (error: any) {
    throw error;
  }
}

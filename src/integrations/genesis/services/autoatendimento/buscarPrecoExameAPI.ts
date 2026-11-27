import { ExternalApiClient } from "../../client/ExternalApiClient.js";
type ofDocumento = {
  cdPlano: string;
  cdProcedimento: string;
};

export async function buscarPrecoExameAPI(
  client: ExternalApiClient,
  documento: ofDocumento,
): Promise<any> {
  const url = `doProcedimentoValor`;
  const body = new URLSearchParams();
  body.append("cd_plano", documento.cdPlano.toString());
  body.append("cd_procedimento", documento.cdProcedimento.toString());

  try {
    return await client.post(url, body, {
      formEncoded: true,
    });
  } catch (error: any) {
    throw error;
  }
}

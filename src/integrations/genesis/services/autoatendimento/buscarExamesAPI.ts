import { ExternalApiClient } from "../../client/ExternalApiClient.js";

export async function buscarExamesAPI(
  client: ExternalApiClient,
  cdPlano: string,
): Promise<any> {
  const url = `doListaProcedimento`;
  const body = new URLSearchParams();
  body.append("cd_plano", cdPlano.toString());

  try {
    return await client.post(url, body, {
      formEncoded: true,
    });
  } catch (error: any) {
    throw error;
  }
}

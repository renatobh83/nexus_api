import { ExternalApiClient } from "../../client/ExternalApiClient.js";

export async function buscarPlanosAPI(client: ExternalApiClient): Promise<any> {
  const url = "doListaPlano";

  try {
    return await client.post(url, {
      formEncoded: true,
    });
  } catch (error: any) {
    throw error;
  }
}
export async function obsPlanoSelecionado(
  client: ExternalApiClient,
  cdPlano: string,
): Promise<any> {
  const url = `doPlanoAviso?cd_plano=${cdPlano}`;
  try {
    const body = new URLSearchParams();
    body.append("cd_plano", cdPlano.toString());

    return await client.post(url, body, {
      formEncoded: true,
    });
  } catch (error: any) {
    throw error;
  }
}

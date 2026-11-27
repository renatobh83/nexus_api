import { ExternalApiClient } from "../../client/ExternalApiClient.js";
type ofDocumento = {
  cdPlano: string;
  cdProcedimento: string;
};
export async function buscarEmpresaAPI(
  client: ExternalApiClient,
  documento: ofDocumento,
): Promise<any> {
  const url = `/doListaEmpresaExame`;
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

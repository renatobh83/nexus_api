import { getExternalApiClient } from "../../client/index.js";
import { IntegracaoService } from "../../../../modules/externals/integrationConfig.service.js";

import { buscarCadastro as _buscarCadastro } from "./buscarCadastro.js";
import { buscarAtendimento as _buscarAtendimento } from "./buscarAtendimento.js";
import { baixarEEnviarLaudo as _baixarEEnvarLaudo } from "./baixarEEnviarLaudo.js";
import { buscarAgendamentos as _buscarAgendamentos } from "./buscarAgendamentos.js";
import { buscarPreparo as _buscarPreparo } from "./buscarPreparo.js";
import { confirmarAgendamento as _confirmarAgendamento } from "./confirmarAgendamento.js";
import { cancelarAgendamento as _cancelarAgendamento } from "./ cancelarAgendamento.js";
import { cadastrarSenha as _cadastrarSenha } from "./recuperarECadastrar.js";
import {
  buscarPlanosAPI as _buscarPlanosAPI,
  obsPlanoSelecionado as _obsPlanoSelecionado,
} from "./buscarPlanosAPI.js";
import { buscarExamesAPI as _buscarExamesAPI } from "./buscarExamesAPI.js";
import { buscarPrecoExameAPI as _buscarPrecoExameAPI } from "./buscarPrecoExameAPI.js";
import { buscarEmpresaAPI as _buscarEmpresaAPI } from "./buscarEmpresaAPI.js";
import { buscarHorariosAPI as _buscarHorariosAPI } from "./buscarHorarios.js";
// ─── INICIALIZAÇÃO ASSÍNCRONA ───
let client: any = null;
let integracao: any = null;

export async function initializeAutoatendimento() {
  if (!client) {
    const integracaoService = new IntegracaoService();
    integracao = await integracaoService.getIntegrationConfig(
      "autoatendimento",
      "2",
    );
    client = getExternalApiClient(integracao);
  }
  return client;
}

// ─── FUNÇÕES QUE GARANTEM QUE O CLIENT ESTÁ INICIALIZADO ───
async function getClient() {
  if (!client) {
    await initializeAutoatendimento();
  }
  return client;
}

// ─── EXPORTA AS FUNÇÕES ───
export const buscarCadastro = async (documento: any) => {
  const client = await getClient();
  return _buscarCadastro(client, documento);
};

export const buscarAtendimento = async (documento: any) => {
  const client = await getClient();
  return _buscarAtendimento(client, documento);
};

export const baixarLaudo = async (documento: any) => {
  const client = await getClient();
  return _baixarEEnvarLaudo(client, documento);
};

export const buscarAgendamentos = async (document: any) => {
  const client = await getClient();
  return _buscarAgendamentos(client, document);
};

export const buscarPreparo = async (document: any) => {
  const client = await getClient();
  return _buscarPreparo(client, document);
};
export const agendamentoConfirma = async (document: any) => {
  const client = await getClient();
  return _confirmarAgendamento(client, document);
};

export const agendamentoCancela = async (document: any) => {
  const client = await getClient();
  return _cancelarAgendamento(client, document);
};

export const cadastrarSenha = async (document: any) => {
  const client = await getClient();
  return _cadastrarSenha(client, document);
};
export const buscarPlanosAPI = async () => {
  const client = await getClient();
  return _buscarPlanosAPI(client);
};
export const obsPlanoSelecionado = async (document: any) => {
  const client = await getClient();
  return _obsPlanoSelecionado(client, document);
};

export const buscarExamesAPI = async (document: any) => {
  const client = await getClient();
  return _buscarExamesAPI(client, document);
};
export const buscarPrecoExameAPI = async (document: any) => {
  const client = await getClient();
  return _buscarPrecoExameAPI(client, document);
};

export const buscarEmpresaAPI = async (document: any) => {
  const client = await getClient();
  return _buscarEmpresaAPI(client, document);
};

export const buscarHorariosAPI = async (document: Record<string, any>) => {
  const client = await getClient();
  return _buscarHorariosAPI(client, document);
};

type ProcessadorHandler = (context: any) => Promise<any>;
import { baixarEEnviarLaudo } from "./apiAutoatendimento/baixarEEnviarLaudo.js";
import { buscarEmpresas } from "./apiAutoatendimento/buscarEmpresas.js";
import { buscarExames } from "./apiAutoatendimento/buscarExames.js";
import { buscarHorarios } from "./apiAutoatendimento/buscarHorarios.js";
import { buscarPlanos } from "./apiAutoatendimento/buscarPlanos.js";
import { cancelarAgendamento } from "./apiAutoatendimento/cancelarAgendamento.js";
import { confirmarAgendamento } from "./apiAutoatendimento/confirmarAgendamento.js";
import { consultarAgendamentos } from "./apiAutoatendimento/consultarAgendamentos.js";
import { laudos } from "./apiAutoatendimento/laudos.js";
import { obsPlano } from "./apiAutoatendimento/obsPlano.js";
import { preparoExame } from "./apiAutoatendimento/preparoExame.js";
import { processarAcaoAgendamento } from "./apiAutoatendimento/processarAcaoAgendamento.js";
import { validarCadastro } from "./apiAutoatendimento/validarCadastro.js";

import { rotearAtendimento } from "./rotearAtendimento.js";

export const processadores: Record<string, ProcessadorHandler> = {
  validarCadastro,
  rotearAtendimento,
  laudos,
  baixarEEnviarLaudo,
  consultarAgendamentos,
  processarAcaoAgendamento,
  preparoExame,
  confirmarAgendamento,
  cancelarAgendamento,
  buscarPlanos,
  obsPlano,
  buscarExames,
  buscarEmpresas,
  buscarHorarios,
};

import { buscarHorariosAPI } from "../../../../integrations/genesis/services/autoatendimento/index.js";
import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";

import { montarJsExameBase64 } from "./montarJsExameBase64.js";

const MAPA_DIAS_SEMANA: Record<string, string> = {
  sun: "Domingo",
  mon: "Segunda-feira",
  tue: "Terça-feira",
  wed: "Quarta-feira",
  thu: "Quinta-feira",
  fri: "Sexta-feira",
  sat: "Sábado",
};

export function formatarDataBR(date: Date): string {
  const dia = String(date.getDate()).padStart(2, "0");
  const mes = String(date.getMonth() + 1).padStart(2, "0");
  const ano = date.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

function parseDataBR(dataStr = ""): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dataStr).trim());
  if (!match) return null;
  const dia = Number(match[1]);
  const mes = Number(match[2]) - 1;
  const ano = Number(match[3]);
  const dt = new Date(ano, mes, dia);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function adicionarDiasBR(dataBaseBR: string, dias: number): string {
  const base = parseDataBR(dataBaseBR) ?? new Date();
  const copia = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + dias,
  );
  return formatarDataBR(copia);
}

function processarHorarios(retornoApi: any[], dataInicioFallback?: string) {
  const lista = Array.isArray(retornoApi) ? retornoApi : [];

  const disponiveis = lista
    .map((item: any) => {
      const cods = String(item?.cod ?? "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const horaInicio = String(item?.hora ?? "").trim();
      const horaFim = String(item?.final ?? "").trim();
      const dia = String(item?.dia ?? "").trim();
      const chaveDia = String(item?.nome ?? "")
        .trim()
        .toLowerCase();
      const diaSemana = MAPA_DIAS_SEMANA[chaveDia] ?? item?.nome ?? "";

      const temVaga = cods.length > 0 || Boolean(horaInicio || horaFim);
      if (!temVaga || !dia) return null;

      const faixaHora =
        horaInicio && horaFim
          ? `${horaInicio} às ${horaFim}`
          : horaInicio || horaFim || "Horário a confirmar";

      return {
        dia,
        diaSemana,
        horaInicio,
        horaFim,
        faixaHora,
        cods,
        qtdSlots: cods.length,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const textoFormatado =
    disponiveis.length > 0
      ? disponiveis
          .map(
            (d, idx) =>
              `${idx + 1}. ${d.dia} (${d.diaSemana}) — ${d.faixaHora}`,
          )
          .join("\n")
      : "Nenhuma disponibilidade encontrada neste período de 7 dias.";

  const datasConsultadas = lista
    .map((i: any) => String(i?.dia ?? "").trim())
    .filter(Boolean);

  const periodoInicio = datasConsultadas[0] ?? (dataInicioFallback || null);
  const periodoFim =
    datasConsultadas[datasConsultadas.length - 1] ??
    (periodoInicio ? adicionarDiasBR(periodoInicio, 6) : null);

  const periodoTexto =
    periodoInicio && periodoFim
      ? `${periodoInicio} a ${periodoFim}`
      : (periodoInicio ?? "Período de 7 dias");

  return {
    disponiveis,
    textoFormatado,
    periodoInicio,
    periodoFim,
    periodoTexto,
  };
}

export async function buscarHorarios(context: any) {
  const ticketId = context.ticket?.id;
  const sessao = await SessaoPacienteService.obter(ticketId);
  if (!sessao) {
    return {
      ...context,
      route: "output_3",
    };
  }

  const dadosPeriodo =
    context.dados_horarios_disponiveis ?? context.dados_horarios ?? {};
  const inicioAtual =
    context.periodoHorariosInicio ?? formatarDataBR(new Date());

  let dtData = inicioAtual;

  if (dadosPeriodo.buscar_outro_periodo) {
    if (
      dadosPeriodo.data_referencia &&
      parseDataBR(dadosPeriodo.data_referencia)
    ) {
      dtData = dadosPeriodo.data_referencia.trim();
    } else {
      dtData = adicionarDiasBR(inicioAtual, 7);
    }
  }

  const unidade = context.unidade_selecionada ?? {};
  const plano = context.planoSelecionado ?? {};
  const exames = Array.isArray(context.examesSelecionados)
    ? context.examesSelecionados
    : [];

  const jsExameBase64 = montarJsExameBase64({
    exames,
    cd_plano: plano?.cd_plano ?? 0,
    cd_subplano: plano?.cd_subplano ?? 0,
    cd_empresa: unidade?.cd_empresa ?? 0,
    medicosSelecionados: context.medicosSelecionados ?? {},
  });

  const payload = {
    cd_horario: null,
    cd_atendimento: 0,
    cd_paciente: Number(sessao?.cd_paciente ?? context.cd_paciente ?? 0),
    cd_empresa: Number(unidade?.cd_empresa ?? 0),
    cd_plano: Number(plano?.cd_plano ?? 0),
    cd_subplano: Number(plano?.cd_subplano ?? 0),
    dt_data: dtData,
    dt_hora: dadosPeriodo.dt_hora || "07:00",
    dt_hora_fim: dadosPeriodo.dt_hora_fim || "18:00",
    sn_consulta: false,
    js_exame: jsExameBase64,
    cd_plano_particular: Number(unidade?.cd_plano_particular ?? 0),
  };

  const retornoApi = await buscarHorariosAPI(payload);
  const processado = processarHorarios(retornoApi, dtData);

  const dadosPeriodoLimpos = {
    ...dadosPeriodo,
    buscar_outro_periodo: false,
    data_referencia: null,
  };

  return {
    ...context,
    periodoHorariosInicio: processado.periodoInicio ?? dtData,
    periodoHorariosFim: processado.periodoFim,
    periodoHorariosTexto: processado.periodoTexto,
    horariosDisponiveis: processado.disponiveis,
    horariosDisponiveisTexto: processado.textoFormatado,
    horariosStatus:
      processado.disponiveis.length > 0 ? "disponiveis" : "sem_horarios",
    dados_horarios_disponiveis: dadosPeriodoLimpos,
    dados_horarios: dadosPeriodoLimpos,
    route: "output_1",
  };
}

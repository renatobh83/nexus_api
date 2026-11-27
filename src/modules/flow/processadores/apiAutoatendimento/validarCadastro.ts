import { buscarCadastro } from "../../../../integrations/genesis/services/autoatendimento/index.js";
import { SessaoPacienteService } from "../../../../integrations/genesis/services/autoatendimento/SessaoPacienteService.js";
import { generateRegistrationLink } from "../../../../integrations/genesis/Helpers/generateRegistrationLink.js";
import { redis } from "../../../../config/redis.js";

const USAR_CACHE_LOGIN_DEV =
  process.env.NODE_ENV !== "production" &&
  process.env.CACHE_LOGIN_DEV !== "false";

const TTL_LOGIN_DEV_SEGUNDOS = 60 * 60 * 12; // 12h

function extrairTelefone(context: any): string {
  const t = context?.ticket ?? {};
  const bruto =
    t.telefone ??
    t.phone ??
    t.from ??
    t.numero ??
    t.whatsapp ??
    t.remoteJid ??
    t.contato ??
    "";
  console.log(String(bruto).split("@")[0].replace(/\D/g, ""));
  return String(bruto).split("@")[0].replace(/\D/g, "");
}

function getChaveCacheLogin(context: any): string | null {
  const telefone = extrairTelefone(context);
  if (!telefone) return null;
  const baseKey =
    context?.empresaId ?? context?.clinicaId ?? context?.baseId ?? "default";
  return `dev:login:${baseKey}:${telefone}`;
}

function getError(response: any): string | null {
  if (!response) return null;
  if (Array.isArray(response) && response.length > 0 && response[0].Erro) {
    return response[0].Erro;
  }
  if (response.Erro) return response.Erro;
  if (response.error) return response.error;
  return null;
}

export async function validarCadastro(context: any) {
  const chaveCache = getChaveCacheLogin(context);
  console.log(chaveCache);
  // 1. Em dev, tenta reaproveitar os dados validados pelo número do ticket
  if (USAR_CACHE_LOGIN_DEV && chaveCache) {
    try {
      const cachedRaw = await redis.get(chaveCache);
      if (cachedRaw) {
        const pacienteCache = JSON.parse(cachedRaw);

        await SessaoPacienteService.criar(context.ticket.id, {
          cd_paciente: pacienteCache.cd_paciente,
          ds_paciente: pacienteCache.ds_paciente,
          ds_email: pacienteCache.ds_email,
          ds_token: pacienteCache.ds_token,
          cd_funcionario: pacienteCache.cd_funcionario,
        });

        return {
          ...context,
          clienteEncontrado: true,
          nome_completo: pacienteCache.ds_paciente,
          mensagem: "__INICIO_ATENDIMENTO__",
          route: "output_1",
        };
      }
    } catch {
      // Se falhar leitura/parse do cache em dev, segue para validação normal
    }
  }
  const dados = context.dados_identificacao ?? {};
  const cpf = normalizarCpf(dados.cpf ?? "");
  const senha = normalizarSenha(dados.senha ?? "");
  try {
    const resultado = await buscarCadastro({ senha: senha, cpf: cpf });
    const erroApi = getError(resultado);
    if (erroApi) {
      throw new Error(erroApi);
    }
    const paciente = Array.isArray(resultado) ? resultado[0] : resultado;
    if (!paciente?.cd_paciente) {
      throw new Error("Cadastro não encontrado");
    }
    const dadosSessao = {
      cd_paciente: paciente.cd_paciente,
      ds_paciente: paciente.ds_paciente,
      ds_email: paciente.ds_email,
      ds_token: paciente.ds_token,
      cd_funcionario: paciente.cd_funcionario,
    };
    await SessaoPacienteService.criar(context.ticket.id, dadosSessao);

    // Salva no Redis para não precisar digitar CPF/senha novamente nos próximos testes
    if (USAR_CACHE_LOGIN_DEV && chaveCache) {
      await redis.set(
        chaveCache,
        JSON.stringify(dadosSessao),
        "EX",
        TTL_LOGIN_DEV_SEGUNDOS,
      );
    }

    return {
      ...context,
      clienteEncontrado: true,
      nome_completo: paciente.ds_paciente,
      mensagem: "__INICIO_ATENDIMENTO__",
      route: "output_1",
    };
  } catch (error: any) {
    const msg = String(error?.message ?? "");
    if (
      msg.includes("Senha inválida") ||
      msg.includes("Credenciais inválidas")
    ) {
      return {
        ...context,
        clienteEncontrado: false,
        output: {
          type: "mensagem",
          data: "❌ Senha inválida.\n\nVocê pode digitar a senha novamente ou, se não lembra, digite *recuperar* para receber uma nova senha.",
        },
        route: "output_2",
      };
    } else {
      const link = await generateRegistrationLink(cpf);

      return {
        ...context,
        clienteEncontrado: false,
        output: {
          type: "mensagem",
          data: `Não localizamos seu cadastro em nossa base. 📋\n\nEnviamos abaixo o link para você se cadastrar e continuar o atendimento.\n\n${link}\n\nO link irá expirar em 15minutos.\nEsse atendimento sera encerrado.`,
        },
        route: "output_2",
      };
    }
  }
}

function normalizarCpf(cpf: string): string {
  return cpf.replace(/\D/g, "");
}

function normalizarSenha(senha: string): string {
  return senha
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

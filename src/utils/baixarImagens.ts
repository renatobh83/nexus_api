import { setTimeout as sleep } from "node:timers/promises";

export async function baixarImagem(url: string, tentativas = 3, timeoutMs = 15_000) {
  let ultimoErro: unknown;

  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    let status: number | undefined;

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      status = res.status;

      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`Falha ao baixar imagem (HTTP ${res.status})`);
      }

      // a leitura do corpo precisa estar dentro do try: é aqui que dá "terminated"
      const buffer = Buffer.from(await res.arrayBuffer());
      const mime = res.headers.get("content-type") ?? "image/jpeg";

      return { buffer, mime };
    } catch (error) {
      ultimoErro = error;

      // erros 4xx (ex.: 404) não se resolvem tentando de novo
      const erroDefinitivo =
        status !== undefined &&
        status >= 400 &&
        status < 500 &&
        status !== 408 &&
        status !== 429;

      if (erroDefinitivo || tentativa === tentativas) break;

      console.warn(`Download da imagem falhou (${tentativa}/${tentativas}): ${url}`);
      await sleep(1000 * tentativa);
    }
  }

  throw ultimoErro;
}
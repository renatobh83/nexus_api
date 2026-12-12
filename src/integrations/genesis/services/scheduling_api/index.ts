
import { sendMessagesQueue } from "../../../../queues/sendMessageQueue.js";


export async function schedulingApi(
  restInput: Record<string, any>,
  contato: { contato: string; cliente: string; idExterno: number; notificacao: string },
  payload: any,
  config: any,
  ordem = 0,
) {
  const job = await sendMessagesQueue.add(
    "process-response",
    { input: restInput, contato, content: payload, config },
    {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      delay: ordem * 2000,                  // escalona os envios
      removeOnComplete: { age: 3600 },
      removeOnFail: { age: 24 * 3600 },
    },
  );
  return job.id;
}
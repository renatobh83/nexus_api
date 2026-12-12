import "dotenv/config";
import { start } from "./api/index.js";
import "./workers/scheduling_worker.js";
// import "./workers/pendingMessagesQueueWorker.js";
import "./workers/sendMessageQueueWorker.js"
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};
start().catch((err) => {
  console.error("❌ Erro fatal ao iniciar o servidor:", err);
  process.exit(1);
});

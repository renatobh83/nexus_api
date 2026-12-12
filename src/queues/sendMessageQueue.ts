import { Queue } from "bullmq";
import { redisConnection } from "../config/redis.js";

export const sendMessagesQueue = new Queue("process-send-messages-queue", {
  connection: redisConnection,
});

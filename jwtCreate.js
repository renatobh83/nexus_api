import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

const secret = "79f289cd082be953781bdebe65b54651d12f92b7ccaa55054082a64b3af948a6";
if (!secret) throw new Error("JWT_SECRET não configurado");

const token = jwt.sign(
  {
    sub: `flow-executor:${randomUUID()}`,
    service: "flow-executor",
    role: "internal",
    type: "internal",
    permissions: ["tickets:update"],
  },
  secret,
  {
    algorithm: "HS256",
    expiresIn: "500d",
    jwtid: randomUUID(),
  },
);

console.log(token);

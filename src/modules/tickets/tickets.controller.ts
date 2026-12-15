import { Prisma } from "@prisma/client";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { TicketService } from "./tickets.service.js";
import { z } from "zod";

import {
  canAccessTicket,
  getAuthenticatedSubject,
  isAdministrator,
} from "../auth/authorization.js";
import {
  parseTicketId,
  parseTicketStatus,
  parseTicketUpdateBody,
} from "./ticket.security.js";
import {
  FLOW_PERMISSIONS,
  canUseFlowRoute,
} from "../auth/flowAuthorization.js";

const service = new TicketService();

type TicketParams = { ticketId: string };
type LegacyTicketParams = { ticketid: string };
type TicketUpdateBody = { id?: unknown; status?: unknown };

export async function ticketController(fastify: FastifyInstance) {
  fastify.get("/", async (request: FastifyRequest, reply: FastifyReply) => {
    const claims = request.user;
    const { status, includeClosed } = request.query as {
      status?: string;
      includeClosed?: string;
    };
    let statusArray: string[] | undefined;

    if (typeof status === "string" && status.trim() !== "") {
      statusArray = status
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    // monta o where só com o que veio
    const where: Prisma.TicketWhereInput = {};
    if (statusArray && statusArray.length > 0) {
      where.status = { in: statusArray };
    } else if (includeClosed !== "true") {
      where.status = { not: "closed" };
    }
    const subject = getAuthenticatedSubject(claims);

   if (isAdministrator(claims)) {
      // admin: mantém a lógica de status atual
      if (statusArray?.length) {
        where.status = { in: statusArray };
      } else if (includeClosed !== "true") {
        where.status = { not: "closed" };
      }
    } else {
      // não-admin: cada ramo carrega seu próprio filtro de status
      const statusFilter =
        statusArray?.length
          ? { status: { in: statusArray } }
          : includeClosed !== "true"
            ? { status: { not: "closed" } }
            : {};

      where.OR = [
        // meus tickets → respeitam includeClosed
        { userId: subject, ...statusFilter },
        // sem dono → respeitam includeClosed
        { userId: null, ...statusFilter },
        // grupo → sempre visível (ou com filtro próprio, se preferir)
        { isGroup: true },
      ];
    }
    const tickets = await service.listTickets(where);

    return reply.status(200).send(tickets);
  });

  fastify.get(
    "/:ticketId",
    async (
      request: FastifyRequest<{ Params: TicketParams }>,
      reply: FastifyReply,
    ) => {
      const ticketId = parseTicketId(request.params.ticketId);

      if (!ticketId) {
        return reply.status(400).send({ message: "Invalid ticket id" });
      }

      const ticket = await service.findTicket({ id: ticketId });
      if (!ticket) {
        return reply.status(404).send({ message: "Ticket not found" });
      }

      if (!canAccessTicket(request.user, ticket)) {
        return reply.status(403).send({ message: "Insufficient permissions" });
      }

      return reply
        .header("content-type", "application/json; charset=utf-8")
        .status(200)
        .send(ticket);
    },
  );

  fastify.put(
    "/:ticketid/flow",
    {
      config: {
        flowPermission: FLOW_PERMISSIONS.UPDATE_TICKET,
      },
    },
    async (
      request: FastifyRequest<{
        Params: LegacyTicketParams;
        Body: TicketUpdateBody;
      }>,
      reply: FastifyReply,
    ) => {
      const ticketId = parseTicketId(request.params.ticketid);
      const status = parseTicketStatus(request.body?.status);

      if (!ticketId || !status) {
        return reply.status(400).send({ message: "Invalid ticket update" });
      }
      console.log(request.user)
      const currentTicket = await service.findTickeWhitoutMessage({
        id: ticketId,
      });
      if (!currentTicket) {
        return reply.status(404).send({ message: "Ticket not found" });
      }

      const flowAuthorized = canUseFlowRoute(
        request.user,
        request.isInternalFlow,
        request.routeOptions?.config,
      );

      if (!flowAuthorized && !canAccessTicket(request.user, currentTicket)) {
        return reply.status(403).send({ message: "Insufficient permissions" });
      }

      const ticket = await service.updateTicket(ticketId, { status });
      return reply.status(200).send(ticket);
    },
  );

  fastify.put(
    "/:ticketid",
    async (
      request: FastifyRequest<{
        Params: LegacyTicketParams;
        Body: TicketUpdateBody;
      }>,
      reply: FastifyReply,
    ) => {
      const ticketId = parseTicketId(request.params.ticketid);
      const parsedBody = parseTicketUpdateBody(request.body);

      if (!ticketId || !parsedBody) {
        return reply.status(400).send({ message: "Invalid ticket update" });
      }

      const currentTicket = await service.findTickeWhitoutMessage({
        id: ticketId,
      });
      if (!currentTicket) {
        return reply.status(404).send({ message: "Ticket not found" });
      }

      if (!canAccessTicket(request.user, currentTicket)) {
        return reply.status(403).send({ message: "Insufficient permissions" });
      }

      const subject = getAuthenticatedSubject(request.user);
      const assignedUserId = isAdministrator(request.user)
        ? parsedBody.assignedUserId
        : subject;

      const dataForUpdate: Prisma.TicketUpdateInput = {
        status: parsedBody.status,
      };

      if (parsedBody.status !== "pending") {
        if (!assignedUserId) {
          return reply
            .status(401)
            .send({ message: "Invalid authenticated user" });
        }

        dataForUpdate.user = {
          connect: { id: assignedUserId },
        };
      } else {
        dataForUpdate.user = {
          disconnect: true,
        };
      }

      const ticket = await service.updateTicket(ticketId, dataForUpdate);
      return reply.status(200).send(ticket);
    },
  );
}

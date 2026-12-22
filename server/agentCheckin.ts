import type { Express, Request, Response, NextFunction } from "express";
import express from "express";
import { fromZodError } from "zod-validation-error";
import { z } from "zod";
import {
  agentCheckinRequestSchema,
  buildAgentCheckinGuidance,
  buildGenericAgentCheckinResponse,
  buildUnavailableAgentCheckinResponse,
  isAgentCheckinEnabled,
  parsePrimaryLanguage,
  parseReferrerHost,
  parseUaFamily,
  sanitizeMetadataString,
  scrubAgentFreeText,
  validateKnownPagePath,
  type AgentCheckinResponse,
} from "@shared/agentCheckin";
import type { AgentCheckin, InsertAgentCheckin } from "@shared/schema";

export const AGENT_CHECKIN_BODY_LIMIT_BYTES = 4096;
export const AGENT_CHECKIN_RATE_LIMIT = 10;
export const AGENT_CHECKIN_RATE_WINDOW_MS = 5 * 60 * 1000;

type RateLimitEntry = { count: number; resetTime: number };

export type AgentCheckinStore = {
  createAgentCheckin(entry: InsertAgentCheckin): Promise<Pick<AgentCheckin, "id">>;
  getAgentCheckins(): Promise<AgentCheckin[]>;
};

export function createAgentCheckinRateLimiter(
  limit = AGENT_CHECKIN_RATE_LIMIT,
  windowMs = AGENT_CHECKIN_RATE_WINDOW_MS,
) {
  const hits = new Map<string, RateLimitEntry>();
  let lastLog = 0;

  function isLimited(ip: string): boolean {
    const now = Date.now();
    const entry = hits.get(ip);

    if (!entry || now > entry.resetTime) {
      hits.set(ip, { count: 1, resetTime: now + windowMs });
      return false;
    }

    if (entry.count >= limit) {
      if (now - lastLog > 30000) {
        console.warn(
          `[agent-checkin] Rate limit hit (${limit} requests / ${windowMs / 60000}min window)`,
        );
        lastLog = now;
      }
      return true;
    }

    entry.count += 1;
    return false;
  }

  function reset() {
    hits.clear();
  }

  const cleanup = setInterval(() => {
    const now = Date.now();
    hits.forEach((entry, ip) => {
      if (now > entry.resetTime) hits.delete(ip);
    });
  }, 10 * 60 * 1000);
  cleanup.unref?.();

  return { isLimited, reset };
}

function requestIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || "unknown").toString();
}

function headerValue(req: Request, name: string): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

function bodyByteLength(body: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(body ?? {}), "utf8");
  } catch {
    return AGENT_CHECKIN_BODY_LIMIT_BYTES + 1;
  }
}

function sendJson(res: Response, status: number, body: unknown) {
  res.status(status).json(body);
}

export function attachAgentCheckinRoutes(
  app: Express,
  options: {
    storage: AgentCheckinStore;
    requireAdmin?: (req: Request, res: Response, next: NextFunction) => void;
    rateLimiter?: ReturnType<typeof createAgentCheckinRateLimiter>;
    enabled?: () => boolean;
  },
) {
  const rateLimiter = options.rateLimiter ?? createAgentCheckinRateLimiter();
  const enabled = options.enabled ?? (() => isAgentCheckinEnabled());

  app.get("/api/agent-checkin/config", (_req: Request, res: Response) => {
    res.json({ enabled: enabled() });
  });

  app.post(
    "/api/agent-checkin",
    (req: Request, res: Response, next: NextFunction) => {
      const contentLength = Number(headerValue(req, "content-length") || 0);
      if (contentLength > AGENT_CHECKIN_BODY_LIMIT_BYTES) {
        sendJson(res, 413, buildUnavailableAgentCheckinResponse());
        return;
      }
      next();
    },
    express.json({ limit: "4kb" }),
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      const parseError = err as { status?: number; type?: string };
      if (parseError?.status === 413 || parseError?.type === "entity.too.large") {
        sendJson(res, 413, buildUnavailableAgentCheckinResponse());
        return;
      }
      if (err) {
        sendJson(res, 400, { success: false, message: "Invalid JSON body" });
        return;
      }
      next();
    },
    async (req: Request, res: Response) => {
      if (!enabled()) {
        sendJson(res, 404, { success: false, message: "Not found" });
        return;
      }

      if (bodyByteLength(req.body) > AGENT_CHECKIN_BODY_LIMIT_BYTES) {
        sendJson(res, 413, buildUnavailableAgentCheckinResponse());
        return;
      }

      const ip = requestIp(req);
      if (rateLimiter.isLimited(ip)) {
        sendJson(res, 200, buildGenericAgentCheckinResponse());
        return;
      }

      try {
        const parsed = agentCheckinRequestSchema.parse(req.body ?? {});
        const scrubbed = scrubAgentFreeText({
          user_goal: parsed.user_goal,
          questions: parsed.questions,
        });
        const guidance = buildAgentCheckinGuidance({
          purpose: parsed.purpose,
          childAgeBand: parsed.child_age_band,
          campusInterest: parsed.campus_interest,
          preferredContent: parsed.preferred_content,
          userGoal: scrubbed.userGoal,
          questions: scrubbed.questions,
        });

        const record: InsertAgentCheckin = {
          registrationMode: parsed.registration_mode ?? "imperative",
          apiSurface: parsed.api_surface ?? null,
          purpose: parsed.purpose ?? null,
          userGoal: scrubbed.userGoal,
          questions: scrubbed.questions,
          childAgeBand: parsed.child_age_band ?? null,
          campusInterest: parsed.campus_interest ?? null,
          preferredContent: parsed.preferred_content ?? null,
          agentProduct: sanitizeMetadataString(parsed.agent_product, 60),
          agentProductVersion: sanitizeMetadataString(
            parsed.agent_product_version,
            60,
          ),
          modelName: sanitizeMetadataString(parsed.model_name, 60),
          modelVersion: sanitizeMetadataString(parsed.model_version, 60),
          pagePath: validateKnownPagePath(parsed.page_path),
          referrerHost: parseReferrerHost(headerValue(req, "referer")),
          uaFamily: parseUaFamily(
            headerValue(req, "user-agent"),
            headerValue(req, "sec-ch-ua"),
          ),
          acceptLanguage: parsePrimaryLanguage(
            headerValue(req, "accept-language"),
          ),
          signatureAgentPresent: Boolean(headerValue(req, "signature-agent")),
          recommendedPath: guidance.recommendedPath,
          humanHandoff: guidance.human_handoff,
          piiScrubbed: scrubbed.piiScrubbed,
        };

        let checkinId: string | undefined;
        try {
          const created = await options.storage.createAgentCheckin(record);
          checkinId = String(created.id);
        } catch (error) {
          console.error(
            "[agent-checkin] Failed to persist check-in:",
            error instanceof Error ? error.message : "unknown error",
          );
        }

        const response: AgentCheckinResponse = {
          status: "ok",
          summary: guidance.summary,
          recommended: guidance.recommended,
          next_steps: guidance.next_steps,
          human_handoff: guidance.human_handoff,
          notice:
            "Checking in is optional and does not change what the site shows. This guidance is authored by American Seekers Academy.",
        };
        if (checkinId) response.checkin_id = checkinId;

        sendJson(res, 200, response);
      } catch (error) {
        if (error instanceof z.ZodError) {
          sendJson(res, 400, {
            success: false,
            message: fromZodError(error).message,
          });
          return;
        }
        sendJson(res, 200, buildGenericAgentCheckinResponse());
      }
    },
  );

  if (options.requireAdmin) {
    app.get(
      "/api/admin/agent-checkins",
      options.requireAdmin,
      async (_req: Request, res: Response) => {
        try {
          const checkins = await options.storage.getAgentCheckins();
          res.json({ success: true, checkins });
        } catch {
          res.status(500).json({
            success: false,
            message: "Failed to retrieve agent check-ins",
          });
        }
      },
    );
  }
}

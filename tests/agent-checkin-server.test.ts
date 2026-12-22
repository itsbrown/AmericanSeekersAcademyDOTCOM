import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer, type Server } from "node:http";
import {
  attachAgentCheckinRoutes,
  createAgentCheckinRateLimiter,
} from "../server/agentCheckin.ts";
import {
  collectCuratedCopyStrings,
  scrubAgentFreeText,
} from "../shared/agentCheckin.ts";
import type { InsertAgentCheckin } from "../shared/schema.ts";

type Stored = InsertAgentCheckin & { id: number };

function createMockStorage() {
  const rows: Stored[] = [];
  return {
    rows,
    async createAgentCheckin(entry: InsertAgentCheckin) {
      const created = { ...entry, id: rows.length + 1 };
      rows.push(created);
      return created;
    },
    async getAgentCheckins() {
      return rows.map((row) => ({
        ...row,
        createdAt: new Date(),
        registrationMode: row.registrationMode,
        apiSurface: row.apiSurface ?? null,
        purpose: row.purpose ?? null,
        userGoal: row.userGoal ?? null,
        questions: row.questions ?? null,
        childAgeBand: row.childAgeBand ?? null,
        campusInterest: row.campusInterest ?? null,
        preferredContent: row.preferredContent ?? null,
        agentProduct: row.agentProduct ?? null,
        agentProductVersion: row.agentProductVersion ?? null,
        modelName: row.modelName ?? null,
        modelVersion: row.modelVersion ?? null,
        pagePath: row.pagePath ?? null,
        referrerHost: row.referrerHost ?? null,
        uaFamily: row.uaFamily ?? null,
        acceptLanguage: row.acceptLanguage ?? null,
        signatureAgentPresent: row.signatureAgentPresent ?? false,
        recommendedPath: row.recommendedPath ?? null,
        humanHandoff: row.humanHandoff ?? false,
        piiScrubbed: row.piiScrubbed ?? false,
      }));
    },
  };
}

async function withServer(
  options: {
    enabled: boolean;
    storage?: ReturnType<typeof createMockStorage>;
    rateLimiter?: ReturnType<typeof createAgentCheckinRateLimiter>;
    requireAdmin?: boolean;
  },
  run: (baseUrl: string, storage: ReturnType<typeof createMockStorage>) => Promise<void>,
) {
  const storage = options.storage ?? createMockStorage();
  const app = express();
  attachAgentCheckinRoutes(app, {
    storage,
    enabled: () => options.enabled,
    rateLimiter: options.rateLimiter ?? createAgentCheckinRateLimiter(),
    requireAdmin: options.requireAdmin
      ? (req, res, next) => {
          if (req.headers.authorization !== "Bearer test-admin") {
            res.status(401).json({ success: false, message: "Unauthorized" });
            return;
          }
          next();
        }
      : undefined,
  });

  const server: Server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind test server");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`, storage);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

describe("agent check-in server", () => {
  it("returns enabled false and 404 when the flag is off", async () => {
    await withServer({ enabled: false }, async (baseUrl, storage) => {
      const config = await fetch(`${baseUrl}/api/agent-checkin/config`);
      assert.equal(config.status, 200);
      assert.deepEqual(await config.json(), { enabled: false });

      const post = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "explore_programs" }),
      });
      assert.equal(post.status, 404);
      assert.equal(storage.rows.length, 0);
    });
  });

  it("returns enabled true when the flag is on", async () => {
    await withServer({ enabled: true }, async (baseUrl) => {
      const config = await fetch(`${baseUrl}/api/agent-checkin/config`);
      assert.deepEqual(await config.json(), { enabled: true });
    });
  });

  it("rejects unknown fields and invalid enums with Zod", async () => {
    await withServer({ enabled: true }, async (baseUrl, storage) => {
      const extra = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "explore_programs", email: "hidden@example.com" }),
      });
      assert.equal(extra.status, 400);

      const badEnum = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "not_a_real_purpose" }),
      });
      assert.equal(badEnum.status, 400);

      const tooManyQuestions = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: ["one", "two", "three", "four", "five", "six"],
        }),
      });
      assert.equal(tooManyQuestions.status, 400);
      assert.equal(storage.rows.length, 0);
    });
  });

  it("scrubs user_goal and questions and sets pii_scrubbed", async () => {
    await withServer({ enabled: true }, async (baseUrl, storage) => {
      const response = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "explore_programs",
          user_goal: "Email me at parent@example.com or call 585-555-0100",
          questions: [
            "See https://example.com/secret",
            "Need program details\u0007",
          ],
          api_surface: "document",
          registration_mode: "imperative",
          page_path: "/programs/tycoons",
        }),
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      const serialized = JSON.stringify(body);
      assert.equal(serialized.includes("parent@example.com"), false);
      assert.equal(serialized.includes("585-555-0100"), false);
      assert.equal(serialized.includes("https://example.com/secret"), false);
      assert.equal("user_goal" in body, false);
      assert.equal("questions" in body, false);

      assert.equal(storage.rows.length, 1);
      const stored = storage.rows[0];
      assert.equal(stored.piiScrubbed, true);
      assert.equal(stored.userGoal?.includes("parent@example.com"), false);
      assert.equal(stored.userGoal?.includes("585-555-0100"), false);
      assert.equal(
        stored.questions?.some((question) => question.includes("https://example.com")),
        false,
      );
      assert.equal(
        stored.questions?.some((question) => question.includes("\u0007")),
        false,
      );
    });
  });

  it("normalizes a single questions string into a stored array", async () => {
    await withServer({ enabled: true }, async (baseUrl, storage) => {
      const response = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questions: "What programs are offered",
        }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(storage.rows[0]?.questions, ["What programs are offered"]);
    });
  });

  it("rate limits per IP, returns curated 200, and skips the database write", async () => {
    const rateLimiter = createAgentCheckinRateLimiter(2, 60_000);
    await withServer({ enabled: true, rateLimiter }, async (baseUrl, storage) => {
      for (let i = 0; i < 2; i++) {
        const ok = await fetch(`${baseUrl}/api/agent-checkin`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "resources" }),
        });
        assert.equal(ok.status, 200);
      }
      const limited = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "resources",
          user_goal: "unique-rate-limit-goal",
        }),
      });
      assert.equal(limited.status, 200);
      const body = await limited.json();
      assert.equal(JSON.stringify(body).includes("unique-rate-limit-goal"), false);
      assert.equal(storage.rows.length, 2);
    });
  });

  it("routes age bands, purposes, and campuses deterministically", async () => {
    await withServer({ enabled: true }, async (baseUrl) => {
      const tycoons = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ child_age_band: "grades_1_2" }),
      });
      const tycoonsBody = await tycoons.json();
      assert.equal(
        tycoonsBody.recommended[0].url,
        "https://americanseekersacademy.com/programs/tycoons",
      );

      const enrollment = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "enrollment_info" }),
      });
      const enrollmentBody = await enrollment.json();
      const enrollmentUrls = enrollmentBody.recommended.map(
        (item: { url: string }) => item.url,
      );
      assert.equal(
        enrollmentUrls.includes("https://americanseekersacademy.com/#winter-2027"),
        true,
      );
      assert.equal(
        enrollmentUrls.includes(
          "https://accounts.americanseekersacademy.com/register/2OSQEAY3",
        ),
        true,
      );

      const victor = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "locations",
          campus_interest: "victor",
        }),
      });
      const victorBody = await victor.json();
      const victorUrls = victorBody.recommended.map((item: { url: string }) => item.url);
      assert.equal(
        victorUrls.includes("https://americanseekersacademy.com/#locations"),
        true,
      );
      assert.equal(
        victorUrls.includes("https://americanseekersacademy.com/victor"),
        true,
      );
    });
  });

  it("sets human_handoff for pricing, current family, and payment intent", async () => {
    await withServer({ enabled: true }, async (baseUrl, storage) => {
      for (const payload of [
        { purpose: "pricing_question" },
        { purpose: "current_family" },
        { user_goal: "Need a refund for a withdrawal" },
      ]) {
        const response = await fetch(`${baseUrl}/api/agent-checkin`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await response.json();
        assert.equal(body.human_handoff, true);
        assert.equal(
          body.recommended[0].url,
          "https://americanseekersacademy.com/#contact",
        );
        assert.equal(JSON.stringify(body).includes("refund"), false);
        assert.equal(JSON.stringify(body).includes("withdrawal"), false);
      }
      assert.equal(storage.rows.every((row) => row.humanHandoff), true);
    });
  });

  it("does not echo agent input in the curated response", async () => {
    await withServer({ enabled: true }, async (baseUrl) => {
      const marker = "UNIQUE_AGENT_INPUT_MARKER_42";
      const response = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_goal: marker,
          questions: [marker],
          agent_product: marker,
        }),
      });
      const body = await response.json();
      assert.equal(JSON.stringify(body).includes(marker), false);
    });
  });

  it("rejects bodies larger than 4 KB", async () => {
    await withServer({ enabled: true }, async (baseUrl, storage) => {
      const response = await fetch(`${baseUrl}/api/agent-checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_goal: "x".repeat(5000) }),
      });
      assert.equal(response.status, 413);
      assert.equal(storage.rows.length, 0);
    });
  });

  it("protects the admin read endpoint", async () => {
    await withServer({ enabled: true, requireAdmin: true }, async (baseUrl) => {
      const denied = await fetch(`${baseUrl}/api/admin/agent-checkins`);
      assert.equal(denied.status, 401);

      const allowed = await fetch(`${baseUrl}/api/admin/agent-checkins`, {
        headers: { Authorization: "Bearer test-admin" },
      });
      assert.equal(allowed.status, 200);
      const body = await allowed.json();
      assert.equal(body.success, true);
      assert.equal(Array.isArray(body.checkins), true);
    });
  });
});

describe("agent check-in helpers", () => {
  it("scrubs emails, phones, URLs, and control characters", () => {
    const result = scrubAgentFreeText({
      user_goal: "Reach me at a@b.co or 212-555-0199",
      questions: "Visit www.example.com\u0001 please",
    });
    assert.equal(result.piiScrubbed, true);
    assert.equal(result.userGoal?.includes("@"), false);
    assert.equal(result.questions?.[0]?.includes("www.example.com"), false);
  });

  it("keeps curated copy free of banned public wording", () => {
    for (const text of collectCuratedCopyStrings()) {
      assert.equal(/\bschool\b/i.test(text.replace(/homeschool/gi, "")), false, text);
      assert.equal(/christian/i.test(text), false, text);
      assert.equal(text.includes("(") || text.includes(")"), false, text);
      assert.equal(text.includes("—") || text.includes("–"), false, text);
      assert.equal(/\$\d/.test(text), false, text);
    }
  });
});

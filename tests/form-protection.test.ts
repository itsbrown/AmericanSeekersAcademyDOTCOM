import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer, type Server } from "node:http";
import { attachPublicFormRoutes } from "../server/publicFormRoutes.ts";
import { FormRateLimiter, resetTurnstileWarningForTests } from "../server/formProtection.ts";
import { escapeHtml } from "../shared/escapeHtml.ts";
import { guardFormSubmission, personNameError } from "../shared/formProtection.ts";

type LocationRow = {
  id: number;
  name: string;
  email: string;
  location: string;
  comments: string | null;
  createdAt: Date;
};

function startedAt(msAgo = 5000): number {
  return Date.now() - msAgo;
}

function createMockStorage() {
  const locations: LocationRow[] = [];
  const contacts: unknown[] = [];
  const waitlist: unknown[] = [];
  const programs: unknown[] = [];
  const newsletters: { email: string }[] = [];
  const emails: string[] = [];

  return {
    locations,
    contacts,
    waitlist,
    programs,
    newsletters,
    emails,
    async createLocationSuggestion(suggestion: { name: string; email: string; location: string; comments?: string | null }) {
      const row = {
        id: locations.length + 1,
        name: suggestion.name,
        email: suggestion.email,
        location: suggestion.location,
        comments: suggestion.comments ?? null,
        createdAt: new Date(),
      };
      locations.push(row);
      return row;
    },
    async getLocationSuggestions() {
      return locations;
    },
    async isEmailSubscribed(email: string) {
      return newsletters.some((row) => row.email === email);
    },
    async subscribeToNewsletter(entry: { email: string }) {
      newsletters.push(entry);
      return { id: newsletters.length, email: entry.email, createdAt: new Date() };
    },
    async createProgramInfoRequest(request: Record<string, string>) {
      programs.push(request);
      return { id: programs.length, createdAt: new Date(), ...request };
    },
    async createContactInquiry(inquiry: Record<string, unknown>) {
      contacts.push(inquiry);
      return { id: contacts.length, createdAt: new Date(), ...inquiry };
    },
    async createRegistrationWaitlistEntry(entry: Record<string, unknown>) {
      waitlist.push(entry);
      return { id: waitlist.length, createdAt: new Date(), ...entry };
    },
  };
}

async function withServer(
  options: {
    env?: NodeJS.ProcessEnv;
    fetchImpl?: typeof fetch;
    limiter?: FormRateLimiter;
  },
  run: (baseUrl: string, storage: ReturnType<typeof createMockStorage>) => Promise<void>,
) {
  const storage = createMockStorage();
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  attachPublicFormRoutes(app, {
    storage: storage as any,
    requireAdmin: (req, res, next) => {
      if (req.headers.authorization !== "Bearer test-admin") {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      next();
    },
    mailers: {
      sendLocationSuggestionNotification: async () => {
        storage.emails.push("location");
      },
      sendProgramInfoEmail: async () => {
        storage.emails.push("program");
      },
      sendContactInquiryNotification: async () => {
        storage.emails.push("contact");
      },
      sendWaitlistConfirmationEmail: async () => {
        storage.emails.push("waitlist");
      },
    },
    rateLimiter: options.limiter ?? new FormRateLimiter(5, 60 * 60 * 1000),
    env: options.env ?? {},
    fetchImpl: options.fetchImpl,
  });

  const server: Server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind test server");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`, storage);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function postJson(baseUrl: string, path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const realLocation = {
  name: "Alex Parent",
  email: "alex.parent@example.com",
  location: "Churchville",
  comments: "We live nearby and would welcome a campus.",
  asa_hp: "",
  formStartedAt: 0,
};

describe("public form protection", () => {
  before(() => {
    resetTurnstileWarningForTests();
  });

  after(() => {
    resetTurnstileWarningForTests();
  });

  beforeEach(() => {
    resetTurnstileWarningForTests();
  });

  it("accepts a real location submission", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 201);
      assert.equal(storage.locations.length, 1);
      assert.equal(storage.emails.length, 1);
    });
  });

  it("accepts real contact, waitlist, program, and newsletter submissions", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const contact = await postJson(baseUrl, "/api/contact-inquiry", {
        name: "Alex Parent",
        email: "alex.parent@example.com",
        phone: "5855550100",
        message: "Please send details about weekday mornings.",
        phoneOptOut: false,
        asa_hp: "",
        formStartedAt: startedAt(),
      });
      const waitlist = await postJson(baseUrl, "/api/registration-waitlist", {
        name: "Alex Parent",
        email: "alex.parent@example.com",
        locationInterest: "victor",
        asa_hp: "",
        formStartedAt: startedAt(),
      });
      const program = await postJson(baseUrl, "/api/program-info-request", {
        name: "Alex Parent",
        email: "alex.parent@example.com",
        phone: "5855550100",
        programSlug: "seekers",
        programName: "Seekers",
        asa_hp: "",
        formStartedAt: startedAt(),
      });
      const newsletter = await postJson(baseUrl, "/api/newsletter", {
        email: "alex.parent@example.com",
        asa_hp: "",
        formStartedAt: startedAt(),
      });
      assert.equal(contact.status, 201);
      assert.equal(waitlist.status, 201);
      assert.equal(program.status, 201);
      assert.equal(newsletter.status, 201);
      assert.equal(storage.contacts.length, 1);
      assert.equal(storage.waitlist.length, 1);
      assert.equal(storage.programs.length, 1);
      assert.equal(storage.newsletters.length, 1);
    });
  });

  it("silently blocks a filled honeypot and does not save or email", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        asa_hp: "bot-filled",
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 200);
      assert.equal(storage.locations.length, 0);
      assert.equal(storage.emails.length, 0);
    });
  });

  it("silently blocks a fast submit and does not save or email", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        formStartedAt: Date.now(),
      });
      assert.equal(response.status, 200);
      assert.equal(storage.locations.length, 0);
      assert.equal(storage.emails.length, 0);
    });
  });

  it("rejects a missing Turnstile token once keys are set", async () => {
    await withServer({
      env: {
        TURNSTILE_SITE_KEY: "test-site-key",
        TURNSTILE_SECRET_KEY: "test-secret-key",
      },
      fetchImpl: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    }, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 400);
      assert.equal(storage.locations.length, 0);
      assert.equal(storage.emails.length, 0);
    });
  });

  it("rejects a URL in the name", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        name: "https://spam.example",
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 400);
      assert.equal(storage.locations.length, 0);
    });
  });

  it("rejects a bare domain in the name", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        name: "spam.com",
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 400);
      assert.equal(storage.locations.length, 0);
    });
  });

  it("rejects a comment that is only 10 digits", async () => {
    await withServer({}, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        comments: "1234567890",
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 400);
      assert.equal(storage.locations.length, 0);
      assert.equal(storage.emails.length, 0);
    });
  });

  it("returns 429 with Retry-After on the 6th post in an hour", async () => {
    await withServer({}, async (baseUrl, storage) => {
      for (let i = 0; i < 5; i += 1) {
        const ok = await postJson(baseUrl, "/api/location-suggestions", {
          ...realLocation,
          email: `alex.parent${i}@example.com`,
          formStartedAt: startedAt(),
        });
        assert.equal(ok.status, 201);
      }
      const limited = await postJson(baseUrl, "/api/location-suggestions", {
        ...realLocation,
        email: "alex.parent5@example.com",
        formStartedAt: startedAt(),
      });
      assert.equal(limited.status, 429);
      assert.ok(limited.headers.get("retry-after"));
      assert.equal(storage.locations.length, 5);
    });
  });

  it("still accepts Churchville, Lynn, Strzelecki, and Nguyễn Văn An", async () => {
    await withServer({ limiter: new FormRateLimiter(20, 60 * 60 * 1000) }, async (baseUrl, storage) => {
      const names = ["Lynn", "Strzelecki", "Nguyễn Văn An", "Nguyễn Văn An".normalize("NFD"), "王伟", "محمد", "김민준"];
      for (const name of names) {
        const response = await postJson(baseUrl, "/api/location-suggestions", {
          ...realLocation,
          name,
          email: `${name.replace(/\s+/g, ".").toLowerCase()}@example.com`.normalize("NFD").replace(/\p{M}/gu, ""),
          location: "Churchville",
          formStartedAt: startedAt(),
        });
        assert.equal(response.status, 201, `expected ${name} to pass`);
      }
      const towns = ["Churchville", "Lynn", "Strzelecki"];
      for (const location of towns) {
        const response = await postJson(baseUrl, "/api/location-suggestions", {
          ...realLocation,
          name: "Alex Parent",
          email: `town.${location.toLowerCase()}@example.com`,
          location,
          formStartedAt: startedAt(),
        });
        assert.equal(response.status, 201, `expected town ${location} to pass`);
      }
      assert.equal(storage.locations.length, names.length + towns.length);
    });
  });

  it("refuses a signed-out GET of stored location suggestions", async () => {
    await withServer({}, async (baseUrl, storage) => {
      await storage.createLocationSuggestion({
        name: "Alex Parent",
        email: "alex.parent@example.com",
        location: "Churchville",
        comments: "Synthetic fixture",
      });
      const denied = await fetch(`${baseUrl}/api/location-suggestions`);
      assert.equal(denied.status, 401);
      const body = await denied.json() as { suggestions?: unknown };
      assert.equal(body.suggestions, undefined);

      const allowed = await fetch(`${baseUrl}/api/location-suggestions`, {
        headers: { authorization: "Bearer test-admin" },
      });
      assert.equal(allowed.status, 200);
    });
  });

  it("keeps other protections when Turnstile keys are absent", async () => {
    await withServer({ env: {} }, async (baseUrl, storage) => {
      const response = await postJson(baseUrl, "/api/newsletter", {
        email: "alex.parent@example.com",
        asa_hp: "",
        formStartedAt: startedAt(),
      });
      assert.equal(response.status, 201);
      assert.equal(storage.newsletters.length, 1);
    });
  });
});

describe("shared form validators", () => {
  it("lets real names and towns through the shared checks", () => {
    for (const name of [
      "Lynn",
      "Strzelecki",
      "Nguyễn Văn An",
      "Nguyễn Văn An".normalize("NFD"),
      "Alex Parent",
      "王伟",
      "محمد",
      "김민준",
      "J. R. Smith",
      "St. Louis",
    ]) {
      assert.equal(personNameError(name), null, `expected ${name} to pass`);
    }
    assert.equal(personNameError("spam.com") !== null, true);
    const decision = guardFormSubmission({
      kind: "location",
      body: {
        name: "Nguyễn Văn An",
        email: "nguyen.van.an@example.com",
        location: "Churchville",
        comments: "Lynn and Strzelecki families asked about this town.",
        asa_hp: "",
        formStartedAt: startedAt(),
      },
    });
    assert.equal(decision.action, "allow");
  });

  it("escapes submitted values for notification HTML", () => {
    assert.equal(
      escapeHtml(`<script>alert("x")</script>`),
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
  });
});

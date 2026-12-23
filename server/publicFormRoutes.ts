import type { Express, Request, Response } from "express";
import type {
  ContactInquiry,
  InsertContactInquiry,
  InsertLocationSuggestion,
  InsertNewsletter,
  InsertProgramInfoRequest,
  InsertRegistrationWaitlist,
  LocationSuggestion,
  Newsletter,
  ProgramInfoRequest,
  RegistrationWaitlistEntry,
} from "@shared/schema";
import {
  createFormRateLimiter,
  rejectIfFormBlocked,
  turnstileKeysConfigured,
  type FormRateLimiter,
} from "./formProtection";

export type PublicFormStorage = {
  createLocationSuggestion(suggestion: InsertLocationSuggestion): Promise<LocationSuggestion>;
  getLocationSuggestions(): Promise<LocationSuggestion[]>;
  isEmailSubscribed(email: string): Promise<boolean>;
  subscribeToNewsletter(email: InsertNewsletter): Promise<Newsletter>;
  createProgramInfoRequest(request: InsertProgramInfoRequest): Promise<ProgramInfoRequest>;
  createContactInquiry(inquiry: InsertContactInquiry): Promise<ContactInquiry>;
  createRegistrationWaitlistEntry(entry: InsertRegistrationWaitlist): Promise<RegistrationWaitlistEntry>;
};

export type PublicFormMailers = {
  sendLocationSuggestionNotification: (suggestion: {
    name: string;
    email: string;
    location: string;
    comments?: string | null;
  }) => Promise<unknown>;
  sendProgramInfoEmail: (
    to: string,
    name: string,
    programName: string,
    programSlug: string,
  ) => Promise<unknown>;
  sendContactInquiryNotification: (inquiry: {
    name: string;
    email: string;
    phone: string;
    message: string;
  }) => Promise<unknown>;
  sendWaitlistConfirmationEmail: (entry: {
    name: string;
    email: string;
    programInterest?: string;
  }) => Promise<unknown>;
  addHubSpotContact?: (email: string, name: string, extraProperties?: Record<string, string>) => Promise<unknown>;
};

export function attachPublicFormRoutes(
  app: Express,
  options: {
    storage: PublicFormStorage;
    requireAdmin: (req: Request, res: Response, next: () => void) => void;
    mailers: PublicFormMailers;
    rateLimiter?: FormRateLimiter;
    env?: NodeJS.ProcessEnv;
    fetchImpl?: typeof fetch;
  },
): void {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const limiter = options.rateLimiter ?? createFormRateLimiter(env);
  const { storage, mailers, requireAdmin } = options;

  app.get("/api/form-protection", (_req: Request, res: Response) => {
    const enabled = turnstileKeysConfigured(env);
    res.json({
      success: true,
      turnstileEnabled: enabled,
      turnstileSiteKey: enabled ? env.TURNSTILE_SITE_KEY : null,
    });
  });

  app.post("/api/location-suggestions", async (req: Request, res: Response) => {
    try {
      const allowed = await rejectIfFormBlocked(req, res, "location", limiter, env, fetchImpl);
      if (!allowed || allowed.kind !== "location") return;

      const suggestion = await storage.createLocationSuggestion(allowed.data);
      Promise.resolve(mailers.sendLocationSuggestionNotification(allowed.data)).catch((err) => {
        console.error("[email] location-suggestion email FAILED:", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
      res.status(201).json({ success: true, suggestion });
    } catch {
      res.status(500).json({ success: false, message: "An unexpected error occurred" });
    }
  });

  app.get("/api/location-suggestions", requireAdmin as any, async (_req: Request, res: Response) => {
    try {
      const suggestions = await storage.getLocationSuggestions();
      res.status(200).json({ success: true, suggestions });
    } catch {
      res.status(500).json({ success: false, message: "Failed to retrieve location suggestions" });
    }
  });

  app.post("/api/newsletter", async (req: Request, res: Response) => {
    try {
      const allowed = await rejectIfFormBlocked(req, res, "newsletter", limiter, env, fetchImpl);
      if (!allowed || allowed.kind !== "newsletter") return;

      const isSubscribed = await storage.isEmailSubscribed(allowed.data.email);
      if (isSubscribed) {
        return res.status(400).json({
          success: false,
          message: "This email is already subscribed to our newsletter",
        });
      }

      const subscription = await storage.subscribeToNewsletter(allowed.data);
      res.status(201).json({ success: true, subscription });
    } catch (error) {
      if (error instanceof Error && error.message === "Email already subscribed") {
        res.status(400).json({ success: false, message: error.message });
      } else {
        res.status(500).json({ success: false, message: "An unexpected error occurred" });
      }
    }
  });

  app.post("/api/program-info-request", async (req: Request, res: Response) => {
    try {
      const allowed = await rejectIfFormBlocked(req, res, "program", limiter, env, fetchImpl);
      if (!allowed || allowed.kind !== "program") return;

      const request = await storage.createProgramInfoRequest(allowed.data);
      Promise.resolve(
        mailers.sendProgramInfoEmail(
          allowed.data.email,
          allowed.data.name,
          allowed.data.programName,
          allowed.data.programSlug,
        ),
      ).catch((err) => {
        console.error("[email] program-info email FAILED:", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
      if (mailers.addHubSpotContact) {
        Promise.resolve(
          mailers.addHubSpotContact(allowed.data.email, allowed.data.name, {
            last_program_inquired: allowed.data.programName,
          }),
        ).catch((err) => {
          console.error("Failed to add program info requester to HubSpot CRM:", err);
        });
      }
      res.status(201).json({ success: true, request });
    } catch {
      res.status(500).json({ success: false, message: "An unexpected error occurred" });
    }
  });

  app.post("/api/contact-inquiry", async (req: Request, res: Response) => {
    try {
      const allowed = await rejectIfFormBlocked(req, res, "contact", limiter, env, fetchImpl);
      if (!allowed || allowed.kind !== "contact") return;

      const inquiry = await storage.createContactInquiry(allowed.data);
      if (mailers.addHubSpotContact) {
        Promise.resolve(mailers.addHubSpotContact(allowed.data.email, allowed.data.name)).catch((err) => {
          console.error("Failed to add contact to HubSpot:", err);
        });
      }
      Promise.resolve(mailers.sendContactInquiryNotification(allowed.data)).catch((err) => {
        console.error("[email] contact-inquiry email FAILED:", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
      res.status(201).json({ success: true, inquiry });
    } catch {
      res.status(500).json({ success: false, message: "An unexpected error occurred" });
    }
  });

  app.post("/api/registration-waitlist", async (req: Request, res: Response) => {
    try {
      const allowed = await rejectIfFormBlocked(req, res, "waitlist", limiter, env, fetchImpl);
      if (!allowed || allowed.kind !== "waitlist") return;

      const entry = await storage.createRegistrationWaitlistEntry(allowed.data);
      Promise.resolve(mailers.sendWaitlistConfirmationEmail(allowed.data)).catch((err) => {
        console.error("[email] waitlist email FAILED:", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
      res.status(201).json({ success: true, entry });
    } catch {
      res.status(500).json({ success: false, message: "An unexpected error occurred" });
    }
  });
}

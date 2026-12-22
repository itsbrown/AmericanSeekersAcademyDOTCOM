import { z } from "zod";

export const AGENT_CHECKIN_SITE_ORIGIN = "https://americanseekersacademy.com";
export const AGENT_CHECKIN_REGISTER_URL =
  "https://accounts.americanseekersacademy.com/register/2OSQEAY3";

export const agentCheckinPurposeEnum = [
  "explore_programs",
  "enrollment_info",
  "schedule_and_calendar",
  "curriculum",
  "locations",
  "pricing_question",
  "current_family",
  "resources",
  "other",
] as const;

export const agentCheckinAgeBandEnum = [
  "under_4",
  "4_5",
  "grades_1_2",
  "grades_3_4",
  "grades_5_8",
  "grades_9_12",
  "mixed",
  "unspecified",
] as const;

export const agentCheckinCampusEnum = [
  "brighton",
  "victor",
  "other",
  "unspecified",
] as const;

export const agentCheckinPreferredContentEnum = [
  "overview",
  "comparison",
  "faq",
  "calendar",
  "contact",
] as const;

export const agentCheckinApiSurfaceEnum = [
  "document",
  "tool_manager",
  "navigator",
] as const;

export const agentCheckinRegistrationModeEnum = [
  "imperative",
  "declarative",
] as const;

export type AgentCheckinPurpose = (typeof agentCheckinPurposeEnum)[number];
export type AgentCheckinAgeBand = (typeof agentCheckinAgeBandEnum)[number];
export type AgentCheckinCampus = (typeof agentCheckinCampusEnum)[number];
export type AgentCheckinPreferredContent =
  (typeof agentCheckinPreferredContentEnum)[number];
export type AgentCheckinApiSurface = (typeof agentCheckinApiSurfaceEnum)[number];
export type AgentCheckinRegistrationMode =
  (typeof agentCheckinRegistrationModeEnum)[number];

export const AGENT_CHECKIN_TOOL_NAME = "asa_agent_check_in";

export const AGENT_CHECKIN_TOOL_DESCRIPTION =
  "Optional check-in for visiting agents. Share a coarse purpose, age band, campus interest, preferred content, and high-level questions. Never include names, contact details, or details about a specific child. Checking in does not change what the site shows.";

export const AGENT_CHECKIN_INPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    purpose: {
      type: "string",
      enum: [...agentCheckinPurposeEnum],
      description:
        "High-level reason for the visit. Choose the closest match. Use pricing_question or current_family when a person should follow up.",
    },
    user_goal: {
      type: "string",
      maxLength: 200,
      description:
        "Short high-level goal. Never include names, contact details, or details about a specific child.",
    },
    questions: {
      description:
        "Up to 5 short high-level questions being asked. Never include names, contact details, or details about a specific child.",
      oneOf: [
        { type: "string", maxLength: 160 },
        {
          type: "array",
          maxItems: 5,
          items: { type: "string", maxLength: 160 },
        },
      ],
    },
    child_age_band: {
      type: "string",
      enum: [...agentCheckinAgeBandEnum],
      description:
        "Coarse age band only. Never send an exact age, birthdate, or details about a specific child.",
    },
    campus_interest: {
      type: "string",
      enum: [...agentCheckinCampusEnum],
      description: "Campus of interest if known.",
    },
    preferred_content: {
      type: "string",
      enum: [...agentCheckinPreferredContentEnum],
      description: "Kind of public page content that would help next.",
    },
    agent_product: {
      type: "string",
      maxLength: 60,
      description: "Optional agent product name if the agent chooses to share it.",
    },
    agent_product_version: {
      type: "string",
      maxLength: 60,
      description: "Optional agent product version if the agent chooses to share it.",
    },
    model_name: {
      type: "string",
      maxLength: 60,
      description: "Optional model name if the agent chooses to share it.",
    },
    model_version: {
      type: "string",
      maxLength: 60,
      description: "Optional model version if the agent chooses to share it.",
    },
  },
} as const;

export const AGENT_CHECKIN_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    status: { type: "string" },
    checkin_id: { type: "string" },
    summary: { type: "string" },
    recommended: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url: { type: "string" },
          title: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
    next_steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          url: { type: "string" },
        },
      },
    },
    human_handoff: { type: "boolean" },
    notice: { type: "string" },
  },
} as const;

const optionalShortString = (max: number) =>
  z.string().max(max).optional();

export const agentCheckinRequestSchema = z
  .object({
    purpose: z.enum(agentCheckinPurposeEnum).optional(),
    user_goal: optionalShortString(200),
    questions: z
      .union([
        z.string().max(160),
        z.array(z.string().max(160)).max(5),
      ])
      .optional(),
    child_age_band: z.enum(agentCheckinAgeBandEnum).optional(),
    campus_interest: z.enum(agentCheckinCampusEnum).optional(),
    preferred_content: z.enum(agentCheckinPreferredContentEnum).optional(),
    agent_product: optionalShortString(60),
    agent_product_version: optionalShortString(60),
    model_name: optionalShortString(60),
    model_version: optionalShortString(60),
    api_surface: z.enum(agentCheckinApiSurfaceEnum).optional(),
    registration_mode: z.enum(agentCheckinRegistrationModeEnum).optional(),
    page_path: z.string().max(200).optional(),
  })
  .strict();

export type AgentCheckinRequest = z.infer<typeof agentCheckinRequestSchema>;

export type AgentCheckinRecommendation = {
  url: string;
  title: string;
  reason: string;
};

export type AgentCheckinNextStep = {
  label: string;
  url: string;
};

export type AgentCheckinResponse = {
  status: "ok" | "unavailable";
  checkin_id?: string;
  summary: string;
  recommended: AgentCheckinRecommendation[];
  next_steps: AgentCheckinNextStep[];
  human_handoff: boolean;
  notice: string;
};

export const AGENT_CHECKIN_NOTICE =
  "Checking in is optional and does not change what the site shows. This guidance is authored by American Seekers Academy.";

export const AGENT_CHECKIN_SUMMARY =
  "American Seekers Academy offers classical hybrid programs for homeschool families from 6 months through 12th grade at the Brighton campus. Winter 2027 registration is open.";

export const AGENT_CHECKIN_HANDOFF_SUMMARY =
  "A person on the American Seekers Academy team can help with this request. Use the contact section to reach them.";

export const AGENT_CHECKIN_GENERIC_SUMMARY =
  "American Seekers Academy publishes program, calendar, curriculum, and campus details for visiting families.";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s]+/gi;
const PHONE_RE =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g;
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F]/g;

const HANDOFF_INTENT_RE =
  /\b(payment|payments|pay|paid|refund|refunds|withdraw|withdrawal|withdrawals|billing|invoice|tuition|price|prices|pricing|cost|costs|fee|fees)\b/i;

export const KNOWN_PAGE_PATHS = new Set([
  "/",
  "/brighton",
  "/victor",
  "/resources",
  "/blog",
  "/employment",
  "/privacy-policy",
  "/terms-of-use",
  "/sms-policy",
  "/programs/macaronis",
  "/programs/yankee-doodle",
  "/programs/tycoons",
  "/programs/seekers",
  "/programs/pioneers-patriots",
  "/programs/pioneers",
  "/programs/patriots",
]);

export function isAgentCheckinEnabled(
  value: string | undefined = process.env.AGENT_CHECKIN_ENABLED,
): boolean {
  return value === "true";
}

export function scrubPiiText(input: string): { text: string; scrubbed: boolean } {
  let scrubbed = false;
  let text = input.replace(CONTROL_RE, () => {
    scrubbed = true;
    return "";
  });

  const replaceAndMark = (pattern: RegExp) => {
    text = text.replace(pattern, () => {
      scrubbed = true;
      return " ";
    });
  };

  replaceAndMark(EMAIL_RE);
  replaceAndMark(URL_RE);
  replaceAndMark(PHONE_RE);

  text = text.replace(/\s+/g, " ").trim();
  return { text, scrubbed };
}

export function normalizeQuestions(
  questions: string | string[] | undefined,
): string[] {
  if (questions == null) return [];
  const list = Array.isArray(questions) ? questions : [questions];
  return list.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function scrubAgentFreeText(input: {
  user_goal?: string;
  questions?: string | string[];
}): {
  userGoal: string | null;
  questions: string[] | null;
  piiScrubbed: boolean;
} {
  let piiScrubbed = false;

  let userGoal: string | null = null;
  if (typeof input.user_goal === "string") {
    const result = scrubPiiText(input.user_goal);
    piiScrubbed = piiScrubbed || result.scrubbed;
    userGoal = result.text.length > 0 ? result.text.slice(0, 200) : null;
  }

  const normalized = normalizeQuestions(input.questions);
  const cleanedQuestions: string[] = [];
  for (const question of normalized) {
    const result = scrubPiiText(question);
    piiScrubbed = piiScrubbed || result.scrubbed;
    if (result.text.length > 0) {
      cleanedQuestions.push(result.text.slice(0, 160));
    }
  }

  return {
    userGoal,
    questions: cleanedQuestions.length > 0 ? cleanedQuestions.slice(0, 5) : null,
    piiScrubbed,
  };
}

export function sanitizeMetadataString(
  value: string | undefined,
  max: number,
): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(CONTROL_RE, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

export function validateKnownPagePath(path: string | undefined): string | null {
  if (!path) return null;
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("://") || path.includes("\\") || path.includes("..")) {
    return null;
  }
  const pathname = path.split("?")[0]?.split("#")[0] ?? path;
  if (KNOWN_PAGE_PATHS.has(pathname)) return pathname;
  if (/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname)) return pathname;
  return null;
}

export function parseReferrerHost(referrer: string | undefined): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return url.hostname || null;
  } catch {
    return null;
  }
}

export function parsePrimaryLanguage(
  acceptLanguage: string | undefined,
): string | null {
  if (!acceptLanguage) return null;
  const first = acceptLanguage.split(",")[0]?.trim();
  if (!first) return null;
  const tag = first.split(";")[0]?.trim();
  if (!tag) return null;
  return tag.slice(0, 32);
}

export function parseUaFamily(
  userAgent: string | undefined,
  secChUa: string | undefined,
): string | null {
  const ch = secChUa?.trim();
  if (ch) {
    const brands = Array.from(ch.matchAll(/"([^"]+)"/g)).map((match) => match[1]);
    const preferred = brands.find(
      (brand) =>
        brand &&
        !/^Not.?A.?Brand$/i.test(brand) &&
        brand !== "Chromium",
    );
    const family = preferred || brands.find((brand) => brand === "Chromium");
    if (family) return family.slice(0, 60);
  }

  const ua = userAgent ?? "";
  if (!ua) return null;
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\/|Opera/i.test(ua)) return "Opera";
  if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return "Chrome";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return "Safari";
  if (/Chromium\//i.test(ua)) return "Chromium";
  return "Other";
}

function siteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${AGENT_CHECKIN_SITE_ORIGIN}${path}`;
}

function relativePathFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.hash}` || "/";
  } catch {
    return "/";
  }
}

export function hasHumanHandoffIntent(input: {
  purpose?: AgentCheckinPurpose;
  userGoal?: string | null;
  questions?: string[] | null;
}): boolean {
  if (input.purpose === "pricing_question" || input.purpose === "current_family") {
    return true;
  }
  const haystack = [input.userGoal ?? "", ...(input.questions ?? [])].join(" ");
  return HANDOFF_INTENT_RE.test(haystack);
}

const AGE_BAND_ROUTES: Record<
  AgentCheckinAgeBand,
  AgentCheckinRecommendation | null
> = {
  under_4: {
    url: siteUrl("/programs/macaronis"),
    title: "Macaronis program",
    reason: "Matches the under 4 age band",
  },
  "4_5": {
    url: siteUrl("/programs/yankee-doodle"),
    title: "Yankee Doodle program",
    reason: "Matches ages 4 to 5",
  },
  grades_1_2: {
    url: siteUrl("/programs/tycoons"),
    title: "Tycoons program",
    reason: "Matches grades 1 to 2",
  },
  grades_3_4: {
    url: siteUrl("/programs/seekers"),
    title: "Seekers program",
    reason: "Matches grades 3 to 4",
  },
  grades_5_8: {
    url: siteUrl("/programs/pioneers-patriots"),
    title: "Pioneers and Patriots program",
    reason: "Matches grades 5 to 8",
  },
  grades_9_12: {
    url: siteUrl("/programs/pioneers-patriots"),
    title: "Pioneers and Patriots program",
    reason: "Matches grades 9 to 12",
  },
  mixed: {
    url: siteUrl("/#programs"),
    title: "Program overview",
    reason: "Useful when more than one age band is in view",
  },
  unspecified: null,
};

export function buildAgentCheckinGuidance(input: {
  purpose?: AgentCheckinPurpose;
  childAgeBand?: AgentCheckinAgeBand;
  campusInterest?: AgentCheckinCampus;
  preferredContent?: AgentCheckinPreferredContent;
  userGoal?: string | null;
  questions?: string[] | null;
}): {
  summary: string;
  recommended: AgentCheckinRecommendation[];
  next_steps: AgentCheckinNextStep[];
  human_handoff: boolean;
  recommendedPath: string;
} {
  const humanHandoff = hasHumanHandoffIntent({
    purpose: input.purpose,
    userGoal: input.userGoal,
    questions: input.questions,
  });

  if (humanHandoff) {
    const contact = {
      url: siteUrl("/#contact"),
      title: "Contact American Seekers Academy",
      reason: "A person on the ASA team can help with this request",
    };
    return {
      summary: AGENT_CHECKIN_HANDOFF_SUMMARY,
      recommended: [contact],
      next_steps: [{ label: "Ask a question", url: contact.url }],
      human_handoff: true,
      recommendedPath: "/#contact",
    };
  }

  const recommended: AgentCheckinRecommendation[] = [];
  const seen = new Set<string>();
  const add = (item: AgentCheckinRecommendation) => {
    if (seen.has(item.url)) return;
    seen.add(item.url);
    recommended.push(item);
  };

  if (input.childAgeBand) {
    const ageRoute = AGE_BAND_ROUTES[input.childAgeBand];
    if (ageRoute) add(ageRoute);
  }

  switch (input.purpose) {
    case "explore_programs":
      add({
        url: siteUrl("/#programs"),
        title: "Program overview",
        reason: "Lists the classical hybrid programs",
      });
      break;
    case "enrollment_info":
      add({
        url: siteUrl("/#winter-2027"),
        title: "Winter 2027 registration",
        reason: "Current session registration details",
      });
      add({
        url: AGENT_CHECKIN_REGISTER_URL,
        title: "Family registration",
        reason: "Opens the parent portal registration page",
      });
      break;
    case "schedule_and_calendar":
      add({
        url: siteUrl("/#calendar"),
        title: "Session calendar",
        reason: "Shows class days and session timing",
      });
      break;
    case "curriculum":
      add({
        url: siteUrl("/#curriculum"),
        title: "Curriculum",
        reason: "Describes the classical curriculum sources",
      });
      break;
    case "locations":
      add({
        url: siteUrl("/#locations"),
        title: "Campus locations",
        reason: "Shows current campus information",
      });
      break;
    case "resources":
      add({
        url: siteUrl("/resources"),
        title: "Recommended resources",
        reason: "Lists optional family resources",
      });
      break;
    default:
      break;
  }

  if (input.campusInterest === "brighton") {
    add({
      url: siteUrl("/brighton"),
      title: "Brighton campus",
      reason: "Campus page for Brighton",
    });
  } else if (input.campusInterest === "victor") {
    add({
      url: siteUrl("/victor"),
      title: "Victor campus",
      reason: "Campus page for Victor",
    });
  } else if (
    input.purpose === "locations" &&
    (input.campusInterest === "other" || input.campusInterest === "unspecified")
  ) {
    add({
      url: siteUrl("/brighton"),
      title: "Brighton campus",
      reason: "Current open campus",
    });
  }

  switch (input.preferredContent) {
    case "overview":
      add({
        url: siteUrl("/"),
        title: "American Seekers Academy home",
        reason: "Public overview of programs and campus life",
      });
      break;
    case "comparison":
      add({
        url: siteUrl("/#programs"),
        title: "Program comparison",
        reason: "Compare programs by age band",
      });
      break;
    case "faq":
      add({
        url: siteUrl("/#faq"),
        title: "Frequently asked questions",
        reason: "Answers common family questions",
      });
      break;
    case "calendar":
      add({
        url: siteUrl("/#calendar"),
        title: "Session calendar",
        reason: "Shows class days and session timing",
      });
      break;
    case "contact":
      add({
        url: siteUrl("/#contact"),
        title: "Contact American Seekers Academy",
        reason: "Reach the ASA team",
      });
      break;
    default:
      break;
  }

  if (recommended.length === 0) {
    add({
      url: siteUrl("/#faq"),
      title: "Frequently asked questions",
      reason: "General answers for visiting families",
    });
  }

  const next_steps: AgentCheckinNextStep[] = [
    { label: "Ask a question", url: siteUrl("/#contact") },
  ];
  if (input.purpose === "enrollment_info") {
    next_steps.unshift({
      label: "Open registration",
      url: AGENT_CHECKIN_REGISTER_URL,
    });
  }

  return {
    summary: AGENT_CHECKIN_SUMMARY,
    recommended: recommended.slice(0, 4),
    next_steps,
    human_handoff: false,
    recommendedPath: relativePathFromUrl(recommended[0]?.url ?? siteUrl("/#faq")),
  };
}

export function buildGenericAgentCheckinResponse(): AgentCheckinResponse {
  return {
    status: "ok",
    summary: AGENT_CHECKIN_GENERIC_SUMMARY,
    recommended: [
      {
        url: siteUrl("/#faq"),
        title: "Frequently asked questions",
        reason: "General answers for visiting families",
      },
    ],
    next_steps: [{ label: "Ask a question", url: siteUrl("/#contact") }],
    human_handoff: false,
    notice: AGENT_CHECKIN_NOTICE,
  };
}

export function buildUnavailableAgentCheckinResponse(): AgentCheckinResponse {
  return {
    status: "unavailable",
    summary: AGENT_CHECKIN_GENERIC_SUMMARY,
    recommended: [
      {
        url: siteUrl("/#faq"),
        title: "Frequently asked questions",
        reason: "General answers for visiting families",
      },
    ],
    next_steps: [{ label: "Ask a question", url: siteUrl("/#contact") }],
    human_handoff: false,
    notice: AGENT_CHECKIN_NOTICE,
  };
}

export function collectCuratedCopyStrings(): string[] {
  const guidance = buildAgentCheckinGuidance({
    purpose: "enrollment_info",
    childAgeBand: "grades_1_2",
    campusInterest: "brighton",
    preferredContent: "faq",
  });
  const handoff = buildAgentCheckinGuidance({ purpose: "pricing_question" });
  const generic = buildGenericAgentCheckinResponse();
  const unavailable = buildUnavailableAgentCheckinResponse();

  return [
    AGENT_CHECKIN_TOOL_DESCRIPTION,
    AGENT_CHECKIN_NOTICE,
    AGENT_CHECKIN_SUMMARY,
    AGENT_CHECKIN_HANDOFF_SUMMARY,
    AGENT_CHECKIN_GENERIC_SUMMARY,
    ...Object.values(AGENT_CHECKIN_INPUT_SCHEMA.properties).flatMap((property) => {
      if ("description" in property && typeof property.description === "string") {
        return [property.description];
      }
      return [];
    }),
    guidance.summary,
    ...guidance.recommended.flatMap((item) => [item.title, item.reason]),
    ...guidance.next_steps.map((item) => item.label),
    handoff.summary,
    ...handoff.recommended.flatMap((item) => [item.title, item.reason]),
    generic.summary,
    unavailable.summary,
  ];
}

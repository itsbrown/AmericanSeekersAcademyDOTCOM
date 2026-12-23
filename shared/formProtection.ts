/**
 * Shared spam rules for the five public website forms.
 * Keep these checks free of gibberish heuristics so real towns and Unicode names pass.
 */

export const HONEYPOT_FIELD = "asa_hp";
export const FORM_STARTED_FIELD = "formStartedAt";
export const TURNSTILE_TOKEN_FIELD = "turnstileToken";
export const DEFAULT_MIN_FILL_MS = 3000;
export const DEFAULT_RATE_LIMIT = 5;
export const DEFAULT_RATE_WINDOW_MINUTES = 60;
export const MAX_FILL_MS = 7 * 24 * 60 * 60 * 1000;

export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const LOCATION_MAX = 120;
export const COMMENT_MAX = 2000;
export const PHONE_MAX = 30;
export const PROGRAM_FIELD_MAX = 120;

export type FormKind = "location" | "contact" | "waitlist" | "program" | "newsletter";

export type LocationPayload = {
  name: string;
  email: string;
  location: string;
  comments?: string;
};

export type ContactPayload = {
  name: string;
  email: string;
  phone: string;
  message: string;
  phoneOptOut: boolean;
};

export type WaitlistPayload = {
  name: string;
  email: string;
  phone?: string;
  programInterest?: string;
  locationInterest?: string;
};

export type ProgramPayload = {
  name: string;
  email: string;
  phone: string;
  programSlug: string;
  programName: string;
};

export type NewsletterPayload = {
  email: string;
};

export type GuardDecision =
  | { action: "silent" }
  | { action: "reject"; message: string }
  | { action: "allow"; kind: "location"; data: LocationPayload }
  | { action: "allow"; kind: "contact"; data: ContactPayload }
  | { action: "allow"; kind: "waitlist"; data: WaitlistPayload }
  | { action: "allow"; kind: "program"; data: ProgramPayload }
  | { action: "allow"; kind: "newsletter"; data: NewsletterPayload };

const URL_PATTERN = /(?:https?:\/\/|www\.|:\/\/)/i;
const BARE_DOMAIN_PATTERN = /(?:^|[^A-Za-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?=$|[^A-Za-z0-9-])/i;
const NAME_PUNCTUATION = " .'\u2019-";
const UNICODE_LETTER = /\p{L}/u;
const UNICODE_MARK = /\p{M}/u;

function isAllowedName(value: string): boolean {
  const chars = Array.from(value);
  if (chars.length === 0) return false;
  let hasLetter = false;
  let previousWasLetterOrMark = false;
  for (const char of chars) {
    if (UNICODE_LETTER.test(char)) {
      hasLetter = true;
      previousWasLetterOrMark = true;
      continue;
    }
    if (UNICODE_MARK.test(char)) {
      if (!previousWasLetterOrMark) return false;
      continue;
    }
    if (NAME_PUNCTUATION.includes(char)) {
      previousWasLetterOrMark = false;
      continue;
    }
    return false;
  }
  return hasLetter;
}

export function nameContainsBareDomain(value: string): boolean {
  return BARE_DOMAIN_PATTERN.test(value);
}

export function isHoneypotFilled(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

export function isTooFast(formStartedAt: unknown, now: number, minFillMs: number): boolean {
  const started = typeof formStartedAt === "number"
    ? formStartedAt
    : typeof formStartedAt === "string" && formStartedAt.trim() !== ""
      ? Number(formStartedAt)
      : NaN;
  if (!Number.isFinite(started)) return true;
  const elapsed = now - started;
  if (elapsed < minFillMs) return true;
  if (elapsed > MAX_FILL_MS) return true;
  return false;
}

export function isTenDigitComment(value: string): boolean {
  return /^\d{10}$/.test(value.trim());
}

function reject(message: string): GuardDecision {
  return { action: "reject", message };
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.trim();
}

export function personNameError(name: unknown): string | null {
  const trimmed = asTrimmedString(name);
  if (trimmed == null) return "Please enter your name.";
  if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) return "Please enter your name.";
  if (/\d/.test(trimmed) || URL_PATTERN.test(trimmed) || trimmed.includes("@") || nameContainsBareDomain(trimmed)) {
    return "Please enter your name using letters only.";
  }
  if (!isAllowedName(trimmed)) {
    return "Please enter your name using letters only.";
  }
  return null;
}

export function emailError(email: unknown): string | null {
  const trimmed = asTrimmedString(email);
  if (trimmed == null) return "Please enter a valid email address.";
  if (trimmed.length < 3 || trimmed.length > EMAIL_MAX) {
    return "Please enter a valid email address.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return "Please enter a valid email address.";
  }
  return null;
}

function locationError(location: unknown, required: boolean): string | null {
  if (location == null || location === "") {
    return required ? "Please enter a location." : null;
  }
  const trimmed = asTrimmedString(location);
  if (trimmed == null) return "Please enter a location.";
  if (!trimmed) return required ? "Please enter a location." : null;
  if (trimmed.length > LOCATION_MAX) return "Please enter a shorter location.";
  if (URL_PATTERN.test(trimmed)) return "Please enter a location.";
  return null;
}

function commentError(note: unknown, required: boolean): string | null {
  if (note == null || note === "") {
    return required ? "Please enter a message." : null;
  }
  const trimmed = asTrimmedString(note);
  if (trimmed == null) return "Please enter a message.";
  if (!trimmed) return required ? "Please enter a message." : null;
  if (trimmed.length > COMMENT_MAX) return "That note is too long.";
  if (isTenDigitComment(trimmed)) return "Please write a note we can read.";
  return null;
}

function phoneError(phone: unknown, required: boolean): string | null {
  if (phone == null || phone === "") {
    return required ? "Please enter a phone number." : null;
  }
  const trimmed = asTrimmedString(phone);
  if (trimmed == null) return "Please enter a valid phone number.";
  if (!trimmed) return required ? "Please enter a phone number." : null;
  if (trimmed.length > PHONE_MAX) return "Please enter a valid phone number.";
  return null;
}

function shortTextError(value: unknown, required: boolean, emptyMessage: string): string | null {
  if (value == null || value === "") {
    return required ? emptyMessage : null;
  }
  const trimmed = asTrimmedString(value);
  if (trimmed == null) return emptyMessage;
  if (!trimmed) return required ? emptyMessage : null;
  if (trimmed.length > PROGRAM_FIELD_MAX) return emptyMessage;
  return null;
}

export function guardFormSubmission(input: {
  kind: FormKind;
  body: Record<string, unknown> | null | undefined;
  now?: number;
  minFillMs?: number;
}): GuardDecision {
  const body = input.body ?? {};
  const now = input.now ?? Date.now();
  const minFillMs = input.minFillMs ?? DEFAULT_MIN_FILL_MS;

  if (isHoneypotFilled(body[HONEYPOT_FIELD]) || isTooFast(body[FORM_STARTED_FIELD], now, minFillMs)) {
    return { action: "silent" };
  }

  if (input.kind === "newsletter") {
    const emailMessage = emailError(body.email);
    if (emailMessage) return reject(emailMessage);
    return {
      action: "allow",
      kind: "newsletter",
      data: { email: (body.email as string).trim() },
    };
  }

  const nameMessage = personNameError(body.name);
  if (nameMessage) return reject(nameMessage);
  const emailMessage = emailError(body.email);
  if (emailMessage) return reject(emailMessage);

  const name = (body.name as string).trim();
  const email = (body.email as string).trim();

  if (input.kind === "contact") {
    const phoneMessage = phoneError(body.phone, true);
    if (phoneMessage) return reject(phoneMessage);
    const messageMessage = commentError(body.message, true);
    if (messageMessage) return reject(messageMessage);
    if (body.phoneOptOut != null && typeof body.phoneOptOut !== "boolean") {
      return reject("Invalid phone preference.");
    }
    return {
      action: "allow",
      kind: "contact",
      data: {
        name,
        email,
        phone: (body.phone as string).trim(),
        message: (body.message as string).trim(),
        phoneOptOut: body.phoneOptOut === true,
      },
    };
  }

  if (input.kind === "waitlist") {
    const phoneMessage = phoneError(body.phone, false);
    if (phoneMessage) return reject(phoneMessage);
    const programMessage = shortTextError(body.programInterest, false, "Please choose a program.");
    if (programMessage) return reject(programMessage);
    const locationMessage = locationError(body.locationInterest, false);
    if (locationMessage) return reject(locationMessage);
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const programInterest = typeof body.programInterest === "string" ? body.programInterest.trim() : "";
    const locationInterest = typeof body.locationInterest === "string" ? body.locationInterest.trim() : "";
    return {
      action: "allow",
      kind: "waitlist",
      data: {
        name,
        email,
        ...(phone ? { phone } : {}),
        ...(programInterest ? { programInterest } : {}),
        ...(locationInterest ? { locationInterest } : {}),
      },
    };
  }

  if (input.kind === "program") {
    const phoneMessage = phoneError(body.phone, true);
    if (phoneMessage) return reject(phoneMessage);
    const slugMessage = shortTextError(body.programSlug, true, "Please choose a program.");
    if (slugMessage) return reject(slugMessage);
    const programNameMessage = shortTextError(body.programName, true, "Please choose a program.");
    if (programNameMessage) return reject(programNameMessage);
    return {
      action: "allow",
      kind: "program",
      data: {
        name,
        email,
        phone: (body.phone as string).trim(),
        programSlug: (body.programSlug as string).trim(),
        programName: (body.programName as string).trim(),
      },
    };
  }

  const locationMessage = locationError(body.location, true);
  if (locationMessage) return reject(locationMessage);
  const commentsMessage = commentError(body.comments, false);
  if (commentsMessage) return reject(commentsMessage);
  const comments = typeof body.comments === "string" ? body.comments.trim() : "";
  return {
    action: "allow",
    kind: "location",
    data: {
      name,
      email,
      location: (body.location as string).trim(),
      ...(comments ? { comments } : {}),
    },
  };
}

import { ArrowRight, CalendarClock } from "lucide-react";
import { ANNUAL_MEMBERSHIP, PORTAL_URL, WINTER_2027_TOUR_SUMMARY } from "@/lib/constants";

const facts = [
  { label: "Half day", detail: "9:00 AM – noon", price: "$1,050" },
  { label: "Full day", detail: "9:00 AM – 3:00 PM", price: "$1,500" },
  { label: "Annual membership", detail: "Paid at checkout with tuition", price: `$${ANNUAL_MEMBERSHIP}` },
];

export default function RegistrationBanner() {
  return (
    <section id="winter-2027" className="py-16 bg-navy text-white" aria-labelledby="winter-registration-heading">
      <div className="container-custom">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-gold font-semibold uppercase tracking-widest text-sm mb-3">Registration open</p>
          <h2 id="winter-registration-heading" className="text-3xl md:text-5xl font-bold mb-4">
            Winter 2027 registration is open
          </h2>
          <div className="flex items-center justify-center gap-3 mb-6 text-gold">
            <CalendarClock className="h-6 w-6 shrink-0" aria-hidden="true" />
            <p className="text-lg md:text-xl font-semibold">
              January 4 – March 12, 2027 · Monday, Wednesday, and Friday
            </p>
          </div>
          <p className="text-white/85 text-lg leading-relaxed mb-4">
            Open to everyone with a parent account. Sign in or create an account to register.
          </p>
          <p className="text-white/80 text-base md:text-lg leading-relaxed mb-8" data-testid="winter-registration-tours">
            {WINTER_2027_TOUR_SUMMARY}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left mb-8">
            {facts.map((fact) => (
              <div key={fact.label} className="rounded-lg bg-white/10 border border-white/15 p-4">
                <p className="text-sm text-white/70">{fact.label}</p>
                <p className="text-2xl font-bold text-gold">{fact.price}</p>
                <p className="text-sm text-white/80 mt-1">{fact.detail}</p>
              </div>
            ))}
          </div>

          <p className="text-white/75 text-sm md:text-base leading-relaxed mb-8 max-w-3xl mx-auto">
            Winter theme: entrepreneurship. Seekers run a baking business, Tycoons run a Play-Doh food truck, and Pioneers &amp; Patriots each build their own business.
          </p>

          <a
            href={PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-accent inline-flex items-center justify-center text-base"
            data-testid="winter-registration-cta"
          >
            Sign in or create an account
            <ArrowRight className="ml-2 h-5 w-5" />
          </a>
        </div>
      </div>
    </section>
  );
}

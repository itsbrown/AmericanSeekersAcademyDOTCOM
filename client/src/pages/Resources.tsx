import SEO from "@/components/SEO";
import landscapeLogo from "@/assets/asa-logo-landscape.png";

/**
 * Colors are local to this page. Site-wide tokens stay on the values in
 * replit.md and tailwind.config.ts.
 * Logo is a display crop of attached_assets/ASA_Logo_2025_landscape_1765749079703.png.
 */
const NAVY = "#1B365D";
const GOLD = "#C4A35A";
const CREAM = "#F4EEDF";

const COMMISSION = "We may earn a commission at no cost to you.";

const DISCLOSURE =
  "We are Tuttle Twins affiliates. We may earn a commission at no cost to you. It helps support ASA.";

const resources = [
  {
    title: "Tuttle Twins storybooks",
    text: "Stories about fairness, property and how things work. They are part of our afternoon read aloud time.",
    button: "See the books",
    href: "https://www.tuttletwins.com/collections/books?ref=ASA_cb",
  },
  {
    title: "Tuttle Twins audiobooks",
    text: "The same stories to enjoy on car rides and quiet afternoons.",
    button: "Listen to the audiobooks",
    href: "https://www.tuttletwins.com/collections/audiobooks?ref=ASA_cb",
  },
  {
    title: "Tuttle Twins Academy, ages 12 to 18",
    text: "Online video courses on money, history, civics and clear thinking. Self-paced and optional enrichment at home for teens. It is not part of any ASA class.",
    button: "See Academy",
    href: "https://www.tuttletwins.com/pages/academy?ref=ASA_cb",
  },
  {
    title: "Tuttle Twins gift cards",
    text: "A flexible gift that arrives by email in minutes.",
    button: "Give a gift card",
    href: "https://www.tuttletwins.com/products/tuttle-twins-giftcard?ref=ASA_cb",
  },
] as const;

export default function Resources() {
  return (
    <div data-testid="resources-page" className="min-w-0">
      <SEO
        title="Recommended Resources"
        description="Optional books, audiobooks, courses, and gift cards families can enjoy at home."
        url="https://americanseekersacademy.com/resources"
      />

      <div style={{ backgroundColor: NAVY }} className="pt-16 md:pt-20">
        <div className="container-custom flex justify-center px-4 py-6 md:py-8">
          <div className="max-w-full rounded-md px-4 py-3" style={{ backgroundColor: CREAM }}>
            <img
              src={landscapeLogo}
              alt="American Seekers Academy"
              data-testid="resources-landscape-logo"
              className="h-14 w-auto max-w-full md:h-20"
            />
          </div>
        </div>
        <div
          data-testid="resources-gold-rule"
          style={{ backgroundColor: GOLD, height: 4 }}
          role="presentation"
        />
      </div>

      <div className="container-custom min-w-0 py-12 md:py-16">
        <h1
          className="font-playfair text-4xl font-bold tracking-tight md:text-5xl"
          style={{ color: NAVY }}
        >
          Recommended Resources
        </h1>
        <p className="mt-4 font-inter text-lg leading-relaxed text-foreground">
          A few things our families have enjoyed at home. Every one of these is optional.
        </p>

        <aside
          data-testid="resources-disclosure"
          className="mt-8 rounded-md px-5 py-4"
          style={{ backgroundColor: CREAM, borderLeft: `4px solid ${GOLD}` }}
        >
          <p className="font-inter text-base leading-relaxed" style={{ color: NAVY }}>
            {DISCLOSURE}
          </p>
        </aside>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {resources.map((resource) => (
            <article
              key={resource.href}
              className="flex min-w-0 flex-col rounded-lg bg-white p-6 shadow-sm"
              style={{ borderTop: `3px solid ${GOLD}` }}
            >
              <h2 className="font-playfair text-2xl font-bold tracking-tight" style={{ color: NAVY }}>
                {resource.title}
              </h2>
              <p className="mt-3 flex-1 font-inter text-base leading-relaxed text-foreground">
                {resource.text}
              </p>
              <a
                href={resource.href}
                target="_blank"
                rel="sponsored noopener"
                className="mt-6 flex w-full items-center justify-center rounded-md px-6 py-3 text-center font-inter text-base font-semibold text-white transition-opacity duration-300 hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ backgroundColor: NAVY, outlineColor: GOLD }}
              >
                {resource.button}
              </a>
              <p
                data-testid="resources-commission"
                className="mt-3 font-inter text-sm leading-relaxed"
                style={{ color: NAVY }}
              >
                {COMMISSION}
              </p>
            </article>
          ))}
        </div>
      </div>

      <section
        data-testid="resources-page-footer"
        className="border-t py-10"
        style={{ backgroundColor: CREAM, borderColor: GOLD }}
      >
        <div className="container-custom min-w-0 text-center">
          <p
            data-testid="resources-footer-commission"
            className="font-inter text-sm leading-relaxed"
            style={{ color: NAVY }}
          >
            {COMMISSION}
          </p>
          <p className="mt-4 font-inter text-base leading-relaxed" style={{ color: NAVY }}>
            Questions? Email{" "}
            <a
              href="mailto:contact@americanseekersacademy.com"
              className="underline break-words"
              style={{ color: NAVY }}
            >
              contact@americanseekersacademy.com
            </a>
            .
          </p>
        </div>
      </section>
    </div>
  );
}

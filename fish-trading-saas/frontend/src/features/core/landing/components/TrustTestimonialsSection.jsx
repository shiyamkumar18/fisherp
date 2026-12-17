import { ShieldCheck, Lock, Server, Headphones } from "lucide-react";

const TESTIMONIALS = [
  {
    quote:
      "Before FisherP, ice and harbour cartage were buried in separate notebooks. Now every auction lot shows true landed cost before we quote a single hotel buyer.",
    author: "Karthik Subramanian",
    role: "Managing Director · Coromandel Marine Wholesale, Chennai",
  },
  {
    quote:
      "Our floor traders log purchases from the pier on tablets while our accounts desk tracks buyer credit recovery in real time—without exposing supplier rates.",
    author: "Faisal Merchant",
    role: "Senior Auction Trader · Veraval Coastal Fisheries",
  },
  {
    quote:
      "We moved three cold-room branches onto one disciplined ledger. End-of-day cash reconciliation now takes ten minutes instead of two hours.",
    author: "Ananya Nair",
    role: "Finance Lead · Malabar Cold-Chain & Exports, Kochi",
  },
];

const TRUST_BADGES = [
  { icon: ShieldCheck, label: "Isolated Tenant Architecture" },
  { icon: Lock, label: "Role-Based Access & Audit Trail" },
  { icon: Server, label: "99.9% Cloud Availability" },
  { icon: Headphones, label: "24/7 Harbor Desk Support" },
];

export default function TrustTestimonialsSection() {
  return (
    <section id="trust" className="border-y border-border bg-bgSecondary py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Customer Trust
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl">
            Trusted by Coastal Wholesalers &amp; Maritime Distributors
          </h2>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {TESTIMONIALS.map((item) => (
            <figure
              key={item.author}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-7 shadow-sm"
            >
              <div>
                <div className="mb-4 flex gap-1 text-gold" aria-hidden="true">
                  {"★★★★★".split("").map((star, idx) => (
                    <span key={idx} className="text-sm">
                      {star}
                    </span>
                  ))}
                </div>
                <blockquote className="text-sm leading-relaxed text-textPrimary sm:text-base">
                  &ldquo;{item.quote}&rdquo;
                </blockquote>
              </div>
              <figcaption className="mt-6 border-t border-border pt-4">
                <p className="text-sm font-bold text-textPrimary">{item.author}</p>
                <p className="mt-0.5 text-xs text-textSecondary">{item.role}</p>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Security & SLA Strip */}
        <div className="mt-12 grid gap-4 rounded-2xl border border-border bg-surface p-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_BADGES.map((badge) => {
            const Icon = badge.icon;
            return (
              <div key={badge.label} className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/25 bg-goldSoft text-gold">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-xs font-semibold text-textPrimary sm:text-sm">
                  {badge.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "How does FisherP handle ice, labour, and transport charges on morning purchases?",
    a: "Every purchase batch accepts fish cost alongside harbour labour, ice, transport, agent commission, and miscellaneous charges—calculating true landed cost per kilogram and per crate automatically.",
  },
  {
    q: "Can floor traders record sales without viewing confidential profit margins?",
    a: "Yes. FisherP uses strict role-based access control across Tenant Admin, Accountant, Trader, and Store roles so buying rates, landed costs, and margin reports stay hidden from non-financial staff.",
  },
  {
    q: "Is our customer, supplier, and pricing data isolated from other companies?",
    a: "Every workspace operates under strict company-level tenant isolation across API viewsets, serializers, and database queries—ensuring zero cross-company visibility.",
  },
  {
    q: "How do partial payments and buyer credit accounts work?",
    a: "Buyers can settle invoices partially or in full via Cash, Bank Transfer, UPI, Cheque, or Card. FisherP tracks pending balances, due dates, and credit limits per buyer.",
  },
  {
    q: "Can we start with a free pilot before upgrading our whole branch?",
    a: "Yes. Register a free workspace in seconds with no credit card required, test your morning purchase and sales workflows, and upgrade to Professional whenever your team is ready.",
  },
];

export default function FaqSection() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section id="faq" className="bg-bg py-20 sm:py-24 lg:py-28">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            Frequently Asked Questions
          </span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight text-textPrimary sm:text-4xl">
            Answers for Trading &amp; Operations Leads
          </h2>
        </div>

        <div className="mt-12 space-y-3.5">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className={`overflow-hidden rounded-2xl border bg-surface transition-colors ${
                  isOpen ? "border-gold/50" : "border-border"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left cursor-pointer"
                >
                  <span className="text-sm font-bold text-textPrimary sm:text-base">{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-gold transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="border-t border-border px-6 py-4 text-sm leading-relaxed text-textSecondary">
                    {item.a}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

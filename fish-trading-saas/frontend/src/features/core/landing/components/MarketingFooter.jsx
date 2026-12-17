import { Link } from "react-router-dom";
import { Mail, Phone, MapPin, ArrowRight } from "lucide-react";
import BrandMark from "@/components/shared/BrandMark";

export default function MarketingFooter() {
  return (
    <footer className="bg-footerBg text-[#F8F6F0]">
      {/* Final Pre-Footer Callout */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 py-12 sm:px-8 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4B477]">
              Ready for Tomorrow&apos;s Auction
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold text-[#F8F6F0] sm:text-3xl">
              Launch Your Seafood Trading Workspace Today
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/login"
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-[#F8F6F0] transition hover:border-[#D4B477]/60 hover:bg-white/10"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4B477] px-6 py-3 text-sm font-semibold text-[#10243A] shadow-sm transition hover:bg-[#DFC38C]"
            >
              Create Free Account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Footer Navigation & Contact Grid */}
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-12">
        <div className="space-y-4 md:col-span-5">
          <BrandMark to="/" subtitle="Seafood Trading Suite" inverted />
          <p className="max-w-sm text-sm leading-relaxed text-[#B3BFCC]">
            Precision batch procurement, cold-chain stock tracking, and wholesale credit intelligence for commercial
            seafood distributors.
          </p>
        </div>

        <div className="md:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4B477]">Platform</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-[#B3BFCC]">
            <li><a href="#features" className="transition hover:text-[#F8F6F0]">Solutions</a></li>
            <li><a href="#workflow" className="transition hover:text-[#F8F6F0]">How It Works</a></li>
            <li><a href="#benefits" className="transition hover:text-[#F8F6F0]">Wholesaler Benefits</a></li>
            <li><a href="#preview" className="transition hover:text-[#F8F6F0]">Dashboard Preview</a></li>
            <li><a href="#pricing" className="transition hover:text-[#F8F6F0]">Pricing</a></li>
            <li><a href="#faq" className="transition hover:text-[#F8F6F0]">FAQ</a></li>
          </ul>
        </div>

        <div className="md:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4B477]">Access</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-[#B3BFCC]">
            <li><Link to="/login" className="transition hover:text-[#F8F6F0]">Workspace Login</Link></li>
            <li><Link to="/register" className="transition hover:text-[#F8F6F0]">Create Account</Link></li>
            <li><Link to="/dashboard" className="transition hover:text-[#F8F6F0]">Trading Portal</Link></li>
          </ul>
        </div>

        <div className="md:col-span-3">
          <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4B477]">Contact</h3>
          <ul className="mt-4 space-y-3 text-sm text-[#B3BFCC]">
            <li className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-[#D4B477]" />
              <a href="mailto:support@fisherp.com" className="transition hover:text-[#F8F6F0]">
                support@fisherp.com
              </a>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-[#D4B477]" />
              <span>+91 44 4812 9040</span>
            </li>
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D4B477]" />
              <span>Harbour Trade Desk, Chennai &amp; Kochi, India</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-5 text-xs text-[#B3BFCC] sm:flex-row sm:px-8">
          <p>&copy; {new Date().getFullYear()} FisherP Maritime Software. All rights reserved.</p>
          <p>Deep Ocean Precision for Global Seafood Commerce</p>
        </div>
      </div>
    </footer>
  );
}

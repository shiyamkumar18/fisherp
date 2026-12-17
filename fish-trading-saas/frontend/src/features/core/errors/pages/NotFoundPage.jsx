import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import Card from "@/components/ui/card";
import BrandMark from "@/components/shared/BrandMark";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-textPrimary">
      <header className="border-b border-border bg-headerBg/95 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold/75 to-transparent"
        />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <BrandMark to="/" subtitle="Seafood Trading Suite" />
        </div>
      </header>

      <main className="grid flex-1 place-items-center px-4 py-16">
        <Card hoverEffect={false} className="w-full max-w-md text-center p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
            <Compass className="h-6 w-6" />
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-gold">404</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-textPrimary">
            Chart Not Found
          </h1>
          <p className="mt-2 text-sm text-textSecondary">
            The requested route does not exist or has moved within the FisherP workspace.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-ctaText transition hover:bg-primaryHover"
            >
              <ArrowLeft className="h-4 w-4" />
              Return Home
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center rounded-xl border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover"
            >
              Sign In
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}

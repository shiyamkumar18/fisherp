import MarketingNavbar from "../components/MarketingNavbar";
import HeroSection from "../components/HeroSection";
import FeaturesSection from "../components/FeaturesSection";
import HowItWorksSection from "../components/HowItWorksSection";
import WholesalerBenefitsSection from "../components/WholesalerBenefitsSection";
import DashboardPreviewSection from "../components/DashboardPreviewSection";
import PricingSection from "../components/PricingSection";
import TrustTestimonialsSection from "../components/TrustTestimonialsSection";
import FaqSection from "../components/FaqSection";
import MarketingFooter from "../components/MarketingFooter";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-textPrimary font-sans antialiased">
      <MarketingNavbar />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <WholesalerBenefitsSection />
        <DashboardPreviewSection />
        <PricingSection />
        <TrustTestimonialsSection />
        <FaqSection />
      </main>
      <MarketingFooter />
    </div>
  );
}

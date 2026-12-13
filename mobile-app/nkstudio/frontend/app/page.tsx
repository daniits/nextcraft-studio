import ModalProvider from "@/components/ModalProvider";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Portfolio from "@/components/Portfolio";
import LiveQr from "@/components/LiveQr";
import Packages from "@/components/Packages";
import BookingForm from "@/components/BookingForm";
import Footer from "@/components/Footer";
import WhatsAppBar from "@/components/WhatsAppBar";
import ScrollReveal from "@/components/ScrollReveal";
import AdBanner from "@/components/AdBanner";
import PwaRegister from "@/components/PwaRegister";

export default function Home() {
  return (
    <ModalProvider>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <Portfolio />
        <LiveQr />
        <Packages />
        <BookingForm />
      </main>
      <Footer />
      <WhatsAppBar />
      <ScrollReveal />
      <AdBanner />
      <PwaRegister />
    </ModalProvider>
  );
}

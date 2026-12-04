import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "react-day-picker/style.css";
import "./styles.css";
export const metadata: Metadata = {
  title: "দিনচিত্র | বাংলাদেশের দৈনিক মানচিত্র",
  description: "তারিখ ধরে বাংলাদেশের সংবাদ, ঘটনার প্রভাব ও আবহাওয়ার প্রকাশিত দৈনিক আর্কাইভ।",
  icons: {
    icon: [{ url: "/dinchitra.svg", type: "image/svg+xml", sizes: "any" }],
  },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}

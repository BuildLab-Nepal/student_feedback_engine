import "./globals.css";
import { BRANDING } from "@/lib/branding";

export const metadata = {
  title: `${BRANDING.name} Student Feedback`,
  description: `Secure student feedback collection for ${BRANDING.name}.`
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

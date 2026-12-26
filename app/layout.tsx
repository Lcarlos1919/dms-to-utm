import { APP_URL } from "@/lib/site-url"
import type React from "react"
import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ClerkProvider } from "@clerk/nextjs"
import { ptBR } from "@clerk/localizations"
import { clerkPublishableKey } from "@/lib/clerk-env"
import { ThemeProvider } from "@/components/theme-provider"
import { LenisProvider } from "@/components/providers/lenis-provider"
import "leaflet/dist/leaflet.css"
import "./globals.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" })
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" })

const description =
  "Envie o memorial descritivo, converta DMS para UTM automaticamente, confira o polígono e exporte planilha e DXF para o AutoCAD. Sem retrabalho manual."

/** Clerk todo em português (pt-BR), com títulos próprios nas telas de entrada e cadastro. */
const clerkLocalization = {
  ...ptBR,
  formFieldInputPlaceholder__signUpPassword: "Crie uma senha",
  signIn: {
    ...ptBR.signIn,
    start: { ...ptBR.signIn?.start, title: "Entrar no GeoMark", subtitle: "Acesse seus projetos e memoriais." },
  },
  signUp: {
    ...ptBR.signUp,
    start: { ...ptBR.signUp?.start, title: "Criar conta no GeoMark", subtitle: "Comece grátis, com 3 memoriais." },
  },
}


export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "GeoMark — Memorial descritivo em PDF para DXF",
  description,
  applicationName: "GeoMark",
  openGraph: {
    title: "GeoMark — Memorial descritivo em PDF para DXF",
    description,
    locale: "pt_BR",
    type: "website",
    siteName: "GeoMark",
  },
  twitter: { card: "summary", title: "GeoMark — Memorial descritivo em PDF para DXF", description },
  icons: {
    icon: [
      {
        url: "/icon-light-32x32.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon.svg",
        type: "image/svg+xml",
      },
    ],
    apple: "/apple-icon.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#0e1316",
  colorScheme: "dark light",
}

function AppContent({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LenisProvider>{children}</LenisProvider>
      <Analytics />
    </>
  )
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
            <body className={`${geist.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground`}>
        <ClerkProvider publishableKey={clerkPublishableKey} localization={clerkLocalization} afterSignOutUrl="/sign-in">
          <ThemeProvider attribute="class" defaultTheme="dark" enableSystem storageKey="geomark-theme" disableTransitionOnChange>
            <AppContent>{children}</AppContent>
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  )
}

import type React from "react"
import type { Metadata, Viewport } from "next"
import { Manrope } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ClerkProvider } from "@clerk/nextjs"
import { ptBR } from "@clerk/localizations"
import { clerkPublishableKey } from "@/lib/clerk-env"
import { LenisProvider } from "@/components/providers/lenis-provider"
import "leaflet/dist/leaflet.css"
import "./globals.css"

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
})

const description =
  "Envie o memorial descritivo, converta DMS para UTM automaticamente, confira o polígono e exporte planilha e DXF para o AutoCAD. Sem retrabalho manual."

/** Clerk todo em português (pt-BR), com títulos próprios nas telas de entrada e cadastro. */
const clerkLocalization = {
  ...ptBR,
  formFieldInputPlaceholder__signUpPassword: "Crie uma senha",
  signIn: {
    ...ptBR.signIn,
    start: { ...ptBR.signIn?.start, title: "Entrar no GeoMarkBR", subtitle: "Acesse seus projetos e memoriais." },
  },
  signUp: {
    ...ptBR.signUp,
    start: { ...ptBR.signUp?.start, title: "Criar conta no GeoMarkBR", subtitle: "Comece grátis, com 3 memoriais." },
  },
}

export const metadata: Metadata = {
  title: "GeoMarkBR — Memorial descritivo em PDF para DXF",
  description,
  generator: "v0.app",
  applicationName: "GeoMarkBR",
  openGraph: {
    title: "GeoMarkBR — Memorial descritivo em PDF para DXF",
    description,
    locale: "pt_BR",
    type: "website",
  },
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
  themeColor: "#0b0f0d",
  colorScheme: "dark",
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
    <html lang="pt-BR" className="dark">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Cal+Sans&family=Instrument+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={`${manrope.variable} font-sans antialiased bg-background text-foreground`}>
        <ClerkProvider publishableKey={clerkPublishableKey} localization={clerkLocalization} afterSignOutUrl="/sign-in">
          <AppContent>{children}</AppContent>
        </ClerkProvider>
      </body>
    </html>
  )
}

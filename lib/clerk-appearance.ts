/** Aparência do Clerk alinhada ao tema do app (escuro, verde Vertix). */
export const clerkAppearance = {
  variables: {
    colorPrimary: "oklch(0.75 0.17 150)",
    colorBackground: "oklch(0.15 0.009 160)",
    colorInputBackground: "oklch(0.2 0.01 160)",
    colorText: "oklch(0.97 0.004 160)",
    colorTextSecondary: "oklch(0.7 0.012 160)",
    colorTextOnPrimaryBackground: "oklch(0.14 0.03 155)",
    colorInputText: "oklch(0.97 0.004 160)",
    colorNeutral: "oklch(0.97 0.004 160)",
    colorDanger: "oklch(0.65 0.21 25)",
    borderRadius: "0.75rem",
    fontFamily: "var(--font-manrope), system-ui, sans-serif",
  },
  elements: {
    card: "shadow-2xl shadow-black/40 border border-white/10",
    footer: "bg-transparent",
    footerActionLink: "text-primary",
  },
}

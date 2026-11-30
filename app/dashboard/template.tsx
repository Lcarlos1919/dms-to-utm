import { Reveal } from "@/components/motion/reveal"

/** Transição suave entre as páginas do painel. */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <Reveal y={8}>{children}</Reveal>
}

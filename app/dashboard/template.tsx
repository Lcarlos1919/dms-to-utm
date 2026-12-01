import AnimatedContent from "@/components/react-bits/AnimatedContent"

/** Entrada suave entre as páginas do painel (React Bits). */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <AnimatedContent distance={16} duration={0.5}>{children}</AnimatedContent>
}

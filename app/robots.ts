import type { MetadataRoute } from "next"
import { APP_URL } from "@/lib/site-url"


// O app é área logada: só entrar e criar conta podem ser indexados.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/sign-in", "/sign-up"], disallow: ["/dashboard", "/admin", "/api/"] },
    host: APP_URL,
  }
}

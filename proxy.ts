import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)",
  "/api/cron(.*)",
])
const isDashboardRoute = createRouteMatcher(["/dashboard(.*)"])
const isAdminRoute = createRouteMatcher(["/admin(.*)"])

export default clerkMiddleware(async (auth, request) => {
  // Raiz do app: sem landing page (ela fica em outro site). Vai direto ao painel ou ao login.
  if (request.nextUrl.pathname === "/") {
    const { userId } = await auth()
    return NextResponse.redirect(new URL(userId ? "/dashboard" : "/sign-in", request.url))
  }

  if (isPublicRoute(request)) return

  if (isDashboardRoute(request)) {
    const { userId } = await auth()
    if (!userId) {
      // Guarda o destino (ex.: link de convite do Escritório) para voltar depois do login.
      const login = new URL("/sign-in", request.url)
      login.searchParams.set("redirect_url", request.nextUrl.pathname + request.nextUrl.search)
      return NextResponse.redirect(login)
    }
    return
  }

  if (isAdminRoute(request)) {
    const { userId } = await auth()
    if (!userId) return NextResponse.redirect(new URL("/sign-in", request.url))
  }
})

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}

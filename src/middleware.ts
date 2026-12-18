import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { evaluateRequestHostPolicy } from "@/lib/seo";

export function middleware(request: NextRequest) {
  const decision = evaluateRequestHostPolicy({
    hostHeader:
      request.headers.get("x-forwarded-host") || request.headers.get("host"),
    protoHeader: request.headers.get("x-forwarded-proto"),
    cfVisitorHeader: request.headers.get("cf-visitor"),
    urlProtocol: request.nextUrl.protocol,
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    method: request.method,
  });

  if (decision.action === "redirect") {
    return NextResponse.redirect(decision.location, decision.status);
  }

  const response = NextResponse.next();
  if (decision.noindex) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|news-facts\\.json).*)"],
};

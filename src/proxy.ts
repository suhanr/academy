import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, generateNonce } from "@/lib/csp";

// Next renders a plain-text 500 when a dynamic segment holds a malformed
// percent-escape (e.g. /courses/%E0%A4%A). Answer 404 for those instead.
export function proxy(request: NextRequest): NextResponse {
  const nonce = generateNonce();
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");

  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch (error) {
    if (error instanceof URIError) {
      const notFound = new NextResponse("Not found", { status: 404 });
      notFound.headers.set("Content-Security-Policy", csp);
      return notFound;
    }
    throw error;
  }

  // Next reads the nonce from the request's CSP header and stamps it on its own scripts;
  // `x-nonce` lets server components read it too. The response header enforces the policy.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

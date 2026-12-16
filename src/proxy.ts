import { NextResponse, type NextRequest } from "next/server";

// Next renders a plain-text 500 when a dynamic segment holds a malformed
// percent-escape (e.g. /courses/%E0%A4%A). Answer 404 for those instead.
export function proxy(request: NextRequest): NextResponse {
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch (error) {
    if (error instanceof URIError) {
      return new NextResponse("Not found", { status: 404 });
    }
    throw error;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

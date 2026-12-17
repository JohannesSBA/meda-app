import { getAuth } from "@/lib/auth/server";

// Proxies every Neon Auth call from the browser (sign-in, sign-out, session refresh)
// through our own origin, so session cookies stay first-party.
type Context = RouteContext<"/api/auth/[...path]">;

export function GET(request: Request, context: Context) {
  return getAuth().handler().GET(request, context);
}

export function POST(request: Request, context: Context) {
  return getAuth().handler().POST(request, context);
}

export function PUT(request: Request, context: Context) {
  return getAuth().handler().PUT(request, context);
}

export function PATCH(request: Request, context: Context) {
  return getAuth().handler().PATCH(request, context);
}

export function DELETE(request: Request, context: Context) {
  return getAuth().handler().DELETE(request, context);
}

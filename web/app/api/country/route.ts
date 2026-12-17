export function GET(request: Request) {
  const country = request.headers.get("x-vercel-ip-country");
  return Response.json({ country });
}

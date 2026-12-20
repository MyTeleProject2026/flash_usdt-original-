import jwt from "jsonwebtoken";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("Missing JWT_SECRET environment variable");
  }
  return secret;
}

export function requireAuth(req, res, next) {
  const header = String(req.headers?.authorization || "").trim();
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    return res.status(401).json({ error: "Authorization required" });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const userId = decoded?.id || decoded?.userId;
    if (!userId) {
      return res.status(401).json({ error: "Invalid token payload" });
    }

    req.user = {
      id: userId,
      userId,
      ...(decoded?.role ? { role: decoded.role } : {}),
    };
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export default requireAuth;

import jwt from "jsonwebtoken";

function getJwtSecret() {
  const secret = String(
    process.env.JWT_SECRET || ""
  ).trim();

  if (!secret) {
    throw new Error(
      "Missing JWT_SECRET environment variable"
    );
  }

  return secret;
}

export function requireAuth(req, res, next) {
  const authorizationHeader = String(
    req.headers?.authorization || ""
  ).trim();

  const token = authorizationHeader.startsWith("Bearer ")
    ? authorizationHeader.slice(7).trim()
    : "";

  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authorization required"
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      getJwtSecret(),
      {
        algorithms: ["HS256"]
      }
    );

    const userId = decoded?.id || decoded?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: "Invalid token payload"
      });
    }

    req.user = {
      id: String(userId),
      userId: String(userId),
      ...(decoded?.role
        ? { role: String(decoded.role) }
        : {})
    };

    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: "Invalid or expired token"
    });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: "Authentication required"
      });
    }

    const userRole = String(
      req.user.role || ""
    ).toLowerCase();

    const permittedRoles = allowedRoles.map(
      (role) => String(role).toLowerCase()
    );

    if (!permittedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: "Insufficient permissions"
      });
    }

    return next();
  };
}

export default requireAuth;

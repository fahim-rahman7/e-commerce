const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
  try {
    // 1. Try to get token from cookies
    let token = req.cookies?.acc_tkn;

    // 2. Fallback to Authorization header if cookie is blocked (Mobile/iOS Safari)
    if (!token && req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    // 3. Reject if no token is found in either place
    if (!token) {
      return res.status(401).send({ message: "You are not logged in" });
    }

    // 4. Verify token
    const decoded = jwt.verify(token, process.env.JWT_SEC);
    if (decoded) {
      req.user = decoded;
      next();
    } else {
      res.status(401).send({ message: "Please Log in to send the request" });
    }
  } catch (error) {
    res.status(401).send({ message: "You are not logged in" });
  }
};

const roleCheck = (roles) => {
  return (req, res, next) => {
    if (Array.isArray(roles) && roles.length > 0) {
      if (roles.includes(req.user.role)) {
        next();
      } else {
        res.status(400).send({ message: "Forbidden" });
      }
    } else {
      res.status(400).send({ message: "Forbidden" });
    }
  };
};

module.exports = { authMiddleware, roleCheck };
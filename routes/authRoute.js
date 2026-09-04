const express = require("express");
const multer = require("multer");
const upload = multer();

const {
  signUp,
  verifyOtp,
  resendOtp,
  signIn,
  getProfile,
  updateProfile,
  forgetPass,
  resetPass,
  logOut,
} = require("../controllers/authControllers");
const { authMiddleware } = require("../middleware/authMiddleware");

const route = express.Router();

// Public Authentication Routes
route.post("/signup", signUp);
route.post("/verify-email", verifyOtp);
route.post("/resend-otp", resendOtp);
route.post("/forget-pass", forgetPass);
route.post("/reset-pass/:token", resetPass);
route.post("/signin", signIn);
route.post("/logout", logOut);

// Protected Customer Profile Routes
route.get("/getprofile", authMiddleware, getProfile);
route.put("/updateprofile", authMiddleware, upload.single("avatar"), updateProfile);

module.exports = route;
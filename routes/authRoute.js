const express = require("express");
const multer = require("multer");
const upload = multer();

const {signUp,verifyOtp,resendOtp,signIn,getProfile,updateProfile, userList, forgetPass, resetPass, logOut} = require("../controllers/authControllers");
const {authMiddleware, roleCheck} = require("../middleware/authMiddleware");
const route = express.Router();

route.post("/signup", signUp);
route.post("/verify-email", verifyOtp);
route.post("/resend-otp", resendOtp)
route.post("/forget-pass", forgetPass);
route.post("/reset-pass/:token", resetPass);
route.post("/signin", signIn)
route.post("/logout", logOut)
route.get("/getprofile", authMiddleware, getProfile);
route.put("/updateprofile", authMiddleware , upload.single("avatar"), updateProfile);
route.get("/userlist", authMiddleware, roleCheck(["admin", "moderator"]), userList);
module.exports = route; 
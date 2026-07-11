const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const cloudinary = require("../configs/cloudinaryConfig");
const { default: mongoose } = require("mongoose");

function isValidEmail(email) {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(email);
}

const isValidId = (ids) => {
  return ids.every(id => mongoose.Types.ObjectId.isValid(id));
};

const generateOTP = () => {
  return crypto.randomInt(1000, 10000).toString();
};


const generateAccessToken = (user) => {
  return jwt.sign(
    {
      _id: user._id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SEC,
    { expiresIn: "2h" },
  );
};
const generateRefreshToken = (user) => {
  return jwt.sign(
    {
      _id: user._id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SEC,
    { expiresIn: "15d" },
  );
};

const generateResetPassToken = () => {
  const resetToken = crypto.randomBytes(16).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  return { resetToken, hashedToken };
};

const hashResetToken = (token) => {
  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
  return hashedToken;
};
const uploadToCloudinary = async ({ mimetype, imgBuffer }) => {
  const dataUrl = `data:${mimetype};base64,${imgBuffer.toString("base64")}`;

  const res = await cloudinary.uploader.upload(dataUrl);
  console.log(res.secure_url);
  return res.secure_url;
};

const destroyFromCloudinary = (url) => {
  const publicId = url.split("/").pop().split(".").shift();

  cloudinary.uploader.destroy(publicId, (error, result) => {
    if (error) {
      console.log("Destroy From Cloudinary:", error);
    }
  });
};


module.exports = {
  isValidEmail,
  isValidId,
  generateOTP,
  generateAccessToken,
  generateRefreshToken,
  uploadToCloudinary,
  destroyFromCloudinary,
  generateResetPassToken,
  hashResetToken,
};
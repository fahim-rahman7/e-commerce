const { OTPMailTemp } = require("../helpers/emailTemplates");
const { mailSender } = require("../helpers/mailService");
const { resetPasswordMailTemp } = require("../helpers/resetPassMailTemp");
const { isValidEmail, generateOTP, generateAccessToken, generateRefreshToken, destroyFromCloudinary, uploadToCloudinary, generateResetPassToken, hashResetToken } = require("../helpers/utils");
const userSchema = require("../models/userSchema");
const redisClient = require("../configs/redisConfig");

const signUp = async (req, res) => {
  const { fullName, email, password } = req.body;
  try {
    if (!fullName)
      return res.status(400).send({ message: "FullName is required." });

    if (!email) return res.status(400).send({ message: "Email is required." });

    if (!isValidEmail(email))
      return res.status(400).send({ message: "Email is not valid." });

    const existEmail = await userSchema.findOne({ email });

    if (existEmail)
      return res.status(400).send({ message: "This email already exist." });
    
    if (!password)
      return res.status(400).send({ message: "Password is required." });



    const otp = generateOTP();

    const user = await userSchema.create({
      fullName,
      email,
      password,
    });

    // Store OTP in Redis for 5 mins (300 seconds)
    await redisClient.setEx(`otp:${email}`, 300, otp.toString());

    mailSender({
      email,
      subject: "Verify your OTP",
      template: OTPMailTemp(otp),
    });

    res
      .status(200)
      .send({ message: "Registration successfully, verify your email" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};


const verifyOtp = async (req, res) => {
  const { email, otp } = req.body;
  try {
    if (!otp) return res.status(400).send({ message: "OTP Code is required" });

    // Fetch OTP from Redis
    const storedOtp = await redisClient.get(`otp:${email}`);
    if (!storedOtp || storedOtp !== otp.toString()) {
      return res
        .status(400)
        .send({ message: "Invalid or expired OTP code." });
    }

    const userData = await userSchema.findOneAndUpdate(
      { email, isVerified: false },
      {
        $set: {
          isVerified: true,
        },
      },
      {
        returnDocument: "after",
      },
    );
    if (!userData) {
      return res.status(400).send({ message: "User not found or already verified." });
    }
    // Delete OTP from Redis immediately after successful use
    await redisClient.del(`otp:${email}`);

    res.status(200).send({ message: "Email verified successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const resendOtp = async (req, res) => {
  const { email } = req.body;
  try {
    const userData = await userSchema.findOne({ email, isVerified: false });
    if (!userData) return res.status(400).send({ message: "Invalid Request" });

    const otp = generateOTP();

// Overwrite old OTP key in Redis with new 5-min expiration
    await redisClient.setEx(`otp:${email}`, 300, otp.toString());

    mailSender({
      email,
      subject: "Verify your OTP",
      template: OTPMailTemp(otp),
    });

    res.status(200).send({ message: "New OTP sent to your email" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const cookie_config = {
  httpOnly: false, // Not accessible by client-side JS
  secure: true,                    // REQUIRED for cross-domain HTTPS (Vercel <-> Render)
  sameSite: "none",                // REQUIRED for cross-domain cookies
  maxAge: 7 * 24 * 60 * 60 * 1000,  // 7 days
};

const forgetPass = async (req,res)=> {
  try {
    const {email} = req.body;

    if(!email) return res.status(200).send({message: "Email is required"})
    if (!isValidEmail(email))  return res.status(400).send({ message: "Email is not valid." });

  const existingUser = await userSchema.findOne({email})
  if(!existingUser) return res.status(400).send({ message: "Email is not found" });

  const { resetToken, hashedToken } = generateResetPassToken();
  existingUser.resetPassToken = hashedToken;
  existingUser.resetPassTokenExpiry = Date.now() + 2 * 60 * 1000;
  existingUser.save()
  // send to Mail
  const RESET_PASSWORD_LINK = `${process.env.CLIENT_URL || "http://localhost:5173"}/auth/reset-pass/${resetToken}`;

  await mailSender({
      email,
      subject: "Reset Password Mail",
      template: resetPasswordMailTemp(RESET_PASSWORD_LINK)
    });
    res.status(200).send({message: "Reset Password Link sent to your mail"})
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
}

const resetPass = async (req,res)=> {
  try {
    const {newPass} = req.body;
    const {token} = req.params;
    if(!newPass) return res.status(401).send({message: "Password is required"})
    if(!token) return res.status(401).send({message: "Invalid request"});
    const genHashedToken = hashResetToken(token)

    const userData = await userSchema.findOne({
      resetPassToken: genHashedToken,
      resetPassTokenExpiry: {$gt:Date.now()}
    })
    if(!userData) return res.status(401).send({message: "Invalid request"});
    userData.password = newPass;
    userData.resetPassToken = null;
    userData.resetPassTokenExpiry = null
    userData.save();

    res.status(200).send({message: "Password Changed Successfully"})
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
}

const signIn = async (req, res) => {
  const { email, password } = req.body;
  try {
    if (!email || !email.trim()) return res.status(400).send({ message: "Email is required." });

    // 2. Validate email format BEFORE database check
    if (!isValidEmail(email)) return res.status(400).send({ message: "Email is not valid." });

    // 3. Validate password presence
    if (!password) return res.status(400).send({ message: "Password is required." });

    // 2. Fetch user data
    const userData = await userSchema.findOne({ email }).select("+password");
    if (!userData) {
      return res.status(400).send({ message: "User not found" });
    }

    // 3. Check verification status
    if (!userData.isVerified) {
      return res.status(400).send({ message: "Email is not verified." });
    }

    // 4. Compare passwords
    const matchPassword = await userData.comparePassword(password);
    if (!matchPassword) {
      return res.status(400).send({ message: "Invalid credentials." });
    }

    // 5. Generate tokens and send cookies
    const accToken = generateAccessToken(userData);
    const refToken = generateRefreshToken(userData);

    res
      .status(200)
      .cookie("acc_tkn", accToken, cookie_config)
      .cookie("ref_tkn", refToken, cookie_config)
      .send({ message: "Login Successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const getProfile = async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const cacheKey = `user:${userId}`;
    // 1. Check Redis Cache
    const cachedProfile = await redisClient.get(cacheKey);
    if (cachedProfile) {
      return res.status(200).send(JSON.parse(cachedProfile));
    }
    // 2. Fetch from MongoDB on cache miss
    const profileData = await userSchema.findOne(
      { _id: req.user._id },
      { fullName: 1, email: 1, role: 1, avatar: 1, address: 1 },
    );
    if (!profileData)
      return res.status(400).send({ message: "Invalid request" });

    // 3. Save to Redis Cache (Expires in 1 Hour / 3600 seconds)
    await redisClient.setEx(cacheKey, 3600, JSON.stringify(profileData));

    res.status(200).send(profileData);
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const updateProfile = async (req, res) => {
  const { fullName, address } = req.body;
  const avatar = req.file;
  console.log(avatar);
  try {
    const userData = await userSchema.findOne({ _id: req.user._id });
    if (!userData)
      return res.status(400).send({ message: "Something went wrong" });
    if (fullName && fullName.trim()) userData.fullName = fullName;
    if (address && address.trim()) userData.address = address;
    if (avatar) {
      try {
        const avatarUrl = await uploadToCloudinary({
          mimetype: avatar.mimetype,
          imgBuffer: avatar.buffer,
        });
        if (userData.avatar) destroyFromCloudinary(userData.avatar);
        userData.avatar = avatarUrl;
      } catch (error) {
        console.log("Cloudinary Upload Error:", error);
      }
    }
    await userData.save();

    // Invalidate profile cache so next fetch retrieves fresh data from DB
    await redisClient.del(`user:${req.user._id.toString()}`);

    res.status(200).send({ message: "Profile updated successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const userList = async (req, res) => {
  const { verified } = req.query || "";
  const { limit } = req.query || 10;
  const { page } = req.query || 1;
  const skip = limit * (page - 1);
  const filterQueries = {};

  if (verified && verified.toLowerCase() != "all") {
    filterQueries.isVerified = verified === "true";
  }

  try {
    const total = await userSchema.countDocuments();

    const users = await userSchema
      .find(filterQueries, {
        fullName: 1,
        email: 1,
        role: 1,
        avatar: 1,
        isVerified: 1,
      })
      .limit(limit)
      .skip(skip);
    const totalPage = Math.ceil(total / limit);
    res.status(200).send({
      users,
      pagination: {
        limit,
        total,
        page,
        totalPage,
        hasNextpage: totalPage > page,
        hasPrevPage: page >1,
      },
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const logOut = async (req, res) => {
  try {
    // Make sure to use the exact same cookie_config you used in signIn
    const cookie_config = {
      httpOnly: true,
      secure: true, // or process.env.NODE_ENV === "production"
      sameSite: "none", 
    };

    res
      .status(200)
      .clearCookie("acc_tkn", cookie_config)
      .clearCookie("ref_tkn", cookie_config)
      .send({ message: "Logged out successfully" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};


module.exports = { signUp, verifyOtp, resendOtp, signIn, getProfile , updateProfile , userList, forgetPass, resetPass, logOut};
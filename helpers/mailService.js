const nodemailer = require("nodemailer");
const dns = require("node:dns");

// FIX: Force Node.js to use IPv4 instead of IPv6 (Solves ENETUNREACH)
dns.setDefaultResultOrder("ipv4first");

// Create a transporter using exact SMTP settings
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com", // Use host instead of service alias
  port: 465,              // Use port 465 for secure connections
  secure: true,           // true for 465, false for other ports
  auth: {
    user: "fahimrahmandipto7@gmail.com",
    pass: process.env.GMAIL_APP_PASS,
  },
});

const mailSender = async ({ email, subject, template }) => {
  try {
    const info = await transporter.sendMail({
      // FIX: The 'from' address MUST match your auth user exactly
      from: '"E-Commerce Team" <fahimrahmandipto7@gmail.com>',
      to: email,
      subject: subject,
      html: template,
    });
    
    console.log("Email sent successfully: ", info.messageId);
  } catch (error) {
    console.log("Error while sending mail:", error);
  }
};

module.exports = { mailSender };
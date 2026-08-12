const nodemailer = require("nodemailer");

// Create a transporter forcing IPv4 (family: 4)
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false, // Uses STARTTLS
  family: 4,     // FORCES IPv4 only (fixes ENETUNREACH)
  auth: {
    user: "fahimrahmandipto7@gmail.com",
    pass: process.env.GMAIL_APP_PASS,
  },
});

const mailSender = async ({ email, subject, template }) => {
  try {
    const info = await transporter.sendMail({
      from: '"E-Commerce Team" <fahimrahmandipto7@gmail.com>',
      to: email,
      subject: subject,
      html: template,
    });
    
    console.log("Email sent successfully:", info.messageId);
  } catch (error) {
    console.log("Error while sending mail:", error);
  }
};

module.exports = { mailSender };
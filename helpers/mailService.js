const mailSender = async ({ email, subject, template }) => {
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: "E-Commerce Team",
          email: "fahimrahmandipto7@gmail.com", // Your registered Brevo email address
        },
        to: [{ email: email }],
        subject: subject,
        htmlContent: template,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Brevo API Error:", data);
      return false;
    }

    console.log("Email sent successfully! Message ID:", data.messageId);
    return true;
  } catch (error) {
    console.error("Error while sending mail:", error);
    return false;
  }
};

module.exports = { mailSender };
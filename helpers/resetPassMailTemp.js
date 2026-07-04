const resetPasswordMailTemp = (RESET_PASSWORD_LINK) => {
    return `
    <div style="margin:0; padding:0; background-color:#f4f4f4; font-family:Arial, sans-serif;">
      <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%"
        style="max-width:600px; background-color:#ffffff; margin-top:30px; border-radius:8px; overflow:hidden;">
  
        <tr>
          <td align="center" style="background-color:#ff9800; padding:20px;">
            <h2 style="color:#ffffff; margin:0;">Reset Your Password</h2>
          </td>
        </tr>
  
        <tr>
          <td style="padding:30px; color:#333333;">
            <p style="font-size:16px; margin:0 0 15px;">Hello,</p>
  
            <p style="font-size:16px; margin:0 0 20px;">
              We received a request to reset your password. Click the button below to create a new password.
            </p>
  
            <div style="text-align:center; margin:35px 0;">
              <a href="${RESET_PASSWORD_LINK}"
                style="
                  background-color:#ff9800;
                  color:#ffffff;
                  text-decoration:none;
                  padding:14px 30px;
                  border-radius:6px;
                  font-size:16px;
                  font-weight:bold;
                  display:inline-block;
                ">
                Reset Password
              </a>
            </div>
  
            <p style="font-size:14px; color:#777777; margin:20px 0;">
              This link will expire in 2 minutes.
            </p>
  
            <p style="font-size:14px; color:#777777; margin:20px 0;">
              If you didn't request a password reset, you can safely ignore this email.
            </p>
  
            <p style="font-size:14px; color:#777777;">
              If the button doesn't work, copy and paste this link into your browser:
            </p>
  
            <p style="word-break:break-all; color:#ff9800;">
              ${RESET_PASSWORD_LINK}
            </p>
  
            <p style="font-size:16px; margin-top:30px;">
              Thanks,<br>
              <strong>E-Commerce Team</strong>
            </p>
          </td>
        </tr>
  
      </table>
    </div>
    `;
  };
  
  module.exports = {
    resetPasswordMailTemp,
  };
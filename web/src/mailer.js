const nodemailer = require('nodemailer');

let transporter = null;

function initializeMailer() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM,
  } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.log('Configuration SMTP incomplète, notifications email désactivées');
    return null;
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT) || 587,
    secure: SMTP_SECURE === 'true',
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  return transporter;
}

async function sendNewDealsNotification(newServers) {
  if (!transporter || process.env.ENABLE_EMAIL_NOTIFICATIONS !== 'true') {
    return;
  }

  const to = process.env.NOTIFICATION_EMAIL;
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  if (!to) {
    console.log('Aucune adresse de notification configurée');
    return;
  }

  const html = generateEmailTemplate(newServers);

  try {
    await transporter.sendMail({
      from,
      to,
      subject: \`ScanOVH: \${newServers.length} nouvelle(s) offre(s) OVH disponible(s)!\`,
      html,
    });
    console.log(\`Email de notification envoyé pour \${newServers.length} nouvelle(s) offre(s)\`);
  } catch (error) {
    console.error('Erreur lors de l\'envoi de l\'email:', error.message);
  }
}

function generateEmailTemplate(servers) {
  const rows = servers.map(server => \    <tr>
      <td style="padding: 10px; border-bottom: 1px solid #ddd;">\${server.name}</td>
      <td style="padding: 10px; border-bottom: 1px solid #ddd;">\${server.datacenter || 'N/A'}</td>
      <td style="padding: 10px; border-bottom: 1px solid #ddd;">\${server.cores}c/\${server.threads}t</td>
      <td style="padding: 10px; border-bottom: 1px solid #ddd;">
        \${server.variants.map(v => \          <div>\${v.ram} / \${v.disk}: \${v.price.toFixed(2)} EUR</div>
        \`).join('')}
      </td>
      <td style="padding: 10px; border-bottom: 1px solid #ddd;">
        <a href="\${server.url}" style="background: #0066cc; color: white; padding: 5px 10px; text-decoration: none; border-radius: 3px;">Commander</a>
      </td>
    </tr>
  \`).join('');

  return \\`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background: #0066cc; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th { background: #f5f5f5; padding: 10px; text-align: left; }
        .footer { margin-top: 20px; padding: 10px; background: #f9f9f9; text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Nouvelles offres OVH détectées!</h1>
      </div>
      <div class="content">
        <p>Bonjour,</p>
        <p>Le scan automatique a détecté <strong>\${servers.length} nouvelle(s) offre(s)</strong> correspondant à vos critères:</p>
        <table>
          <thead>
            <tr>
              <th>Serveur</th>
              <th>Datacenter</th>
              <th>CPU</th>
              <th>Variantes & Prix</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            \${rows}
          </tbody>
        </table>
        <p>Connectez-vous à l'application ScanOVH pour plus de détails.</p>
      </div>
      <div class="footer">
        <p>Cet email a été envoyé automatiquement par ScanOVH</p>
      </div>
    </body>
    </html>
  \`;
}

module.exports = {
  initializeMailer,
  sendNewDealsNotification,
};

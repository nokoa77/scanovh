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

function getDiffBadge(diff, inverse = false) {
  if (diff === null || diff === undefined || isNaN(diff)) {
    return '<span style="color: #999;">-</span>';
  }
  const abs = Math.abs(diff);
  if (abs < 0.1) {
    return '<span style="color: #999;">±0%</span>';
  }
  const isAdvantageous = inverse ? diff < 0 : diff > 0;
  const color = isAdvantageous ? '#28a745' : '#dc3545';
  const arrow = isAdvantageous ? '▼' : '▲';
  const sign = diff > 0 ? '+' : '';
  return '<span style="color: ' + color + '; font-weight: bold;">' + arrow + ' ' + sign + diff.toFixed(1) + '%</span>';
}

async function sendNewDealsNotification(newServers, reference) {
  if (!transporter || process.env.ENABLE_EMAIL_NOTIFICATIONS !== 'true') {
    return;
  }

  const to = process.env.NOTIFICATION_EMAIL;
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  if (!to) {
    console.log('Aucune adresse de notification configurée');
    return;
  }

  const html = generateEmailTemplate(newServers, reference);

  try {
    await transporter.sendMail({
      from,
      to,
      subject: 'ScanOVH: ' + newServers.length + ' nouvelle(s) offre(s) OVH disponible(s)!',
      html,
    });
    console.log('Email de notification envoyé pour ' + newServers.length + ' nouvelle(s) offre(s)');
  } catch (error) {
    console.error('Erreur lors de l\'envoi de l\'email:', error.message);
  }
}

function generateEmailTemplate(servers, reference) {
  const ref = reference || {
    price: 42.76,
    ram: 32,
    diskTotal: 1024,
    cpuSpeed: 4.5,
  };

  const rows = servers.map(server => {
    const variantRows = server.variants.map(v => {
      const priceDiff = v.price !== null ? ((v.price - ref.price) / ref.price) * 100 : null;
      const ramDiff = v.ram !== null ? ((v.ram - ref.ram) / ref.ram) * 100 : null;
      const diskDiff = v.diskTotal !== null ? ((v.diskTotal - ref.diskTotal) / ref.diskTotal) * 100 : null;
      
      return '          <tr>' +
        '            <td style="padding: 5px; border-bottom: 1px solid #eee;">' + (v.ram || 'N/A') + ' / ' + (v.disk || 'N/A') + '</td>' +
        '            <td style="padding: 5px; border-bottom: 1px solid #eee;">' + v.price.toFixed(2) + ' € TTC</td>' +
        '            <td style="padding: 5px; border-bottom: 1px solid #eee;">' + getDiffBadge(priceDiff, true) + '</td>' +
        '            <td style="padding: 5px; border-bottom: 1px solid #eee;">' + getDiffBadge(ramDiff, false) + '</td>' +
        '            <td style="padding: 5px; border-bottom: 1px solid #eee;">' + getDiffBadge(diskDiff, false) + '</td>' +
        '          </tr>';
    }).join('\n');

    return '        <tr>' +
      '          <td style="padding: 10px; border-bottom: 1px solid #ddd;"><strong>' + server.name + '</strong></td>' +
      '          <td style="padding: 10px; border-bottom: 1px solid #ddd;">' + (server.datacenter || 'N/A') + '</td>' +
      '          <td style="padding: 10px; border-bottom: 1px solid #ddd;">' + server.cores + 'c/' + server.threads + 't</td>' +
      '          <td style="padding: 10px; border-bottom: 1px solid #ddd;">' +
      '            <table style="width: 100%; border-collapse: collapse;">' +
      '              <thead>' +
      '                <tr style="background: #f5f5f5;">' +
      '                  <th style="padding: 5px; text-align: left;">RAM / Disk</th>' +
      '                  <th style="padding: 5px; text-align: left;">Prix</th>' +
      '                  <th style="padding: 5px; text-align: left;">Δ Prix</th>' +
      '                  <th style="padding: 5px; text-align: left;">Δ RAM</th>' +
      '                  <th style="padding: 5px; text-align: left;">Δ Disk</th>' +
      '                </tr>' +
      '              </thead>' +
      '              <tbody>' + variantRows + '</tbody>' +
      '            </table>' +
      '          </td>' +
      '          <td style="padding: 10px; border-bottom: 1px solid #ddd;">' +
      '            <a href="' + server.url + '" style="background: #0066cc; color: white; padding: 5px 10px; text-decoration: none; border-radius: 3px;">Commander</a>' +
      '          </td>' +
      '        </tr>';
  }).join('\n');

  return '<!DOCTYPE html>\n' +
    '<html>\n' +
    '<head>\n' +
    '  <meta charset="utf-8">\n' +
    '  <style>\n' +
    '    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }\n' +
    '    .header { background: #0066cc; color: white; padding: 20px; text-align: center; }\n' +
    '    .content { padding: 20px; }\n' +
    '    table { width: 100%; border-collapse: collapse; margin-top: 20px; }\n' +
    '    th { background: #f5f5f5; padding: 10px; text-align: left; }\n' +
    '    .footer { margin-top: 20px; padding: 10px; background: #f9f9f9; text-align: center; font-size: 12px; color: #666; }\n' +
    '    .legend { background: #f9f9f9; padding: 10px; border-radius: 5px; margin: 10px 0; font-size: 12px; }\n' +
    '  </style>\n' +
    '</head>\n' +
    '<body>\n' +
    '  <div class="header">\n' +
    '    <h1>Nouvelles offres OVH détectées!</h1>\n' +
    '  </div>\n' +
    '  <div class="content">\n' +
    '    <p>Bonjour,</p>\n' +
    '    <p>Le scan automatique a détecté <strong>' + servers.length + ' nouvelle(s) offre(s)</strong> correspondant à vos critères:</p>\n' +
    '    <div class="legend">\n' +
    '      <strong>Légende des écarts:</strong> ' +
    '<span style="color: #28a745; font-weight: bold;">▼ vert</span> = avantageux, ' +
    '<span style="color: #dc3545; font-weight: bold;">▲ rouge</span> = désavantageux, ' +
    '<span style="color: #999;">± gris</span> = équivalent (±0.1%)\n' +
    '      <br>Référence: ' + ref.price.toFixed(2) + ' € TTC | ' + ref.ram + ' Go RAM | ' + ref.diskTotal + ' Go disk | ' + ref.cpuSpeed + ' GHz\n' +
    '    </div>\n' +
    '    <table>\n' +
    '      <thead>\n' +
    '        <tr>\n' +
    '          <th>Serveur</th>\n' +
    '          <th>Datacenter</th>\n' +
    '          <th>CPU</th>\n' +
    '          <th>Variantes, Prix & Écarts</th>\n' +
    '          <th>Action</th>\n' +
    '        </tr>\n' +
    '      </thead>\n' +
    '      <tbody>\n' + rows + '\n' +
    '      </tbody>\n' +
    '    </table>\n' +
    '    <p>Connectez-vous à l\'application ScanOVH pour plus de détails.</p>\n' +
    '  </div>\n' +
    '  <div class="footer">\n' +
    '    <p>Cet email a été envoyé automatiquement par ScanOVH</p>\n' +
    '  </div>\n' +
    '</body>\n' +
    '</html>';
}

module.exports = {
  initializeMailer,
  sendNewDealsNotification,
};

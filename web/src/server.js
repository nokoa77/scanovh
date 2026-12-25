require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const path = require('path');

const config = require('./config');
const scanner = require('./scanner');
const mailer = require('./mailer');

const app = express();
const PORT = process.env.PORT || 4001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

config.initializeConfig().then(() => {
  console.log('Configuration initialisée');
});

mailer.initializeMailer();

const state = {
  servers: [],
  lastScan: null,
  isScanning: false,
  knownServerIds: new Set(),
};

async function performScan() {
  if (state.isScanning) {
    console.log('Scan déjà en cours, ignoré');
    return;
  }

  state.isScanning = true;
  console.log('Début d\'un nouveau scan...');

  try {
    const allServers = await scanner.scanDedicatedServers();
    const filters = await config.getFilterConfig();
    const filteredServers = scanner.filterServers(allServers, filters);

    const newServers = filteredServers.filter(s => !state.knownServerIds.has(s.id));

    state.servers = filteredServers;
    state.lastScan = new Date().toISOString();
    filteredServers.forEach(s => state.knownServerIds.add(s.id));

    await config.saveServersCache(filteredServers);

    if (newServers.length > 0) {
      console.log(\`\${newServers.length} nouvelle(s) offre(s) détectée(s)\`);
      await mailer.sendNewDealsNotification(newServers);
    }

    console.log(\`Scan terminé: \${filteredServers.length} serveur(s) correspondant aux critères\`);
  } catch (error) {
    console.error('Erreur lors du scan:', error);
  } finally {
    state.isScanning = false;
  }
}

function scheduleScans() {
  const startHour = parseInt(process.env.SCAN_START_HOUR) || 9;
  const intervalHours = parseInt(process.env.SCAN_INTERVAL_HOURS) || 3;

  const cronExpression = \`0 \${startHour}/\${intervalHours}-18 * * *\`;

  cron.schedule(cronExpression, async () => {
    console.log('Scan planifié déclenché');
    await performScan();
  });

  console.log(\`Scans planifiés: \${cronExpression}\`);
  setTimeout(() => performScan(), 5000);
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/servers', async (req, res) => {
  try {
    const cache = await config.getServersCache();
    res.json({
      servers: state.servers.length > 0 ? state.servers : cache.servers,
      lastScan: state.lastScan || cache.lastScan,
      total: state.servers.length || cache.servers.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scan', async (req, res) => {
  if (state.isScanning) {
    return res.status(429).json({ error: 'Scan déjà en cours' });
  }

  res.json({ message: 'Scan démarré', status: 'processing' });
  performScan();
});

app.get('/api/config/reference', async (req, res) => {
  const reference = await config.getReferenceConfig();
  res.json(reference);
});

app.put('/api/config/reference', async (req, res) => {
  try {
    await config.saveReferenceConfig(req.body);
    res.json({ message: 'Configuration mise à jour', config: req.body });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/config/filters', async (req, res) => {
  const filters = await config.getFilterConfig();
  res.json(filters);
});

app.put('/api/config/filters', async (req, res) => {
  try {
    await config.saveFilterConfig(req.body);
    res.json({ message: 'Filtres mis à jour', filters: req.body });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/status', (req, res) => {
  res.json({
    isScanning: state.isScanning,
    lastScan: state.lastScan,
    serversCount: state.servers.length,
    continuousScan: true,
    emailNotifications: process.env.ENABLE_EMAIL_NOTIFICATIONS === 'true',
  });
});

app.get('*', (req, res) => {
  res.send(\`<!DOCTYPE html>
<html>
<head>
  <title>ScanOVH</title>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; }
    .container { max-width: 1200px; margin: 0 auto; }
    .header { background: white; padding: 30px; border-radius: 12px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
    h1 { color: #333; }
    .badge { background: #0066cc; color: white; padding: 5px 15px; border-radius: 20px; font-size: 14px; margin-left: 10px; }
    .card { background: white; padding: 25px; border-radius: 12px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
    button { background: #0066cc; color: white; border: none; padding: 12px 24px; border-radius: 6px; cursor: pointer; font-size: 16px; }
    button:hover { background: #0052a3; }
    button:disabled { background: #ccc; cursor: not-allowed; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; }
    td { padding: 12px; border-bottom: 1px solid #eee; }
    .status-available { color: #28a745; font-weight: bold; }
    .status-callback { color: #ffc107; }
    .price { background: #e7f3ff; padding: 3px 8px; border-radius: 4px; font-weight: bold; }
    .loading { text-align: center; padding: 40px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ScanOVH <span class="badge">v1.0</span></h1>
      <p style="color: #666; margin-top: 10px;">Monitoring des serveurs dedicated OVHcloud</p>
      <button onclick="launchScan()" id="scanBtn" style="margin-top: 15px;">Lancer un scan</button>
      <span id="status" style="margin-left: 15px; color: #666;"></span>
    </div>

    <div class="card">
      <h2>Serveurs disponibles</h2>
      <div id="servers">
        <div class="loading">Chargement...</div>
      </div>
    </div>
  </div>

  <script>
    async function loadServers() {
      try {
        const res = await fetch('/api/servers');
        const data = await res.json();
        displayServers(data.servers);
        document.getElementById('status').textContent = 'Dernier scan: ' + (data.lastScan ? new Date(data.lastScan).toLocaleString('fr-FR') : 'Jamais');
      } catch (e) {
        document.getElementById('servers').innerHTML = '<div class="loading">Erreur de chargement</div>';
      }
    }

    function displayServers(servers) {
      if (!servers || servers.length === 0) {
        document.getElementById('servers').innerHTML = '<div class="loading">Aucun serveur disponible</div>';
        return;
      }

      let html = '<table><thead><tr><th>Serveur</th><th>Datacenter</th><th>CPU</th><th>Coeurs</th><th>Variantes & Prix</th><th>Statut</th><th>Action</th></tr></thead><tbody>';

      servers.forEach(s => {
        const variants = s.variants.map(v => 
          '<div>' + v.ram + ' / ' + v.disk + ': <span class="price">' + v.price.toFixed(2) + ' EUR</span></div>'
        ).join('');

        html += '<tr>' +
          '<td><strong>' + s.name + '</strong></td>' +
          '<td>' + (s.datacenter || 'N/A') + '</td>' +
          '<td>' + (s.cpu || 'N/A') + '</td>' +
          '<td>' + s.cores + 'c/' + s.threads + 't</td>' +
          '<td>' + variants + '</td>' +
          '<td class="status-' + s.status + '">' + (s.status === 'available' ? 'Disponible' : 'Rappel') + '</td>' +
          '<td><a href="' + s.url + '" target="_blank" style="color: #0066cc; text-decoration: none;">Commander</a></td>' +
          '</tr>';
      });

      html += '</tbody></table>';
      document.getElementById('servers').innerHTML = html;
    }

    async function launchScan() {
      const btn = document.getElementById('scanBtn');
      btn.disabled = true;
      btn.textContent = 'Scan en cours...';

      try {
        await fetch('/api/scan', { method: 'POST' });
        setTimeout(loadServers, 3000);
      } catch (e) {
        alert('Erreur lors du scan');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Lancer un scan';
      }
    }

    loadServers();
    setInterval(loadServers, 30000);
  </script>
</body>
</html>\`);
});

app.listen(PORT, () => {
  console.log(\`ScanOVH serveur demarre sur le port \${PORT}\`);
  console.log(\`URL: http://localhost:\${PORT}\`);
  scheduleScans();
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
});

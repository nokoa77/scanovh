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
  console.log('Configuration initialisÃ©e');
});

mailer.initializeMailer();

const state = {
  servers: [],
  lastScan: null,
  isScanning: false,
  knownServerIds: new Set(),
};

/**
 * Effectue un scan complet avec enrichment des Ã©carts
 */
async function performScan() {
  if (state.isScanning) {
    console.log('Scan dÃ©jÃ  en cours, ignorÃ©');
    return;
  }

  state.isScanning = true;
  console.log('DÃ©but d\'un nouveau scan...');

  try {
    const allServers = await scanner.scanDedicatedServers();
    const filters = await config.getFilterConfig();
    const reference = await config.getReferenceConfig();

    // Filtrer puis enrichir avec les calculs d'Ã©carts
    const filteredServers = scanner.filterServers(allServers, filters);
    const enrichedServers = scanner.enrichWithDiffs(filteredServers, reference);

    // DÃ©tecter les nouvelles offres
    const newServers = enrichedServers.filter(s => !state.knownServerIds.has(s.id));

    // Mettre Ã  jour l'Ã©tat
    state.servers = enrichedServers;
    state.lastScan = new Date().toISOString();
    enrichedServers.forEach(s => state.knownServerIds.add(s.id));

    // Sauvegarder le cache
    await config.saveServersCache(enrichedServers);

    // Envoyer une notification si de nouvelles offres
    if (newServers.length > 0) {
      console.log(`${newServers.length} nouvelle(s) offre(s) dÃ©tectÃ©e(s)`);
      await mailer.sendNewDealsNotification(newServers);
    }

    console.log(`Scan terminÃ©: ${enrichedServers.length} serveur(s) correspondant aux critÃ¨res`);
  } catch (error) {
    console.error('Erreur lors du scan:', error);
  } finally {
    state.isScanning = false;
  }
}

function scheduleScans() {
  const startHour = parseInt(process.env.SCAN_START_HOUR) || 9;
  const intervalHours = parseInt(process.env.SCAN_INTERVAL_HOURS) || 3;

  const cronExpression = `0 ${startHour}/${intervalHours}-18 * * *`;

  cron.schedule(cronExpression, async () => {
    console.log('Scan planifiÃ© dÃ©clenchÃ©');
    await performScan();
  });

  console.log(`Scans planifiÃ©s: ${cronExpression}`);
  setTimeout(() => performScan(), 5000);
}

// === Routes API ===

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/servers', async (req, res) => {
  try {
    const cache = await config.getServersCache();
    const reference = await config.getReferenceConfig();
    res.json({
      servers: state.servers.length > 0 ? state.servers : cache.servers,
      lastScan: state.lastScan || cache.lastScan,
      total: state.servers.length || cache.servers.length,
      reference,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/scan', async (req, res) => {
  if (state.isScanning) {
    return res.status(429).json({ error: 'Scan dÃ©jÃ  en cours' });
  }

  res.json({ message: 'Scan dÃ©marrÃ©', status: 'processing' });
  performScan();
});

app.get('/api/config/reference', async (req, res) => {
  const reference = await config.getReferenceConfig();
  res.json(reference);
});

app.put('/api/config/reference', async (req, res) => {
  try {
    await config.saveReferenceConfig(req.body);
    res.json({ message: 'Configuration mise Ã  jour', config: req.body });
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
    res.json({ message: 'Filtres mis Ã  jour', filters: req.body });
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

// Interface web (HTML inline)
app.get('*', (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
  <title>ScanOVH</title>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; }
    .container { max-width: 1400px; margin: 0 auto; }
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
    .diff-good { background: #d4edda; color: #155724; padding: 3px 8px; border-radius: 4px; font-weight: bold; }
    .diff-bad { background: #f8d7da; color: #721c24; padding: 3px 8px; border-radius: 4px; font-weight: bold; }
    .diff-neutral { background: #e2e3e5; color: #383d41; padding: 3px 8px; border-radius: 4px; }
    .price { background: #e7f3ff; padding: 3px 8px; border-radius: 4px; font-weight: bold; }
    .loading { text-align: center; padding: 40px; color: #666; }
    .variant-box { border: 1px solid #ddd; border-radius: 6px; padding: 8px; margin: 4px 0; background: #fafafa; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ScanOVH <span class="badge">v1.1 TTC</span></h1>
      <p style="color: #666; margin-top: 10px;">Monitoring des serveurs dedicated OVHcloud Â· Prix TTC (TVA 20%)</p>
      <button onclick="launchScan()" id="scanBtn" style="margin-top: 15px;">Lancer un scan</button>
      <span id="status" style="margin-left: 15px; color: #666;"></span>
    </div>

    <div class="card" id="referenceInfo"></div>

    <div class="card">
      <h2>Serveurs disponibles</h2>
      <div id="servers">
        <div class="loading">Chargement...</div>
      </div>
    </div>
  </div>

  <script>
    let referenceData = null;

    async function loadServers() {
      try {
        const res = await fetch('/api/servers');
        const data = await res.json();
        referenceData = data.reference;
        displayReference(data.reference);
        displayServers(data.servers);
        document.getElementById('status').textContent = 'Dernier scan: ' + (data.lastScan ? new Date(data.lastScan).toLocaleString('fr-FR') : 'Jamais');
      } catch (e) {
        document.getElementById('servers').innerHTML = '<div class="loading">Erreur de chargement</div>';
      }
    }

    function displayReference(ref) {
      document.getElementById('referenceInfo').innerHTML =
        '<strong>RÃ©fÃ©rence :</strong> ' + ref.cores + 'c/' + ref.threads + 't Â· ' + ref.ram + ' RAM Â· ' + ref.disk + ' Â· ' + ref.cpu + ' Â· <strong>' + ref.price.toFixed(2) + ' â¬ TTC/mois</strong>';
    }

    function diffBadge(value, inverse) {
      if (Math.abs(value) < 0.1) {
        return '<span class="diff-neutral">0.0%</span>';
      }
      const isPositive = value > 0;
      const isGood = inverse ? !isPositive : isPositive;
      const cls = isGood ? 'diff-good' : 'diff-bad';
      const sign = value > 0 ? '+' : '';
      const arrow = isGood ? 'â¼' : 'â²';
      return '<span class="' + cls + '">' + arrow + ' ' + sign + value.toFixed(1) + '%</span>';
    }

    function displayServers(servers) {
      if (!servers || servers.length === 0) {
        document.getElementById('servers').innerHTML = '<div class="loading">Aucun serveur disponible</div>';
        return;
      }

      let html = '<table><thead><tr><th>Serveur</th><th>Datacenter</th><th>CPU</th><th>CÅurs</th><th>Variantes (Ã©carts)</th><th>Statut</th><th>Action</th></tr></thead><tbody>';

      servers.forEach(s => {
        const variantsHtml = s.variants.map(v => {
          const d = v.diffs || {};
          return '<div class="variant-box">' +
            '<div>' + v.ram + ' / ' + v.disk + ': <span class="price">' + v.price.toFixed(2) + ' â¬ TTC</span></div>' +
            '<div style="margin-top:4px">' +
              diffBadge(d.price || 0, true) + ' ' +
              diffBadge(d.ram || 0, false) + ' ' +
              diffBadge(d.disk || 0, false) + ' ' +
              diffBadge(d.speed || 0, false) +
            '</div>' +
          '</div>';
        }).join('');

        html += '<tr>' +
          '<td><strong>' + s.name + '</strong></td>' +
          '<td>' + (s.datacenter || 'N/A') + '</td>' +
          '<td>' + (s.cpu || 'N/A') + (s.cpuSpeed ? '<br><small>' + s.cpuSpeed + ' GHz</small>' : '') + '</td>' +
          '<td>' + s.cores + 'c/' + s.threads + 't</td>' +
          '<td>' + variantsHtml + '</td>' +
          '<td>' + (s.status === 'available' ? 'â Disponible' : 'â° Rappel') + '</td>' +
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
</html>`);
});

app.listen(PORT, () => {
  console.log(`ScanOVH serveur dÃ©marrÃ© sur le port ${PORT}`);
  console.log(`URL: http://localhost:${PORT}`);
  scheduleScans();
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
});

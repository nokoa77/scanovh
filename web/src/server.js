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
  console.log('Configuration initialisee');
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
    console.log('Scan deja en cours, ignore');
    return;
  }

  state.isScanning = true;
  console.log("Debut d'un nouveau scan...");

  try {
    const allServers = await scanner.scanDedicatedServers();
    const filters = await config.getFilterConfig();
    const reference = await config.getReferenceConfig();

    const filteredServers = scanner.filterServers(allServers, filters);
    const enrichedServers = scanner.enrichWithDiffs(filteredServers, reference);

    const newServers = enrichedServers.filter(s => !state.knownServerIds.has(s.id));

    state.servers = enrichedServers;
    state.lastScan = new Date().toISOString();
    enrichedServers.forEach(s => state.knownServerIds.add(s.id));

    await config.saveServersCache(enrichedServers);

    if (newServers.length > 0) {
      console.log(newServers.length + ' nouvelle(s) offre(s) detectee(s)');
      await mailer.sendNewDealsNotification(newServers, reference);
    }

    console.log('Scan termine: ' + enrichedServers.length + ' serveur(s) correspondant aux criteres');
  } catch (error) {
    console.error('Erreur lors du scan:', error.message);
  } finally {
    state.isScanning = false;
  }
}

function scheduleScans() {
  const startHour = parseInt(process.env.SCAN_START_HOUR) || 9;
  const intervalHours = parseInt(process.env.SCAN_INTERVAL_HOURS) || 3;

  const cronExpression = '0 ' + startHour + '/' + intervalHours + '-18 * * *';

  cron.schedule(cronExpression, async () => {
    console.log('Scan planifie declenche');
    await performScan();
  });

  console.log('Scans planifies: ' + cronExpression);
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
    return res.status(429).json({ error: 'Scan deja en cours' });
  }

  res.json({ message: 'Scan demarre', status: 'processing' });
  performScan();
});

app.get('/api/config/reference', async (req, res) => {
  const reference = await config.getReferenceConfig();
  res.json(reference);
});

app.put('/api/config/reference', async (req, res) => {
  try {
    await config.saveReferenceConfig(req.body);
    res.json({ message: 'Configuration mise a jour', config: req.body });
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
    res.json({ message: 'Filtres mis a jour', filters: req.body });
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

// Interface web (HTML inline) - utilise des entites HTML pour eviter les problemes d'encodage
app.get('*', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send('<!DOCTYPE html>\n' +
'<html lang="fr">\n' +
'<head>\n' +
'  <meta charset="utf-8">\n' +
'  <title>ScanOVH</title>\n' +
'  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
'  <style>\n' +
'    * { margin: 0; padding: 0; box-sizing: border-box; }\n' +
'    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; padding: 20px; }\n' +
'    .container { max-width: 1400px; margin: 0 auto; }\n' +
'    .header { background: white; padding: 30px; border-radius: 12px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }\n' +
'    h1 { color: #333; }\n' +
'    .badge { background: #0066cc; color: white; padding: 5px 15px; border-radius: 20px; font-size: 14px; margin-left: 10px; }\n' +
'    .card { background: white; padding: 25px; border-radius: 12px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }\n' +
'    button { background: #0066cc; color: white; border: none; padding: 12px 24px; border-radius: 6px; cursor: pointer; font-size: 16px; }\n' +
'    button:hover { background: #0052a3; }\n' +
'    button:disabled { background: #ccc; cursor: not-allowed; }\n' +
'    table { width: 100%; border-collapse: collapse; margin-top: 20px; }\n' +
'    th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; }\n' +
'    td { padding: 12px; border-bottom: 1px solid #eee; }\n' +
'    .diff-good { background: #d4edda; color: #155724; padding: 3px 8px; border-radius: 4px; font-weight: bold; }\n' +
'    .diff-bad { background: #f8d7da; color: #721c24; padding: 3px 8px; border-radius: 4px; font-weight: bold; }\n' +
'    .diff-neutral { background: #e2e3e5; color: #383d41; padding: 3px 8px; border-radius: 4px; }\n' +
'    .price { background: #e7f3ff; padding: 3px 8px; border-radius: 4px; font-weight: bold; }\n' +
'    .loading { text-align: center; padding: 40px; color: #666; }\n' +
'    .variant-box { border: 1px solid #ddd; border-radius: 6px; padding: 8px; margin: 4px 0; background: #fafafa; }\n' +
'    .legend { background: #f9f9f9; padding: 10px; border-radius: 6px; margin-bottom: 15px; font-size: 13px; }\n' +
'  </style>\n' +
'</head>\n' +
'<body>\n' +
'  <div class="container">\n' +
'    <div class="header">\n' +
'      <h1>ScanOVH <span class="badge">v1.2</span></h1>\n' +
'      <p style="color: #666; margin-top: 10px;">Monitoring des serveurs eco dedicated OVHcloud &middot; Prix TTC (TVA 20%)</p>\n' +
'      <button onclick="launchScan()" id="scanBtn" style="margin-top: 15px;">Lancer un scan</button>\n' +
'      <span id="status" style="margin-left: 15px; color: #666;"></span>\n' +
'    </div>\n' +
'\n' +
'    <div class="card" id="referenceInfo"></div>\n' +
'\n' +
'    <div class="card">\n' +
'      <h2>Serveurs disponibles</h2>\n' +
'      <div class="legend">\n' +
'        <strong>Legende:</strong> ' +
'        <span class="diff-good">&#9660; vert</span> = avantageux, ' +
'        <span class="diff-bad">&#9650; rouge</span> = desavantageux, ' +
'        <span class="diff-neutral">0.0%</span> = equivalent (&#177;0.1%)\n' +
'      </div>\n' +
'      <div id="servers">\n' +
'        <div class="loading">Chargement...</div>\n' +
'      </div>\n' +
'    </div>\n' +
'  </div>\n' +
'\n' +
'  <script>\n' +
'    async function loadServers() {\n' +
'      try {\n' +
'        const res = await fetch("/api/servers");\n' +
'        const data = await res.json();\n' +
'        displayReference(data.reference);\n' +
'        displayServers(data.servers);\n' +
'        document.getElementById("status").textContent = "Dernier scan: " + (data.lastScan ? new Date(data.lastScan).toLocaleString("fr-FR") : "Jamais");\n' +
'      } catch (e) {\n' +
'        document.getElementById("servers").innerHTML = "<div class=\'loading\'>Erreur de chargement</div>";\n' +
'      }\n' +
'    }\n' +
'\n' +
'    function displayReference(ref) {\n' +
'      document.getElementById("referenceInfo").innerHTML =\n' +
'        "<strong>Reference :</strong> " + ref.cores + "c/" + ref.threads + "t &middot; " + ref.ram + " RAM &middot; " + ref.disk + " &middot; " + ref.cpu + " &middot; <strong>" + ref.price.toFixed(2) + " &euro; TTC/mois</strong>";\n' +
'    }\n' +
'\n' +
'    function diffBadge(value, inverse) {\n' +
'      if (value === null || value === undefined || isNaN(value)) {\n' +
'        return \'<span class="diff-neutral">-</span>\';\n' +
'      }\n' +
'      if (Math.abs(value) < 0.1) {\n' +
'        return \'<span class="diff-neutral">0.0%</span>\';\n' +
'      }\n' +
'      const isPositive = value > 0;\n' +
'      const isGood = inverse ? !isPositive : isPositive;\n' +
'      const cls = isGood ? "diff-good" : "diff-bad";\n' +
'      const sign = value > 0 ? "+" : "";\n' +
'      const arrow = isGood ? "&#9660;" : "&#9650;";\n' +
'      return \'<span class="\' + cls + \'">\' + arrow + " " + sign + value.toFixed(1) + "%</span>";\n' +
'    }\n' +
'\n' +
'    function displayServers(servers) {\n' +
'      if (!servers || servers.length === 0) {\n' +
'        document.getElementById("servers").innerHTML = "<div class=\'loading\'>Aucun serveur correspondant aux criteres</div>";\n' +
'        return;\n' +
'      }\n' +
'\n' +
'      let html = "<table><thead><tr><th>Serveur</th><th>Datacenter</th><th>CPU</th><th>c/t</th><th>Variantes (ecarts vs reference)</th><th>Statut</th><th>Action</th></tr></thead><tbody>";\n' +
'\n' +
'      servers.forEach(s => {\n' +
'        const variantsHtml = s.variants.map(v => {\n' +
'          const d = v.diffs || {};\n' +
'          return \'<div class="variant-box">\' +\n' +
'            "<div>" + v.ram + " / " + v.disk + ': <span class="price">\' + v.price.toFixed(2) + " &euro; TTC</span></div>" +\n' +
'            \'<div style="margin-top:4px">\' +\n' +
'              diffBadge(d.price, true) + " " +\n' +
'              diffBadge(d.ram, false) + " " +\n' +
'              diffBadge(d.disk, false) + " " +\n' +
'              diffBadge(d.speed, false) +\n' +
'            "</div>" +\n' +
'          "</div>";\n' +
'        }).join("");\n' +
'\n' +
'        const statusBadge = s.status === "available"\n' +
'          ? \'<span class="diff-good">Disponible</span>\'\n' +
'          : s.status === "callback"\n' +
'            ? \'<span class="diff-neutral">Rappel</span>\'\n' +
'            : \'<span class="diff-bad">Indisponible</span>\';\n' +
'\n' +
'        html += "<tr>" +\n' +
'          "<td><strong>" + s.name + "</strong></td>" +\n' +
'          "<td>" + (s.datacenter || "N/A") + "</td>" +\n' +
'          "<td>" + (s.cpu || "N/A") + (s.cpuSpeed ? "<br><small>" + s.cpuSpeed + " GHz</small>" : "") + "</td>" +\n' +
'          "<td>" + s.cores + "c/" + s.threads + "t</td>" +\n' +
'          "<td>" + variantsHtml + "</td>" +\n' +
'          "<td>" + statusBadge + "</td>" +\n' +
'          \'<td><a href="\' + s.url + \'" target="_blank" style="color: #0066cc; text-decoration: none;">Commander</a></td>\' +\n' +
'          "</tr>";\n' +
'      });\n' +
'\n' +
'      html += "</tbody></table>";\n' +
'      document.getElementById("servers").innerHTML = html;\n' +
'    }\n' +
'\n' +
'    async function launchScan() {\n' +
'      const btn = document.getElementById("scanBtn");\n' +
'      btn.disabled = true;\n' +
'      btn.textContent = "Scan en cours...";\n' +
'      document.getElementById("status").textContent = "Scan en cours, patientez...";\n' +
'\n' +
'      try {\n' +
'        await fetch("/api/scan", { method: "POST" });\n' +
'        // Polling pour voir le resultat\n' +
'        let attempts = 0;\n' +
'        const poll = setInterval(async () => {\n' +
'          attempts++;\n' +
'          const res = await fetch("/api/status");\n' +
'          const status = await res.json();\n' +
'          if (!status.isScanning || attempts > 30) {\n' +
'            clearInterval(poll);\n' +
'            loadServers();\n' +
'            btn.disabled = false;\n' +
'            btn.textContent = "Lancer un scan";\n' +
'          }\n' +
'        }, 2000);\n' +
'      } catch (e) {\n' +
'        alert("Erreur lors du scan");\n' +
'        btn.disabled = false;\n' +
'        btn.textContent = "Lancer un scan";\n' +
'      }\n' +
'    }\n' +
'\n' +
'    loadServers();\n' +
'    setInterval(loadServers, 30000);\n' +
'  </script>\n' +
'</body>\n' +
'</html>');
});

app.listen(PORT, () => {
  console.log('ScanOVH serveur demarre sur le port ' + PORT);
  console.log('URL: http://localhost:' + PORT);
  scheduleScans();
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
});

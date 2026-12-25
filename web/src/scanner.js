const axios = require('axios');
const cheerio = require('cheerio');

const OVH_BASE_URL = process.env.OVH_BASE_URL || 'https://eco.ovhcloud.com';
const FRENCH_DATACENTERS = ['Gravelines', 'Strasbourg', 'Roubaix'];
const VAT_RATE = 1.20; // TVA 20%

// ===== FONCTIONS DE PARSING =====

function parseRAM(ramStr) {
  if (!ramStr) return 0;
  const match = ramStr.match(/(\d+)\s*(Go|GB)/i);
  return match ? parseInt(match[1]) : 0;
}

function parseDiskTotal(diskStr) {
  if (!diskStr) return 0;
  // Format "2 x 450 GB" ou "2x512 Go"
  const multiMatch = diskStr.match(/(\d+)\s*x\s*(\d+)\s*(Go|GB|TB)/i);
  if (multiMatch) {
    const count = parseInt(multiMatch[1]);
    const size = parseInt(multiMatch[2]);
    const unit = multiMatch[3].toUpperCase();
    const totalGB = count * size * (unit === 'TB' ? 1024 : 1);
    return totalGB;
  }
  const simpleMatch = diskStr.match(/(\d+)\s*(Go|GB|TB)/i);
  if (simpleMatch) {
    const size = parseInt(simpleMatch[1]);
    const unit = simpleMatch[2].toUpperCase();
    return unit === 'TB' ? size * 1024 : size;
  }
  return 0;
}

function parseCpuSpeed(cpuStr) {
  if (!cpuStr) return 0;
  // Format "3.8 GHz / 4.2 GHz" -> prendre la vitesse max
  const matches = cpuStr.match(/([\d.]+)\s*GHz/gi);
  if (matches && matches.length > 0) {
    const speeds = matches.map(m => parseFloat(m.match(/([\d.]+)/)[1]));
    return Math.max(...speeds);
  }
  return 0;
}

function parseCoresThreads(text) {
  // Format "4 c / 8 t" ou "8c/16t"
  const match = text.match(/(\d+)\s*c?\s*\/\s*(\d+)\s*t?/i);
  if (match) {
    return { cores: parseInt(match[1]), threads: parseInt(match[2]) };
  }
  return { cores: 0, threads: 0 };
}

function calculatePercentDiff(current, reference) {
  if (!reference || reference === 0) return 0;
  return ((current - reference) / reference) * 100;
}

function htToTtc(htPrice) {
  return Math.round(htPrice * VAT_RATE * 100) / 100;
}

/**
 * Scanne la page des serveurs eco dedicated OVHcloud
 * La page est a https://eco.ovhcloud.com/ (racine)
 */
async function scanDedicatedServers() {
  const servers = [];

  try {
    console.log('Debut du scan des serveurs eco dedicated OVH...');

    const response = await axios.get(OVH_BASE_URL + '/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      timeout: 30000,
    });

    const $ = cheerio.load(response.data);
    const pageText = $.root().text();

    // La page liste les serveurs dans des blocs. On cherche les noms de serveurs
    // suivi de leurs specs. Structure observee : blocs avec "CPU", "Memory", "Storage"
    
    // Approche : diviser le texte en sections par nom de serveur
    // Les serveurs ont des noms comme KS-5, SYS-3, etc.
    const serverNameRegex = /\b(KS-\d+|SYS-\d+|RG-\d+|SD-\d+)\b/g;
    const names = [];
    let match;
    while ((match = serverNameRegex.exec(pageText)) !== null) {
      if (!names.includes(match[1])) {
        names.push(match[1]);
      }
    }

    console.log(names.length + ' serveurs detectes: ' + names.join(', '));

    // Pour chaque serveur, extraire ses details depuis le HTML
    for (const name of names) {
      try {
        const server = parseServerFromPage($, name, pageText);
        if (server) {
          servers.push(server);
        }
      } catch (e) {
        console.error('Erreur parsing ' + name + ':', e.message);
      }
    }

    return servers;
  } catch (error) {
    console.error('Erreur lors du scan:', error.message);
    throw error;
  }
}

function parseServerFromPage($, name, pageText) {
  // Extraire le bloc de texte pour ce serveur
  // On cherche le nom puis on prend le texte jusqu'au serveur suivant
  const allNames = pageText.match(/\b(KS-\d+|SYS-\d+|RG-\d+|SD-\d+)\b/g) || [];
  const uniqueNames = [...new Set(allNames)];
  const nameIndex = uniqueNames.indexOf(name);
  const nextName = uniqueNames[nameIndex + 1];
  
  let blockText = pageText;
  const namePos = pageText.indexOf(name);
  if (namePos >= 0) {
    blockText = pageText.substring(namePos);
    if (nextName) {
      const nextPos = blockText.indexOf(nextName, name.length);
      if (nextPos > 0) {
        blockText = blockText.substring(0, nextPos);
      }
    }
  }
  
  // Extraire le CPU
  const cpuMatch = blockText.match(/CPU\s*\*?\*?\s*([A-Za-z0-9 \-\.]+)\s*\*?\*?\s*(\d+)\s*c\s*\/\s*(\d+)\s*t\s*\*?\*?\s*([\d\.]+)\s*GHz\s*\/\s*([\d\.]+)\s*GHz/i);
  let cpu = '';
  let cpuSpeed = 0;
  let cores = 0;
  let threads = 0;
  if (cpuMatch) {
    cpu = cpuMatch[1].trim();
    cores = parseInt(cpuMatch[2]);
    threads = parseInt(cpuMatch[3]);
    cpuSpeed = parseFloat(cpuMatch[5]) || parseFloat(cpuMatch[4]) || 0;
  } else {
    // Essai avec format plus simple
    const ctMatch = blockText.match(/(\d+)\s*c\s*\/\s*(\d+)\s*t/i);
    if (ctMatch) {
      cores = parseInt(ctMatch[1]);
      threads = parseInt(ctMatch[2]);
    }
    const freqMatch = blockText.match(/([\d.]+)\s*GHz\s*\/\s*([\d.]+)\s*GHz/i);
    if (freqMatch) cpuSpeed = parseFloat(freqMatch[2]);
  }
  
  // Extraire la RAM
  const ramMatch = blockText.match(/Memory\s*\*?\*?\s*(\d+)\s*GB\s*to\s*(\d+)\s*GB/i);
  const ramMin = ramMatch ? parseInt(ramMatch[1]) : 0;
  const ramMax = ramMatch ? parseInt(ramMatch[2]) : ramMin;
  
  // Extraire le Storage
  const storageMatch = blockText.match(/Storage\s*\*?\*?\s*([\d\s xX]+(?:GB|TB)(?:\s*[-â]\s*[\d\s xX]+(?:GB|TB))?)/i);
  const storageStr = storageMatch ? storageMatch[1].trim() : '';
  
  // Extraire les prix (HT -> TTC)
  const priceMatches = blockText.match(/â¬\s*([\d.,]+)\s*ex\.\s*VAT\/month/gi) || [];
  const variants = [];
  const seenPrices = new Set();
  for (const pm of priceMatches) {
    const priceMatch = pm.match(/â¬\s*([\d.,]+)/);
    if (priceMatch) {
      const htPrice = parseFloat(priceMatch[1].replace(',', '.'));
      if (!seenPrices.has(htPrice)) {
        seenPrices.add(htPrice);
        variants.push({
          ram: ramMin + ' Go' + (ramMax > ramMin ? ' - ' + ramMax + ' Go' : ''),
          ramGB: ramMin,
          disk: storageStr || 'Non specifie',
          diskTotalGB: parseDiskTotal(storageStr),
          priceHT: htPrice,
          price: htToTtc(htPrice),
          available: true,
        });
      }
    }
  }
  
  if (variants.length === 0) {
    // Prix par defaut si non trouve
    const anyPrice = blockText.match(/â¬\s*([\d.,]+)/);
    if (anyPrice) {
      const htPrice = parseFloat(anyPrice[1].replace(',', '.'));
      variants.push({
        ram: ramMin + ' Go',
        ramGB: ramMin,
        disk: storageStr || 'Non specifie',
        diskTotalGB: parseDiskTotal(storageStr),
        priceHT: htPrice,
        price: htToTtc(htPrice),
        available: true,
      });
    }
  }
  
  // Determiner le statut
  let status = 'unavailable';
  if (blockText.match(/Configure/i) && !blockText.match(/Soon available|Request for a quote/i)) {
    status = 'available';
  } else if (blockText.match(/Request for a quote|callback/i)) {
    status = 'callback';
  } else if (blockText.match(/Soon available/i)) {
    status = 'soon';
  }
  
  // Extraire la localisation
  let datacenter = 'Non specifie';
  const locMatch = blockText.match(/Location\s*\*?\*?\s*([A-Za-z,\s]+)/i);
  if (locMatch) {
    const loc = locMatch[1];
    if (loc.match(/Gravelines/i)) datacenter = 'Gravelines';
    else if (loc.match(/Strasbourg/i)) datacenter = 'Strasbourg';
    else if (loc.match(/Roubaix/i)) datacenter = 'Roubaix';
    else if (loc.match(/France/i)) datacenter = 'France';
  }
  
  if (cores === 0 && variants.length === 0) return null;
  
  return {
    id: name.toLowerCase().replace('-', '_'),
    name: name,
    url: OVH_BASE_URL + '/',
    datacenter: datacenter,
    cpu: cpu,
    cpuSpeed: cpuSpeed,
    cores: cores,
    threads: threads,
    variants: variants,
    status: status,
  };
}

function extractDatacenter(text) {
  const lower = (text || '').toLowerCase();
  if (lower.includes('gravelines')) return 'Gravelines';
  if (lower.includes('strasbourg')) return 'Strasbourg';
  if (lower.includes('roubaix')) return 'Roubaix';
  return 'Non specifie';
}

function enrichWithDiffs(servers, reference) {
  const refRAM = parseRAM(reference.ram);
  const refDisk = parseDiskTotal(reference.disk);
  const refSpeed = parseCpuSpeed(reference.cpu);
  const refPrice = reference.price; // TTC

  return servers.map(server => {
    const serverSpeed = server.cpuSpeed || parseCpuSpeed(server.cpu);
    const speedDiff = calculatePercentDiff(serverSpeed, refSpeed);

    const variantsWithDiffs = server.variants.map(v => ({
      ...v,
      diffs: {
        price: calculatePercentDiff(v.price, refPrice),
        ram: calculatePercentDiff(v.ramGB || parseRAM(v.ram), refRAM),
        disk: calculatePercentDiff(v.diskTotalGB || parseDiskTotal(v.disk), refDisk),
        speed: speedDiff,
      },
    }));

    return {
      ...server,
      cpuSpeed: serverSpeed,
      variants: variantsWithDiffs,
      summaryDiffs: {
        price: variantsWithDiffs.length > 0
          ? calculatePercentDiff(Math.min(...variantsWithDiffs.map(v => v.price)), refPrice)
          : 0,
        ram: variantsWithDiffs.length > 0
          ? calculatePercentDiff(Math.max(...variantsWithDiffs.map(v => v.ramGB || 0)), refRAM)
          : 0,
        disk: variantsWithDiffs.length > 0
          ? calculatePercentDiff(Math.max(...variantsWithDiffs.map(v => v.diskTotalGB || 0)), refDisk)
          : 0,
        speed: speedDiff,
      },
    };
  });
}

function filterServers(servers, filters) {
  return servers.filter(server => {
    const matchesCores = server.cores >= (filters.minCores || 0);
    const hasAvailableVariant = server.variants.some(v =>
      v.available && v.price <= (filters.maxPrice || 9999)
    );
    const isAvailable = server.status === 'available';
    const isFrenchDC = FRENCH_DATACENTERS.some(dc =>
      server.datacenter && server.datacenter.toLowerCase().includes(dc.toLowerCase())
    );

    return matchesCores && hasAvailableVariant && isAvailable && isFrenchDC;
  });
}

module.exports = {
  scanDedicatedServers,
  filterServers,
  enrichWithDiffs,
  parseRAM,
  parseDiskTotal,
  parseCpuSpeed,
  calculatePercentDiff,
  htToTtc,
  FRENCH_DATACENTERS,
  VAT_RATE,
};

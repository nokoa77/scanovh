const axios = require('axios');
const cheerio = require('cheerio');

const OVH_BASE_URL = process.env.OVH_BASE_URL || 'https://eco.ovhcloud.com';
const FRENCH_DATACENTERS = ['Gravelines', 'Strasbourg', 'Roubaix', 'Beauharnois', 'Warsaw'];

// ===== FONCTIONS DE PARSING =====

/** Extrait la quantitÃ© de RAM en Go depuis une chaÃ®ne like "32 Go" */
function parseRAM(ramStr) {
  const match = ramStr.match(/(\d+)\s*Go/i);
  return match ? parseInt(match[1]) : 0;
}

/** Extrait la taille totale des disques en Go depuis like "2x512 Go NVMe" */
function parseDiskTotal(diskStr) {
  const match = diskStr.match(/(\d+)x(\d+)\s*Go/i);
  if (match) {
    return parseInt(match[1]) * parseInt(match[2]);
  }
  const simpleMatch = diskStr.match(/(\d+)\s*Go/i);
  return simpleMatch ? parseInt(simpleMatch[1]) : 0;
}

/** Extrait la vitesse max CPU en GHz depuis like "Intel Xeon-E 2136 (3.3-4.5 GHz)" */
function parseCpuSpeed(cpuStr) {
  const match = cpuStr.match(/([\d.]+)\s*GHz/i);
  if (match) return parseFloat(match[1]);
  const rangeMatch = cpuStr.match(/([\d.]+)\s*-\s*([\d.]+)/);
  if (rangeMatch) return parseFloat(rangeMatch[2]);
  return 0;
}

/** Calcule le pourcentage d'Ã©cart */
function calculatePercentDiff(current, reference) {
  if (reference === 0) return 0;
  return ((current - reference) / reference) * 100;
}

/**
 * Scanne la page des serveurs dedicated OVHcloud
 * @returns {Promise<Array>} Liste des serveurs trouvÃ©s
 */
async function scanDedicatedServers() {
  const servers = [];

  try {
    console.log('DÃ©but du scan des serveurs dedicated OVH...');

    const listUrl = `${OVH_BASE_URL}/serveurs/dedies`;
    const response = await axios.get(listUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      timeout: 30000,
    });

    const $ = cheerio.load(response.data);

    $('a[href*="/serveurs/dedies/"]').each((index, element) => {
      const href = $(element).attr('href');
      const text = $(element).text().trim();

      if (href && text && !text.includes('Tous') && !text.includes('Comparer')) {
        const serverId = href.split('/').pop();

        servers.push({
          id: serverId,
          name: text,
          url: href.startsWith('http') ? href : `${OVH_BASE_URL}${href}`,
          datacenter: extractDatacenter(text),
          status: 'unknown',
          variants: [],
        });
      }
    });

    console.log(`${servers.length} serveurs trouvÃ©s dans la liste`);

    for (const server of servers) {
      try {
        const details = await scanServerDetails(server.url);
        Object.assign(server, details);
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`Erreur pour ${server.name}:`, error.message);
      }
    }

    return servers;
  } catch (error) {
    console.error('Erreur lors du scan:', error.message);
    throw error;
  }
}

/**
 * Scan les dÃ©tails d'un serveur individuel
 */
async function scanServerDetails(url) {
  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
    timeout: 30000,
  });

  const $ = cheerio.load(response.data);
  const details = {
    cpu: '',
    cpuSpeed: 0,
    cores: 0,
    threads: 0,
    variants: [],
    status: 'unavailable',
  };

  // Extraire le CPU
  const cpuText = $('[class*="cpu"], [class*="processor"]').first().text().trim();
  if (cpuText) {
    details.cpu = cpuText;
    details.cpuSpeed = parseCpuSpeed(cpuText);
  }

  // Extraire le nombre de cÅurs/threads
  const pageText = $('body').text();
  const coresMatch = pageText.match(/(\d+)\s*c[Åo]urs?/i);
  const threadsMatch = pageText.match(/(\d+)\s*t(hreads?|hreads?)/i);
  if (coresMatch) details.cores = parseInt(coresMatch[1]);
  if (threadsMatch) details.threads = parseInt(threadsMatch[1]);

  // Extraire les variants (RAM, disk, prix TTC)
  $('[class*="config"], [class*="offer"], [class*="price"]').each((index, element) => {
    const text = $(element).text().trim();
    const priceMatch = text.match(/(\d+[.,]?\d*)\s*â¬/);
    const ramMatch = text.match(/(\d+)\s*Go?\s*RAM/i);
    const diskMatch = text.match(/(\d+x\d+)\s*(Go|TB)?\s*(NVMe|SSD|HDD)?/i);

    if (priceMatch) {
      const ramStr = ramMatch ? `${ramMatch[1]} Go` : 'Non spÃ©cifiÃ©';
      const diskStr = diskMatch ? diskMatch[0] : 'Non spÃ©cifiÃ©';

      details.variants.push({
        ram: ramStr,
        ramGB: parseRAM(ramStr),
        disk: diskStr,
        diskTotalGB: parseDiskTotal(diskStr),
        price: parseFloat(priceMatch[1].replace(',', '.')), // Prix TTC
        available: true,
      });
    }
  });

  // DÃ©terminer le statut de commande
  const orderButton = $('a, button').filter((index, el) => {
    const text = $(el).text().toLowerCase();
    return text.includes('commander') || text.includes('order') || text.includes('callback');
  });

  orderButton.each((index, el) => {
    const text = $(el).text().toLowerCase();
    if (text.includes('rappel') || text.includes('callback')) {
      details.status = 'callback';
    } else if (text.includes('commander') || text.includes('order')) {
      details.status = 'available';
    }
  });

  // Extraire le datacenter
  const datacenterMatch = url.match(/(gravelines|strasbourg|roubaix|beauharnois|warsaw)/i);
  if (datacenterMatch) {
    details.datacenter = datacenterMatch[1];
  }

  return details;
}

function extractDatacenter(text) {
  const lower = text.toLowerCase();
  if (lower.includes('gravelines')) return 'Gravelines';
  if (lower.includes('strasbourg')) return 'Strasbourg';
  if (lower.includes('roubaix')) return 'Roubaix';
  return 'Non spÃ©cifiÃ©';
}

/**
 * Enrichit les serveurs avec les calculs d'Ã©carts par rapport Ã  la rÃ©fÃ©rence
 */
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

/**
 * Filtre les serveurs selon les critÃ¨res
 */
function filterServers(servers, filters) {
  return servers.filter(server => {
    const matchesCores = server.cores >= filters.minCores;
    const hasAvailableVariant = server.variants.some(v => 
      v.available && v.price <= filters.maxPrice
    );
    const isAvailable = server.status === 'available';
    const isFrenchDC = FRENCH_DATACENTERS.some(dc => 
      server.datacenter?.toLowerCase().includes(dc.toLowerCase())
    );

    return matchesCores && hasAvailableVariant && isAvailable && isFrenchDC;
  });
}

module.exports = {
  scanDedicatedServers,
  scanServerDetails,
  filterServers,
  enrichWithDiffs,
  parseRAM,
  parseDiskTotal,
  parseCpuSpeed,
  calculatePercentDiff,
  FRENCH_DATACENTERS,
};

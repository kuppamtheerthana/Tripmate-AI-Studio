export interface TavilySource {
  title: string;
  url: string;
  snippet: string;
}

export async function fetchTavilyResearch(
  destination: string,
  preferences: string[],
): Promise<TavilySource[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const query = `top attractions travel tips safety guide ${destination} ${preferences.slice(0, 3).join(' ')}`.trim();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'basic',
        max_results: 5,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) return [];
    const json = (await response.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };

    return (json.results ?? [])
      .filter((r) => typeof r.url === 'string' && /^https?:\/\//i.test(r.url))
      .map((r) => ({
        title: String(r.title || destination),
        url: String(r.url),
        snippet: String(r.content || '').slice(0, 260),
      }));
  } catch (err) {
    console.warn('Tavily research skipped:', err);
    return [];
  }
}

export interface LiveFlightSample {
  airline: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  status: string;
}

function guessIataCode(city: string): string {
  const normalized = city.toLowerCase().trim();
  const map: Record<string, string> = {
    'new york': 'JFK',
    nyc: 'JFK',
    london: 'LHR',
    paris: 'CDG',
    tokyo: 'HND',
    kyoto: 'KIX',
    osaka: 'KIX',
    bali: 'DPS',
    denpasar: 'DPS',
    singapore: 'SIN',
    dubai: 'DXB',
    sydney: 'SYD',
    rome: 'FCO',
    amalfi: 'NAP',
    naples: 'NAP',
    zurich: 'ZRH',
    geneva: 'GVA',
    'swiss alps': 'ZRH',
    switzerland: 'ZRH',
    bangkok: 'BKK',
    seoul: 'ICN',
    'san francisco': 'SFO',
    'los angeles': 'LAX',
    chicago: 'ORD',
    boston: 'BOS',
    miami: 'MIA',
    toronto: 'YYZ',
    delhi: 'DEL',
    'new delhi': 'DEL',
    mumbai: 'BOM',
    bengaluru: 'BLR',
    bangalore: 'BLR',
    hyderabad: 'HYD',
    chennai: 'MAA',
    goa: 'GOI',
    barcelona: 'BCN',
    madrid: 'MAD',
    lisbon: 'LIS',
    athens: 'ATH',
    santorini: 'JTR',
    istanbul: 'IST',
    amsterdam: 'AMS',
    cairo: 'CAI',
    'cape town': 'CPT',
    maldives: 'MLE',
  };
  for (const [key, code] of Object.entries(map)) {
    if (normalized.includes(key)) return code;
  }
  const letters = city.replace(/[^a-zA-Z]/g, '').toUpperCase();
  return letters.length >= 3 ? letters.slice(0, 3) : 'JFK';
}

export async function fetchAviationStackFlights(
  origin: string,
  destination: string,
): Promise<LiveFlightSample[]> {
  const apiKey = process.env.AVIATIONSTACK_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const depIata = guessIataCode(origin);
    const arrIata = guessIataCode(destination);
    const url = new URL('https://api.aviationstack.com/v1/flights');
    url.searchParams.set('access_key', apiKey);
    url.searchParams.set('dep_iata', depIata);
    url.searchParams.set('arr_iata', arrIata);
    url.searchParams.set('limit', '4');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) return [];
    const json = (await response.json()) as {
      data?: Array<{
        airline?: { name?: string };
        flight?: { iata?: string };
        departure?: { iata?: string; scheduled?: string };
        arrival?: { iata?: string; scheduled?: string };
        flight_status?: string;
      }>;
    };

    return (json.data ?? []).map((item) => ({
      airline: item.airline?.name || 'Partner Airline',
      flightNumber: item.flight?.iata || 'FL100',
      departureAirport: item.departure?.iata || depIata,
      arrivalAirport: item.arrival?.iata || arrIata,
      departureTime: item.departure?.scheduled
        ? new Date(item.departure.scheduled).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
        : '09:30',
      arrivalTime: item.arrival?.scheduled
        ? new Date(item.arrival.scheduled).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
        : '14:15',
      status: item.flight_status || 'scheduled',
    }));
  } catch (err) {
    console.warn('AviationStack lookup skipped:', err);
    return [];
  }
}

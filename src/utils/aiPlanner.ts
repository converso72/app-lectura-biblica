import { AIProposal, AIProviderId, ReadingDay, SectionKey } from '../types';
import {
  compileBlueprintToDays,
  PlanBlueprint,
  PlanTrackBlueprint,
} from './bibleCatalog';
import { parsePassageRef } from './bibleParser';

export interface AIProviderMeta {
  id: AIProviderId;
  name: string;
  model: string;
  placeholder: string;
}

export const AI_PROVIDERS: AIProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    model: 'gemini-2.5-flash',
    placeholder: 'AIzaSy...',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    model: 'deepseek-chat',
    placeholder: 'sk-...',
  },
  {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    model: 'gpt-4o-mini',
    placeholder: 'sk-proj-...',
  },
  {
    id: 'groq',
    name: 'Groq (Llama 3.3)',
    model: 'llama-3.3-70b-versatile',
    placeholder: 'gsk_...',
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    model: 'claude-3-5-haiku-latest',
    placeholder: 'sk-ant-...',
  },
];

const SYSTEM_PROMPT = `Eres un arquitecto experto de planes de lectura bíblica en español.
NO debes listar los 365 días uno por uno. En su lugar, debes diseñar la ARQUITECTURA (blueprint) del plan en un JSON breve y exacto, y el motor de la aplicación repartirá matemáticamente todos los capítulos día por día sin omitir ninguno.

Responde ÚNICAMENTE con un objeto JSON válido con esta estructura:
{
  "planName": "Nombre atractivo del plan",
  "description": "Resumen en 1 frase",
  "explanation": "Explicación clara y amable (2-4 frases) detallando cuántos capítulos diarios aproximados leerá el usuario y cómo queda estructurado su plan.",
  "totalDays": 365,
  "tracks": [
    {
      "slot": "at",
      "items": ["ALL_OT"],
      "times": 1,
      "fillDaily": false
    },
    {
      "slot": "nt",
      "items": ["ALL_NT"],
      "times": 2,
      "fillDaily": false
    }
  ]
}

GUÍA DE CAMPOS PARA "tracks":
1. "slot": debe ser uno de "at" (Antiguo Testamento), "nt" (Nuevo Testamento), "psalm" (Salmos), "proverb" (Proverbios).
2. "items": lista de bloques, libros o pasajes en el orden en que se leerán. Puedes usar:
   - Macros rápidos:
     * "ALL_BIBLE" (toda la Biblia, 1189 cap.)
     * "ALL_OT" (todo el Antiguo Testamento incl. Salmos y Proverbios, 929 cap.)
     * "ALL_OT_NO_PSALM_PROV" (Antiguo Testamento sin Salmos ni Proverbios, 748 cap. — ideal si pones Salmos y Proverbios en sus propios slots)
     * "ALL_OT_NO_PSALM" (AT sin Salmos, 779 cap.)
     * "ALL_OT_NO_PROV" (AT sin Proverbios, 898 cap.)
     * "PENTATEUCH" (Génesis-Deuteronomio, 187 cap.)
     * "HISTORICAL_OT" (Josué-Ester, 249 cap.)
     * "WISDOM" (Job-Cantares, 243 cap.)
     * "PROPHETS" (Isaías-Malaquías, 250 cap.)
     * "MAJOR_PROPHETS" (Isaías-Daniel, 183 cap.)
     * "MINOR_PROPHETS" (Oseas-Malaquías, 67 cap.)
     * "ALL_NT" (todo el Nuevo Testamento, 260 cap.)
     * "GOSPELS" (Mateo, Marcos, Lucas, Juan, 89 cap.)
     * "GOSPELS_ACTS" (Evangelios + Hechos, 117 cap.)
     * "EPISTLES" (Romanos-Judas, 121 cap.)
     * "PAULINE" (Romanos-Filemón, 87 cap.)
   - Nombres de libros completos en español: "Génesis", "Éxodo", "Salmo", "Proverbios", "Isaías", "Mateo", "Juan", "Romanos", "Filipenses", "Apocalipsis", etc.
   - Capítulos o rangos específicos (especialmente útil para planes temáticos cortos): ej. ["Hebreos 11-12", "Romanos 8", "Juan 14-17"] o ["Salmo 23", "Salmo 27", "Salmo 91"]. Nunca pongas versículos (no uses ":").
3. "times": cuántas veces se lee esa lista de "items" a lo largo de "totalDays" (ej. 1, 2, 4, 12).
4. "fillDaily": pon true SOLO cuando el usuario pida explícitamente "un Salmo cada día" o "un Proverbio cada día" durante todo el plan para que cicle 1 capítulo diario (con "chaptersPerDay": 1). En lecturas normales con un número fijo de vueltas ("times"), deja "fillDaily": false.
5. "totalDays": número total de días del plan (entre 1 y 365).`;

function extractJson(text: string): unknown {
  const cleaned = text.trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error(
      'La IA no devolvió un formato JSON válido. Intenta reformular tu petición.'
    );
  }
}

function normalizeProposal(raw: unknown, provider: AIProviderId): AIProposal {
  const obj = raw as Record<string, unknown>;
  if (!obj || typeof obj !== 'object') {
    throw new Error('Respuesta vacía o inválida de la IA.');
  }

  let days: ReadingDay[] = [];

  // Path A: New lightweight Blueprint architecture ("tracks")
  if (Array.isArray(obj.tracks) && obj.tracks.length > 0) {
    const tracks: PlanTrackBlueprint[] = obj.tracks.map((t) => {
      const tr = t as Record<string, unknown>;
      const rawSlot = String(tr.slot || 'nt').toLowerCase();
      const slot: SectionKey = (['at', 'nt', 'psalm', 'proverb'].includes(rawSlot)
        ? rawSlot
        : 'nt') as SectionKey;
      const items = Array.isArray(tr.items)
        ? tr.items.map((x) => String(x))
        : Array.isArray(tr.books)
        ? tr.books.map((x) => String(x))
        : [];
      return {
        slot,
        items,
        times: typeof tr.times === 'number' ? tr.times : 1,
        fillDaily: Boolean(tr.fillDaily),
        chaptersPerDay:
          typeof tr.chaptersPerDay === 'number' ? tr.chaptersPerDay : 1,
      };
    });

    const blueprint: PlanBlueprint = {
      planName: String(obj.planName || 'Plan personalizado con IA').trim(),
      description: String(obj.description || '').trim(),
      explanation: String(obj.explanation || '').trim(),
      totalDays: typeof obj.totalDays === 'number' ? obj.totalDays : 365,
      tracks,
    };

    days = compileBlueprintToDays(blueprint);
  }
  // Path B: Fallback if model returned explicit "days" array
  else if (Array.isArray(obj.days) && obj.days.length > 0) {
    days = obj.days.map((d, idx) => {
      let dayNum = idx + 1;
      let at = '';
      let nt = '';
      let psalm = '';
      let proverb = '';

      if (typeof d === 'string') {
        const parts = d.split('|');
        at = (parts[0] ?? '').trim();
        nt = (parts[1] ?? '').trim();
        psalm = (parts[2] ?? '').trim();
        proverb = (parts[3] ?? '').trim();
      } else if (Array.isArray(d)) {
        dayNum = typeof d[0] === 'number' ? d[0] : idx + 1;
        at = String(d[1] ?? '').trim();
        nt = String(d[2] ?? '').trim();
        psalm = String(d[3] ?? '').trim();
        proverb = String(d[4] ?? '').trim();
      } else if (d && typeof d === 'object') {
        const row = d as Record<string, unknown>;
        dayNum = typeof row.day === 'number' ? row.day : idx + 1;
        at = String(row.at ?? '').trim();
        nt = String(row.nt ?? '').trim();
        psalm = String(row.psalm ?? '').trim();
        proverb = String(row.proverb ?? '').trim();
      }

      return {
        day: dayNum,
        sheetDate: `Día ${dayNum}`,
        at,
        atChapters: at ? parsePassageRef(at).length : 0,
        nt,
        ntChapters: nt ? parsePassageRef(nt).length : 0,
        psalm,
        proverb,
      };
    });
  } else {
    throw new Error('La IA no devolvió pistas de lectura válidas.');
  }

  const totalParsed = days.reduce(
    (acc, d) =>
      acc +
      d.atChapters +
      d.ntChapters +
      (d.psalm ? parsePassageRef(d.psalm).length : 0) +
      (d.proverb ? parsePassageRef(d.proverb).length : 0),
    0
  );

  if (totalParsed === 0) {
    throw new Error(
      'No se pudieron generar capítulos válidos a partir de la propuesta de la IA.'
    );
  }

  return {
    planName: String(obj.planName || 'Plan personalizado con IA').trim(),
    description: String(obj.description || `Plan de ${days.length} días`).trim(),
    explanation: String(
      obj.explanation || 'Plan generado automáticamente según tus indicaciones.'
    ).trim(),
    days,
    provider,
  };
}

export async function generateBiblePlanWithAI(
  provider: AIProviderId,
  apiKey: string,
  userPrompt: string
): Promise<AIProposal> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Introduce primero la API Key del proveedor seleccionado.');
  }
  if (!userPrompt.trim()) {
    throw new Error('Escribe qué tipo de plan de lectura quieres crear.');
  }

  let rawText = '';

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 2048,
        },
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Error de Gemini (${res.status}): ${errBody.slice(0, 180)}`);
    }
    const data = await res.json();
    rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else if (provider === 'claude') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-latest',
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Error de Claude (${res.status}): ${errBody.slice(0, 180)}`);
    }
    const data = await res.json();
    rawText = data?.content?.[0]?.text || '';
  } else {
    const endpointMap: Record<
      'openai' | 'deepseek' | 'groq',
      { url: string; model: string; jsonMode: boolean }
    > = {
      openai: {
        url: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-4o-mini',
        jsonMode: true,
      },
      deepseek: {
        url: 'https://api.deepseek.com/chat/completions',
        model: 'deepseek-chat',
        jsonMode: true,
      },
      groq: {
        url: 'https://api.groq.com/openai/v1/chat/completions',
        model: 'llama-3.3-70b-versatile',
        jsonMode: false,
      },
    };
    const cfg = endpointMap[provider];
    const bodyPayload: Record<string, unknown> = {
      model: cfg.model,
      temperature: 0.2,
      max_tokens: 2048,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    };
    if (cfg.jsonMode) {
      bodyPayload.response_format = { type: 'json_object' };
    }

    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(bodyPayload),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(
        `Error de ${provider.toUpperCase()} (${res.status}): ${errBody.slice(0, 180)}`
      );
    }
    const data = await res.json();
    rawText = data?.choices?.[0]?.message?.content || '';
  }

  const parsed = extractJson(rawText);
  return normalizeProposal(parsed, provider);
}

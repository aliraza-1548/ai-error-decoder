export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { errorText } = req.body || {};

  if (!errorText || typeof errorText !== 'string' || !errorText.trim()) {
    return res.status(400).json({ error: 'Please paste an error message.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server is missing its AI key. Check the Vercel environment variables.' });
  }

  const prompt = `You explain technical error messages to non-technical people in plain, friendly English.

Error message:
"""
${errorText.slice(0, 3000)}
"""

Reply with ONLY a JSON object in this exact shape, no other text, no markdown fences:
{
  "cause": "1-2 short sentences explaining what likely caused this, in plain language, no jargon",
  "fix": "1-3 short sentences with a simple, actionable next step a non-expert could try"
}`;

  try {
    const apiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const data = await apiRes.json();

    if (!apiRes.ok) {
      console.error('Gemini error:', data);
      return res.status(502).json({ error: 'The AI service had a problem. Please try again in a moment.' });
    }

    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!raw) {
      return res.status(502).json({ error: 'No response from the AI. Please try again.' });
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // If the model didn't return clean JSON, still show something useful
      return res.status(200).json({
        cause: raw,
        fix: 'See the explanation above.'
      });
    }

    return res.status(200).json({
      cause: parsed.cause || 'Could not determine a clear cause.',
      fix: parsed.fix || 'Try searching the exact error message online.'
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong talking to the AI service.' });
  }
}

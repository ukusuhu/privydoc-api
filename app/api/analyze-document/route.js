import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

// OpenAI Client mit Environment Variable
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request) {
  console.log('🚀 Dokument-Analyse API gestartet');
  
  try {
    // Request Body parsen
    const body = await request.json();
    console.log('📥 Request empfangen');
    
    const { images, firmenname = "" } = body;
    
    // Validierung
    if (!images || !Array.isArray(images) || images.length === 0) {
      console.log('❌ Keine Bilder in Request');
      return NextResponse.json(
        { error: 'Keine Bilder bereitgestellt' },
        { status: 400 }
      );
    }
    
    console.log(`📊 Analysiere ${images.length} Bilder für: ${firmenname || 'Allgemeine Dokumente'}`);
    
    // OpenAI GPT-4 Vision Request vorbereiten
    const messages = [
      {
        role: "system",
        content: createSystemPrompt(firmenname)
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Analysiere diese Dokumentbilder gründlich und extrahiere alle relevanten Metadaten. Antworte nur mit dem detaillierten JSON-Format."
          },
          ...images.map((imageBase64, index) => ({
            type: "image_url",
            image_url: {
              url: `data:image/jpeg;base64,${imageBase64}`,
              detail: "high"
            }
          }))
        ]
      }
    ];
    
    console.log('🤖 Sende Request an OpenAI GPT-4 Vision...');
    
    // OpenAI API Call
    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: messages,
      max_tokens: 1500,
      temperature: 0.1,
      response_format: { type: "json_object" }
    });
    
    const responseContent = completion.choices[0]?.message?.content;
    
    if (!responseContent) {
      throw new Error('Keine Antwort von OpenAI erhalten');
    }
    
    console.log('✅ OpenAI Response erhalten');
    console.log('📄 Content:', responseContent);
    
    // JSON parsen
    let analysisResult;
    try {
      analysisResult = JSON.parse(responseContent);
    } catch (parseError) {
      console.error('❌ JSON Parse Error:', parseError);
      // Fallback: JSON extrahieren
      const jsonMatch = responseContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysisResult = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Ungültiges JSON Format von OpenAI');
      }
    }
    
    // Response validieren und formatieren
    const result = {
      title: analysisResult.title || "Unbekanntes Dokument",
      sender: analysisResult.sender || "Unbekannt",
      extractedDate: analysisResult.extractedDate || null,
      category: analysisResult.category || "sonstiges",
      summary: analysisResult.summary || "Keine Zusammenfassung verfügbar",
      tags: analysisResult.tags || [],
      confidence: analysisResult.confidence || 0.0
    };
    
    console.log(`✅ Analyse erfolgreich: ${result.title} (Confidence: ${result.confidence})`);
    
    return NextResponse.json(result);
    
  } catch (error) {
    console.error('❌ API Error:', error);
    
    // Detaillierte Fehlerbehandlung
    if (error.code === 'insufficient_quota') {
      return NextResponse.json(
        { error: 'OpenAI API Quota erschöpft' },
        { status: 429 }
      );
    } else if (error.code === 'invalid_api_key') {
      return NextResponse.json(
        { error: 'Ungültiger OpenAI API Key' },
        { status: 401 }
      );
    } else if (error.message?.includes('rate_limit')) {
      return NextResponse.json(
        { error: 'Rate Limit erreicht, bitte versuchen Sie es später erneut' },
        { status: 429 }
      );
    } else {
      return NextResponse.json(
        { error: 'Interner Server-Fehler bei der Dokumentenanalyse' },
        { status: 500 }
      );
    }
  }
}

// System Prompt für GPT-4 Vision (optimiert für Dokumente)
function createSystemPrompt(firmenname) {
  return `Du bist ein Experte für Dokumentenanalyse mit fortgeschrittenen OCR-Fähigkeiten.

WICHTIG: Analysiere NUR die bereitgestellten Bilder. Erfinde KEINE Daten.

Extrahiere aus den Dokumentbildern:

📋 **title**: Beschreibender Titel basierend auf echtem Dokumentinhalt
🏢 **sender**: Tatsächlicher Firmen-/Personenname aus dem Dokument
📅 **extractedDate**: Echtes Datum aus dem Dokument (YYYY-MM-DD)
📂 **category**: Wähle basierend auf Dokumenttyp:
- "rechnung" für Rechnungen, Belege
- "vertrag" für Verträge, Vereinbarungen  
- "brief" für Briefe, Korrespondenz
- "steuer" für Steuerdokumente
- "versicherung" für Versicherungsdokumente
- "bank" für Kontoauszüge, Bankdokumente
- "sonstiges" für andere Dokumente

📝 **summary**: Detaillierte Zusammenfassung mit echten Informationen:
- Für Rechnungen: Rechnungsnummer, Betrag, Produkte, Fälligkeitsdatum
- Für Verträge: Vertragsparteien, Bedingungen, Laufzeit
- Für Briefe: Absender, Empfänger, Betreff, wichtige Punkte

🏷️ **tags**: 5-8 relevante Schlüsselwörter aus dem echten Dokumentinhalt
🎯 **confidence**: Vertrauen in die Extraktion (0.0-1.0)

Firmenkontext: ${firmenname || 'Allgemeine Dokumente'}

ANTWORTFORMAT - NUR JSON auf DEUTSCH:
{
  "title": "echter Titel",
  "sender": "echter Absender", 
  "extractedDate": "YYYY-MM-DD",
  "category": "kategorie",
  "summary": "echte Zusammenfassung mit Details",
  "tags": ["echte", "schlüsselwörter"],
  "confidence": 0.0
}

Bei unlesbaren Bildern: Alle Felder leer, confidence: 0.0`;
}

// Health Check Endpoint
export async function GET() {
  return NextResponse.json({ 
    status: 'OK', 
    service: 'PrivateDoc4me Document Analysis API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
}

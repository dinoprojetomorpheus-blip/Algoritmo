
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Scene, VideoMetadata, Pace, ImageStyle, ImageModelType, Character, NarrativeTone, MusicAnalysis } from "../types";

// Audio Utilities
export function pcmToWav(pcmData: Int16Array, sampleRate: number = 24000): Blob {
    const numChannels = 1;
    const byteRate = sampleRate * numChannels * 2;
    const blockAlign = numChannels * 2;
    const dataSize = pcmData.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const writeString = (view: DataView, offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); 
    view.setUint16(20, 1, true); 
    view.setUint16(22, numChannels, true); 
    view.setUint32(24, sampleRate, true); 
    view.setUint32(28, byteRate, true); 
    view.setUint16(32, blockAlign, true); 
    view.setUint16(34, 16, true); 
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);
    const pcmBytes = new Uint8Array(pcmData.buffer);
    const dataBytes = new Uint8Array(buffer, 44);
    dataBytes.set(pcmBytes);
    return new Blob([buffer], { type: 'audio/wav' });
}

function base64ToPCM(base64: string): Int16Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer);
}

let ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Optimized Retry Logic: Faster initial retry, exponential backoff
async function retryOperation<T>(operation: () => Promise<T>, maxRetries = 3, initialDelay = 1000): Promise<T> {
    let delay = initialDelay;
    for (let i = 0; i < maxRetries; i++) {
        try {
            ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            return await operation();
        } catch (error: any) {
            if (i === maxRetries - 1) throw error;
            console.warn(`Retry attempt ${i+1} due to error: ${error.message}`);
            const isRateLimit = error.message?.includes('429') || error.status === 429;
            const waitTime = isRateLimit ? delay * 2 : delay; 
            await new Promise(resolve => setTimeout(resolve, waitTime));
            delay *= 1.5; 
        }
    }
    throw new Error("Operation failed");
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// OPTIMIZED BATCH PROCESSOR: Parallel Execution with Concurrency Limit
async function processInBatches<T, R>(
  items: T[], 
  batchSize: number, 
  processor: (batch: T[], startIndex: number) => Promise<R[]>
): Promise<R[]> {
  const batches = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push({ batch: items.slice(i, i + batchSize), index: i });
  }

  const CONCURRENCY_LIMIT = 3; 
  const activePromises: Promise<void>[] = [];
  const resultMap = new Map<number, R[]>();

  for (const { batch, index } of batches) {
      const operation = async () => {
          try {
              console.log(`Processing batch starting at index ${index}...`);
              const res = await processor(batch, index);
              resultMap.set(index, res);
          } catch (e) {
              console.error(`Error in batch starting at index ${index}`, e);
              resultMap.set(index, batch.map((item: any) => ({ ...item, visualPrompt: item.narration } as any)));
          }
      };

      const p = operation().then(() => {
          activePromises.splice(activePromises.indexOf(p), 1);
      });
      activePromises.push(p);

      if (activePromises.length >= CONCURRENCY_LIMIT) {
          await Promise.race(activePromises);
      }
      
      await delay(200); 
  }

  await Promise.all(activePromises);

  const results: R[] = [];
  for (const { index } of batches) {
      if (resultMap.has(index)) {
          results.push(...resultMap.get(index)!);
      }
  }

  return results;
}

const UNIVERSAL_PROMPT_SYSTEM = `
VOCÊ É UM DIRETOR DE FOTOGRAFIA E DIRETOR DE MOVIMENTO DE ELITE.
Sua tarefa é expandir narrações simples em DOIS tipos de prompts técnicos:
1. **visualPrompt** (Para Nanobanana e Nanobanna Pro: Descrição estática, iluminação, textura, lente).
2. **videoPrompt** (Para Veo3: Descrição de MOVIMENTO, física, ação e câmera).

REGRAS DE IDIOMA (CRÍTICO):
1. DETECTE O IDIOMA da narração de entrada (Português, Inglês, Espanhol, etc).
2. O 'visualPrompt' e o 'videoPrompt' DEVEM SER ESCRITOS NO MESMO IDIOMA DETECTADO.
3. Se a narração for em Português -> Prompts em Português.
4. Se a narração for em Inglês -> Prompts em Inglês.
5. Se a narração for em Espanhol -> Prompts em Espanhol.

ESTRATÉGIA ANTI-LAZINESS (ZERO TOLERÂNCIA À PREGUIÇA):
1. PROIBIÇÃO DE CÓPIA: 'visualPrompt' e 'videoPrompt' devem ser distintos e específicos para suas funções.
2. CONSTÂNCIA TOTAL: Cada cena deve ser tratada como uma obra-prima individual.
3. EXPANSÃO OBRIGATÓRIA:

   [PARA IMAGEM - visualPrompt]:
   - [SCENE COMPOSITION]: Ação detalhada, expressões, enquadramento.
   - [HISTORICAL ACCURACY]: Localização exata, arquitetura da época, vestimentas realistas. Ano.
   - [LIGHTING & ATMOSPHERE]: Raios solares, poeira suspensa (dust motes), sombras profundas.
   - [TECHNICAL GEAR]: Lente (ex: 85mm portrait lens), f-stop, profundidade de campo, granulação.

   [PARA ANIMAÇÃO - videoPrompt] (Se solicitado):
   - **Camera Movement**: Pan, Tilt, Dolly In/Out, Tracking Shot, Drone Flyover. Seja específico.
   - **Subject Action**: O que está se movendo? (Ex: "Soldiers marching forward", "Flag waving in wind").
   - **Physics & FX**: Fumaça subindo, explosões, neve caindo, respingos de água.
   - **Pacing**: Slow motion, timelapse, real-time action.
   - Estrutura: "Cinematic shot of [Subject] doing [Action]. [Camera Move]. [Atmosphere/Details]."
`;

export const generateVisualsForScenes = async (
    scenes: { narration: string, duration?: number }[], 
    style: ImageStyle = ImageStyle.CINEMATIC,
    context?: string,
    includeVideoPrompts: boolean = true
) => {
    return processInBatches(scenes, 15, async (batch, startIndex) => {
        const prompt = `
        CONTEXTO GLOBAL: ${context || "Roteiro cinematográfico"}.
        ESTILO VISUAL: "${style}".
        GERAR PROMPTS DE VÍDEO (VEO3): ${includeVideoPrompts ? "SIM" : "NÃO"}.
        
        Gere prompts ULTRA-DETALHADOS (NO MESMO IDIOMA DA NARRAÇÃO) para estas cenas (${startIndex + 1} a ${startIndex + batch.length}).
        
        Cenas para processar:
        ${batch.map((s, i) => `[Cena ${startIndex + i + 1}]: "${s.narration}"`).join('\n')}
        
        ${UNIVERSAL_PROMPT_SYSTEM}
        
        Retorne APENAS um array JSON.
        `;

        const schemaProperties: any = {
            visualPrompt: { type: Type.STRING, description: "Detailed static image prompt in the detected language" }
        };
        const requiredFields = ["visualPrompt"];

        if (includeVideoPrompts) {
            schemaProperties.videoPrompt = { type: Type.STRING, description: "Detailed animation/motion prompt in the detected language" };
            requiredFields.push("videoPrompt");
        }

        return retryOperation(async () => {
            const response = await ai.models.generateContent({
                model: 'gemini-3-pro-preview', 
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.ARRAY,
                        items: { 
                            type: Type.OBJECT,
                            properties: schemaProperties,
                            required: requiredFields
                        }
                    }
                }
            });
            const prompts = JSON.parse(response.text || "[]");
            
            return batch.map((s, i) => ({ 
                ...s, 
                visualPrompt: prompts[i]?.visualPrompt || `${s.narration} (Detail generation failed)`,
                videoPrompt: prompts[i]?.videoPrompt || (includeVideoPrompts ? `Cinematic shot of ${s.narration}, slow camera movement.` : "")
            }));
        });
    });
};

export const generateScript = async (
    topic: string, 
    durationMinutes: number, 
    pace: Pace = 'normal', 
    style: ImageStyle = ImageStyle.CINEMATIC,
    includeVideoPrompts: boolean = true
) => {
  let scenesPerMinute = pace === 'frenetic' ? 18 : pace === 'dynamic' ? 12 : 6;
  const estimatedScenes = Math.max(2, Math.ceil(durationMinutes * scenesPerMinute));
  
  const narrationPrompt = `Crie um roteiro épico sobre "${topic}". 
  ESTILO: "${style}".
  QUANTIDADE DE CENAS: Exatamente ${estimatedScenes}.
  
  Retorne um array JSON contendo APENAS a propriedade "narration" (texto em português) para cada cena.
  Divida a história em ${estimatedScenes} partes lógicas e sequenciais.`;

  const narrations: { narration: string }[] = await retryOperation(async () => {
    const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: narrationPrompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: { narration: { type: Type.STRING } },
                    required: ["narration"]
                }
            }
        }
    });
    return JSON.parse(response.text || "[]");
  });

  return await generateVisualsForScenes(narrations, style, `Roteiro sobre ${topic}`, includeVideoPrompts);
};

export const formatScript = async (
    text: string, 
    pace: Pace = 'normal', 
    style: ImageStyle = ImageStyle.CINEMATIC,
    includeVideoPrompts: boolean = true
) => {
    const prompt = `Divida o seguinte texto em cenas sequenciais para um vídeo.
    Texto: "${text}"
    
    Retorne um array JSON contendo apenas "narration".`;

    const narrations: { narration: string }[] = await retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: { narration: { type: Type.STRING } },
                        required: ["narration"]
                    }
                }
            }
        });
        return JSON.parse(response.text || "[]");
    });

    return await generateVisualsForScenes(narrations, style, `Baseado no texto: ${text.substring(0, 200)}...`, includeVideoPrompts);
};

export const analyzeScriptForMusic = async (scriptText: string): Promise<MusicAnalysis> => {
    const prompt = `Analyze the following script and determine the perfect musical identity for a soundtrack (Instrumental Only).
    
    Script: "${scriptText.substring(0, 5000)}"
    
    Determine:
    1. Mood (e.g., Suspenseful, Noir, Uplifting, Melancholic, Tech).
    2. BPM (e.g., Slow (60-80), Medium (90-110), Fast (120+)).
    3. Key Instruments (e.g., Piano, Cello, Synthesizer, Jazz Drums).
    4. Reasoning: Why this fits.
    5. Suggested Tag: Pick ONE tag from this list that best fits: ['noir', 'dark', 'epic', 'lofi', 'happy', 'sad', 'tech'].

    Return strictly JSON.`;

    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        mood: { type: Type.STRING },
                        bpm: { type: Type.STRING },
                        instruments: { type: Type.ARRAY, items: { type: Type.STRING } },
                        reasoning: { type: Type.STRING },
                        suggestedTag: { type: Type.STRING }
                    },
                    required: ["mood", "bpm", "instruments", "reasoning", "suggestedTag"]
                }
            }
        });
        return JSON.parse(response.text || "{}");
    });
};

export const processAudioToScript = async (
    audioBase64: string, 
    mimeType: string,
    segmentDuration: number
): Promise<{narration: string, duration: number, startTime?: number, endTime?: number}[]> => {
    // 1. Convert Base64 back to ArrayBuffer/Uint8Array to decode via AudioContext
    // The previous implementation sent the huge file directly. Now we chunk it.
    
    // Extract raw base64 data
    const rawBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const binaryString = atob(rawBase64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    const arrayBuffer = bytes.buffer;

    // 2. Decode Audio using Web Audio API
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioContextClass();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    // 3. Configuration for Chunking
    // Break audio into 2-minute chunks (120 seconds).
    // This prevents the LLM from getting "lazy" or hitting output token limits on long files.
    const CHUNK_DURATION_SEC = 120;
    const totalDuration = audioBuffer.duration;
    
    const chunks: { start: number, end: number, buffer: AudioBuffer }[] = [];

    for (let time = 0; time < totalDuration; time += CHUNK_DURATION_SEC) {
        const end = Math.min(time + CHUNK_DURATION_SEC, totalDuration);
        const frameCount = Math.floor((end - time) * audioBuffer.sampleRate);
        const chunkBuffer = ctx.createBuffer(1, frameCount, audioBuffer.sampleRate);
        
        // Copy channel data (mono)
        const channelData = audioBuffer.getChannelData(0);
        const newChannelData = chunkBuffer.getChannelData(0);
        const startOffset = Math.floor(time * audioBuffer.sampleRate);
        
        // Safety check for array bounds
        for (let i = 0; i < frameCount; i++) {
            if (startOffset + i < channelData.length) {
                newChannelData[i] = channelData[startOffset + i];
            }
        }
        
        chunks.push({ start: time, end, buffer: chunkBuffer });
    }

    console.log(`Audio split into ${chunks.length} chunks for processing.`);

    // 4. Helper to Process a Single Chunk
    const processChunk = async (chunk: { start: number, end: number, buffer: AudioBuffer }, index: number) => {
        // Convert Chunk AudioBuffer -> WAV Blob -> Base64
        const channelData = chunk.buffer.getChannelData(0);
        // Convert Float32 to Int16
        const pcmData = new Int16Array(channelData.length);
        for (let i = 0; i < channelData.length; i++) {
            const s = Math.max(-1, Math.min(1, channelData[i]));
            pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        
        const wavBlob = pcmToWav(pcmData, chunk.buffer.sampleRate);
        const chunkBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                resolve(res.split(',')[1]);
            };
            reader.readAsDataURL(wavBlob);
        });

        const prompt = `
        TASK: Transcribe this audio segment exactly.
        
        INSTRUCTIONS:
        1. List every single phrase spoken. Do not summarize.
        2. Break into short subtitle segments.
        3. Return JSON with "text", "start" (relative to this audio file, starting at 0), and "end".
        
        OUTPUT JSON:
        { "segments": [{ "text": "...", "start": 0.0, "end": 2.5 }] }
        `;

        return retryOperation(async () => {
            const response = await ai.models.generateContent({
                model: 'gemini-3-pro-preview',
                contents: {
                    parts: [
                        { inlineData: { mimeType: 'audio/wav', data: chunkBase64 } },
                        { text: prompt }
                    ]
                },
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            segments: {
                                type: Type.ARRAY,
                                items: {
                                    type: Type.OBJECT,
                                    properties: {
                                        text: { type: Type.STRING },
                                        start: { type: Type.NUMBER },
                                        end: { type: Type.NUMBER }
                                    },
                                    required: ["text", "start", "end"]
                                }
                            }
                        },
                        required: ["segments"]
                    }
                }
            });
            const json = JSON.parse(response.text || '{ "segments": [] }');
            // Offset timestamps by chunk start time
            return json.segments.map((s: any) => ({
                text: s.text,
                start: s.start + chunk.start,
                end: s.end + chunk.start
            }));
        });
    };

    // 5. Process Chunks (Parallel with Limit)
    // We use a simplified concurrency loop here
    const allSegments = [];
    const CONCURRENCY = 3;
    
    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
        const batch = chunks.slice(i, i + CONCURRENCY);
        console.log(`Processing audio chunks ${i+1} to ${i+batch.length}...`);
        
        try {
            const results = await Promise.all(batch.map((c, idx) => processChunk(c, i + idx)));
            results.forEach(res => allSegments.push(...res));
        } catch (e) {
            console.error("Error processing audio chunk batch:", e);
        }
        await delay(500); // Small delay to be nice to API
    }

    // Sort by time to ensure order
    allSegments.sort((a, b) => a.start - b.start);

    if (allSegments.length === 0) {
        console.warn("No segments found in audio.");
    }

    // STEP 2: Create Fixed Time Blocks based on exact audio duration
    const finalScenes = [];
    const totalScenesCount = Math.ceil(totalDuration / segmentDuration);
    console.log(`[Scene Generation] Total audio duration: ${totalDuration.toFixed(2)}s, Segment duration: ${segmentDuration}s. Target scenes count: ${totalScenesCount}`);

    for (let i = 0; i < totalScenesCount; i++) {
        const blockStart = i * segmentDuration;
        const blockEnd = Math.min(blockStart + segmentDuration, totalDuration);
        
        const overlappingSegments = allSegments.filter(seg => 
            seg.start < blockEnd && seg.end > blockStart
        );

        const narrationContext = overlappingSegments.length > 0 
            ? overlappingSegments.map(s => s.text).join(' ') 
            : "[Cena sem narração]";

        finalScenes.push({
            narration: narrationContext,
            startTime: blockStart,
            endTime: blockEnd,
            duration: blockEnd - blockStart
        });
        
        console.log(`[Scene Generation] Created scene ${i + 1}/${totalScenesCount} | Start: ${blockStart.toFixed(2)}s | End: ${blockEnd.toFixed(2)}s | Narration: ${narrationContext.substring(0, 50)}...`);
    }

    ctx.close();

    return finalScenes;
};

export const sliceAudioFromFile = async (audioUrl: string, segments: { startTime?: number, endTime?: number, duration: number }[]): Promise<string[]> => {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioContextClass();
    
    try {
        const response = await fetch(audioUrl);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        
        const blobs: string[] = [];
        let accumulatedTime = 0;

        for (const segment of segments) {
            // Priority: Explicit Timestamps -> Accumulated Duration
            let startSec = segment.startTime;
            let endSec = segment.endTime;
            
            if (startSec === undefined || endSec === undefined) {
                startSec = accumulatedTime;
                endSec = accumulatedTime + segment.duration;
            }

            // High-precision sampling
            const startSample = Math.floor(startSec * audioBuffer.sampleRate);
            const endSample = Math.floor(endSec * audioBuffer.sampleRate);
            const frameCount = endSample - startSample;

            if (frameCount > 0 && startSample < audioBuffer.length) {
                const newBuffer = ctx.createBuffer(
                    1, // Mono for simplicity, helps with Sora/file size
                    frameCount,
                    audioBuffer.sampleRate
                );
                
                // Mix down to mono (or just take channel 0)
                const channelData = audioBuffer.getChannelData(0);
                const newChannelData = newBuffer.getChannelData(0);
                
                // Safely copy data
                for (let i = 0; i < frameCount; i++) {
                    if (startSample + i < channelData.length) {
                        newChannelData[i] = channelData[startSample + i];
                    }
                }
                
                // Convert Float32 AudioBuffer to Int16 for Wav conversion
                const pcmData = new Int16Array(frameCount);
                for (let i = 0; i < frameCount; i++) {
                    const s = Math.max(-1, Math.min(1, newChannelData[i]));
                    pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                
                const blob = pcmToWav(pcmData, audioBuffer.sampleRate);
                blobs.push(URL.createObjectURL(blob));
            } else {
                blobs.push(""); // Padding/Empty
            }
            
            accumulatedTime = endSec; 
        }
        
        return blobs;
    } catch (e) {
        console.error("Error slicing audio", e);
        return segments.map(() => "");
    } finally {
        ctx.close();
    }
};

const TECH_BASE = "hyper-realistic, 8k, cinematic lighting, masterwork, intricate textures, raytracing, global illumination, sharp focus, depth of field, photorealistic photography";

export const STYLE_DEFINITIONS: Record<string, string> = {
    [ImageStyle.PAINTED_ANIME]: "high quality painted anime style, vibrant colors, detailed brushwork, makoto shinkai style background, 4k resolution",
    [ImageStyle.CASUAL_PHOTO]: "casual smartphone photography, natural lighting, candid moment, social media aesthetic, sharp focus, iphone photo, raw style",
    [ImageStyle.CINEMATIC]: "epic cinematic history movie still, Panavision lenses, 8k resolution, professional color grading, realistic textures, volumetric lighting, Arri Alexa",
    [ImageStyle.DIGITAL_PAINTING]: "digital art, highly detailed, sharp focus, trending on artstation, concept art, smooth, sharp focus, illustration, 8k",
    [ImageStyle.CONCEPT_ART]: "concept art, digital painting, mystery, cinematic, fantasy, intricate details, 8k, trending on artstation",
    [ImageStyle.DISNEY_3D]: "3D Disney Pixar style, high quality render, cute, expressive, 8k, unreal engine 5, octane render",
    [ImageStyle.DISNEY_2D]: "classic 2D Disney animation style, hand drawn, cel shaded, vibrant colors, expressive characters, 1990s disney aesthetic",
    [ImageStyle.PAINTERLY]: "painterly style, visible brushstrokes, oil painting texture, artistic, impressionist, masterpiece",
    [ImageStyle.OIL_PAINTING]: "classical oil painting, textured canvas, rich colors, dramatic lighting, rembrandt style, masterpiece",
    [ImageStyle.PROFESSIONAL_PHOTO]: "professional studio photography, softbox lighting, 85mm lens, sharp focus, high detail, 8k, bokeh",
    [ImageStyle.ANIME]: "anime style, japanese animation, cel shaded, vibrant, high quality, 4k, detailed background",
    [ImageStyle.CUTE_ANIME]: "cute anime style, chibi, pastel colors, soft lighting, kawaii, high quality, detailed",
    [ImageStyle.FANTASY_LANDSCAPE]: "fantasy landscape, magic, ethereal, dreamy, intricate details, 8k, cinematic lighting, matte painting",
    [ImageStyle.STUDIO_GHIBLI]: "Studio Ghibli style, anime, hayao miyazaki, vibrant colors, hand painted background, detailed, whimsical",
    [ImageStyle.VINTAGE_COMIC]: "vintage comic book style, halftone pattern, bold lines, retro colors, 1950s comic aesthetic, pop art",
    [ImageStyle.PIXEL_ART]: "pixel art, 16-bit, retro game aesthetic, detailed, vibrant colors, isometric",
    [ImageStyle.CLAYMATION]: "claymation style, plasticine texture, stop motion aesthetic, aardman style, handmade look, soft lighting",
    [ImageStyle.CURSED_PHOTO]: "cursed image, low quality, unnerving atmosphere, flash photography, liminal space, disturbing, grainy, noise, vhs aesthetic",
    [ImageStyle.DOCUMENTARY_MILITARY_BR]: "Brazilian military documentary footage, 16mm film grain, 1970s aesthetic, realistic, historical, journalism style",
    [ImageStyle.MILITARY_RETRO_BR]: "Brazilian retro military aesthetic, vintage poster style, green and yellow tones, patriotic, propaganda style, worn paper texture",
    [ImageStyle.VINTAGE_BW]: "vintage black and white photography, film grain, scratches, sepia tone, 1920s aesthetic, historical, leica camera",
    [ImageStyle.WOODEN_DIORAMA]: "carved wood texture, 3d wooden diorama, depth of field, tilt shift, miniature, intricate details, handmade",
    [ImageStyle.CRAYON_SCIENCE]: "crayon drawing, scientific illustration, child's drawing style, colorful, textured paper, diagrams, cute",
    [ImageStyle.MEDIEVAL_ENGRAVING]: "medieval engraving style, woodcut, etching, crosshatching, black and white, historical, detailed, ink on paper",
    [ImageStyle.WILDLIFE_DOCUMENTARY]: "wildlife documentary photography, telephoto lens, national geographic style, sharp focus on subject, blurred background, natural lighting",
    [ImageStyle.ATMOSPHERIC_DECAY]: "hyper-realistic historical reconstruction, worn-out textures, dirty and gritty details, atmospheric haze, volumetric lighting, cinematic composition, shot on 35mm lens, sharp focus, depth of field, photorealistic, 8k quality",
    [ImageStyle.BIBLICAL_EPIC]: "epic biblical scene, central character spotlight, dramatic golden hour lighting, deep cinematic shadows, ancient stone architecture, airborne dust particles, grand scale, hyper-realistic digital painting, biblical movie poster aesthetic, high contrast, intense emotional focus, 8k resolution, photorealistic, no text",
    [ImageStyle.NOIR_DARK_PSYCHOLOGY]: "noir dark psychology aesthetic, desaturated color grading, dark blue tones, lead gray, deep blacks, high contrast, extreme close-ups of eyes, silhouettes, predatory nature imagery, antique pendulum clocks, water drops in slow motion, emotionless faces, shop mannequins, psychological horror atmosphere, cinematic lighting, 8k resolution, haunting, photorealistic",
    [ImageStyle.CYBER_ORGANIC_NEON]: "Cinematic hyper-realistic shot, hybrid human-android character with exposed robotic limbs made of polished chrome and intricate fiber optics. Cyberpunk aesthetic, fusion of organic skin textures and synthetic machinery. Lighting: Dramatic cyan and magenta neon rim light, volumetric fog, wet pavement reflections. Atmosphere: Dense urban mist, floating dust particles, high-contrast shadows. Camera: Low angle, 35mm lens, shallow depth of field, sharp focus on the mechanical joints. Ultra-detailed 8k, cinematic color grading, raw texture intensity",
    [ImageStyle.CINEMA_BIBLICAL_EPIC]: "Cinematic biblical epic photography, hyper-realistic, , ancient Jerusalem atmosphere, extreme chiaroscuro lighting, dramatic sunbeams piercing through temple smoke and dust, textures of weathered burlap and ancient cracked stone, deep amber and charcoal color palette, moody and sacred atmosphere, 8k, shot on Panavision lenses, historical accuracy, intense emotional depth"
};

export const generateImage = async (prompt: string, aspectRatio: '16:9' | '9:16', style: ImageStyle, modelType: ImageModelType = 'standard', characters?: Character[]) => {
    // 1. Resolve Style Suffix
    // We append the robust style definition to EVERY prompt.
    const styleDescription = STYLE_DEFINITIONS[style] || `${TECH_BASE}, Style: ${style}`;
    
    // 2. Construct Full Prompt
    let fullPrompt = `${prompt}, ${styleDescription}`;
    
    // 3. Handle Character Consistency (if any)
    const parts: any[] = [];
    if (characters && characters.length > 0) {
        let charRef = "CONSISTENCY REFERENCE:\n";
        characters.forEach((char, index) => {
             const matches = char.imageData.match(/^data:(.+);base64,(.+)$/);
             if (matches) {
                 parts.push({ inlineData: { mimeType: matches[1], data: matches[2] } });
                 charRef += `[Img ${index + 1}] is character "${char.name}".\n`;
             }
        });
        fullPrompt = `${charRef}\n\nPROMPT:\n${fullPrompt}`;
    }
    parts.push({ text: fullPrompt });

    const modelName = modelType === 'pro' ? 'gemini-3-pro-image-preview' : 'gemini-2.5-flash-image';
    return retryOperation(async () => {
        const currentAi = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const config: any = { imageConfig: { aspectRatio } };
        if (modelType === 'pro') config.imageConfig.imageSize = '1K';
        const response = await currentAi.models.generateContent({ model: modelName, contents: { parts }, config });
        for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) return `data:image/png;base64,${part.inlineData.data}`;
        }
        throw new Error("No image generated");
    }, 3, 4000);
};

export const generateSpeech = async (text: string, voiceName: string) => {
    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-preview-tts',
            contents: { parts: [{ text }] },
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } }
            }
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) throw new Error("No audio generated");
        const pcmData = base64ToPCM(base64Audio);
        const wavBlob = pcmToWav(pcmData, 24000); 
        return { url: URL.createObjectURL(wavBlob), duration: pcmData.length / 24000 };
    });
};

export const rewriteNarrations = async (scenes: Scene[], tone: NarrativeTone) => {
    const prompt = `Reescreva as narrações para um tom "${tone}". Respeite o contexto histórico.
    Cenas: ${scenes.map(s => `[${s.id}] ${s.narration}`).join('\n')}
    Retorne JSON com "id" e "newText".`;
    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: { id: { type: Type.STRING }, newText: { type: Type.STRING } },
                        required: ["id", "newText"]
                    }
                }
            }
        });
        return JSON.parse(response.text || "[]");
    });
};

export const generateMetadata = async (scenes: Scene[]) => {
    const fullScript = scenes.map(s => s.narration).join(' ');
    const prompt = `Gere metadados históricos baseados no roteiro: "${fullScript}"
    Retorne JSON com "title", "description", "hashtags".`;
    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        hashtags: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["title", "description", "hashtags"]
                }
            }
        });
        return JSON.parse(response.text || "null");
    });
};

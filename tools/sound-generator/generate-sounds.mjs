import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../../apps/mobile/assets/sounds');
const SAMPLE_RATE = 44100;

// Ganho mestre suave e equilibrado (claro no alto-falante do celular sem ser estridente)
const MASTER_GAIN = 0.62;

function writeWavMono16(filePath, samples) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const shaped = Math.tanh(samples[i] * MASTER_GAIN);
    const int16 = Math.max(-32767, Math.min(32767, Math.round(shaped * 30000)));
    buffer.writeInt16LE(int16, 44 + i * 2);
  }

  fs.writeFileSync(filePath, buffer);
}

/**
 * Nota macia estilo marimba/kalimba suave (attack arredondado, poucos harmônicos agudos).
 */
function addSoftNote(buffer, startSec, durationSec, freqHz, volume = 0.42, warmth = 0.12) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const length = Math.floor(durationSec * SAMPLE_RATE);
  const attackSamples = Math.max(1, Math.floor(0.014 * SAMPLE_RATE));

  for (let i = 0; i < length; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= buffer.length) continue;

    const t = i / SAMPLE_RATE;
    const norm = i / length;

    const attack = i < attackSamples ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attackSamples) : 1;
    const decay = Math.exp(-norm * 3.8);
    const tailFade = norm > 0.8 ? (1 - norm) / 0.2 : 1;
    const env = attack * decay * tailFade;

    const w = 2 * Math.PI * freqHz * t;
    const fundamental = Math.sin(w);
    const overtone2 = Math.sin(w * 2) * warmth * Math.exp(-norm * 7.5);
    const overtone3 = Math.sin(w * 3) * (warmth * 0.22) * Math.exp(-norm * 10.0);

    buffer[idx] += (fundamental + overtone2 + overtone3) * env * volume;
  }
}

/**
 * Gera um woosh arejado e suave usando ruído filtrado por passa-banda com varredura de frequência.
 */
function makeWoosh(durationSec, startFreq, endFreq, toneStart, toneEnd) {
  const length = Math.floor(durationSec * SAMPLE_RATE);
  const buf = new Float32Array(length);

  // PRNG determinístico para som consistente a cada execução
  let seed = 42197;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // Estado do filtro passa-banda SVF (Chamberlin)
  let low = 0;
  let band = 0;
  let phase = 0;

  for (let i = 0; i < length; i++) {
    const norm = i / length;
    const env = Math.sin(Math.PI * Math.pow(norm, 0.78));

    const cutoff = startFreq * Math.pow(endFreq / startFreq, norm);
    const f = Math.min(0.65, (2 * Math.sin((Math.PI * cutoff) / SAMPLE_RATE)));
    const q = 0.55; // ressonância suave e arejada

    const noise = nextRand();
    low += f * band;
    const high = noise - low - q * band;
    band += f * high;

    // Leve sussurro tonal acompanhando a direção do woosh
    const toneFreq = toneStart * Math.pow(toneEnd / toneStart, norm);
    phase += (2 * Math.PI * toneFreq) / SAMPLE_RATE;
    const whisperTone = Math.sin(phase) * 0.24;

    buf[i] = (band * 0.85 + whisperTone) * env * 0.85;
  }
  return buf;
}

/**
 * 1) Bolha suave ao clicar na atividade do mapa (~115ms)
 */
function makeBubbleSound() {
  const durationSec = 0.115;
  const buf = new Float32Array(Math.floor(durationSec * SAMPLE_RATE));
  let phase = 0;

  for (let i = 0; i < buf.length; i++) {
    const norm = i / buf.length;
    const freq = 310 * Math.pow(2.45, norm);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;

    const env = Math.sin(Math.PI * Math.pow(norm, 0.7)) * Math.exp(-norm * 2.4);
    const sample = Math.sin(phase) + 0.1 * Math.sin(phase * 2);
    buf[i] = sample * env * 0.45;
  }
  return buf;
}

/**
 * 2) Ascendente suave ao acertar pergunta (~250ms): E5 -> A5
 */
function makeCorrectSound() {
  const buf = new Float32Array(Math.floor(0.28 * SAMPLE_RATE));
  addSoftNote(buf, 0.0, 0.15, 659.25, 0.36, 0.12); // E5
  addSoftNote(buf, 0.075, 0.2, 880.0, 0.44, 0.14); // A5
  return buf;
}

/**
 * 3) Descendente suave ao errar pergunta (~320ms): E4 -> C4
 */
function makeWrongSound() {
  const buf = new Float32Array(Math.floor(0.34 * SAMPLE_RATE));
  addSoftNote(buf, 0.0, 0.17, 329.63, 0.38, 0.08); // E4
  addSoftNote(buf, 0.11, 0.22, 261.63, 0.42, 0.07); // C4
  return buf;
}

/**
 * 4) Ascendente mais encorpado ao iniciar a leitura do dia (~490ms): C5 -> E5 -> G5 -> C6
 */
function makeStartReadingSound() {
  const buf = new Float32Array(Math.floor(0.52 * SAMPLE_RATE));
  addSoftNote(buf, 0.0, 0.19, 523.25, 0.3, 0.12); // C5
  addSoftNote(buf, 0.085, 0.2, 659.25, 0.34, 0.12); // E5
  addSoftNote(buf, 0.17, 0.22, 783.99, 0.38, 0.13); // G5
  addSoftNote(buf, 0.255, 0.26, 1046.5, 0.42, 0.14); // C6
  return buf;
}

/**
 * 5) Pequeno jingle suave ao concluir a tarefa (~960ms)
 */
function makeCompleteJingle() {
  const buf = new Float32Array(Math.floor(0.98 * SAMPLE_RATE));
  addSoftNote(buf, 0.0, 0.17, 523.25, 0.3, 0.12); // C5
  addSoftNote(buf, 0.1, 0.17, 659.25, 0.32, 0.12); // E5
  addSoftNote(buf, 0.2, 0.19, 783.99, 0.35, 0.13); // G5
  addSoftNote(buf, 0.31, 0.19, 987.77, 0.34, 0.13); // B5
  // Acorde final quente e macio
  addSoftNote(buf, 0.42, 0.54, 523.25, 0.22, 0.1); // C5
  addSoftNote(buf, 0.42, 0.54, 783.99, 0.22, 0.1); // G5
  addSoftNote(buf, 0.42, 0.54, 1046.5, 0.34, 0.12); // C6
  addSoftNote(buf, 0.46, 0.5, 1318.51, 0.16, 0.08); // E6
  return buf;
}

/**
 * 6) Woosh ascendente ao clicar em "Li o texto — responder 10 perguntas" (~260ms)
 */
function makeWooshUpSound() {
  const buf = makeWoosh(0.27, 360, 1450, 380, 760);
  // Pequeno brilho suave no final do woosh
  addSoftNote(buf, 0.14, 0.12, 783.99, 0.18, 0.08); // G5 discreto
  return buf;
}

/**
 * 7) Woosh descendente ao clicar nos botões X superiores de voltar (~230ms)
 */
function makeWooshDownSound() {
  return makeWoosh(0.23, 1250, 300, 560, 290);
}

/**
 * 8) Opção "Continuar respondendo" (desistiu de sair e ficou): aceno positivo suave (~210ms)
 */
function makeDialogStaySound() {
  const buf = new Float32Array(Math.floor(0.22 * SAMPLE_RATE));
  addSoftNote(buf, 0.0, 0.11, 587.33, 0.32, 0.1); // D5
  addSoftNote(buf, 0.065, 0.15, 783.99, 0.38, 0.12); // G5
  return buf;
}

/**
 * 9) Opção "Sair mesmo assim" (confirmou saída): tom suave de encerramento (~250ms)
 */
function makeDialogExitSound() {
  const buf = makeWoosh(0.24, 780, 260, 420, 240);
  addSoftNote(buf, 0.0, 0.12, 392.0, 0.26, 0.06); // G4
  addSoftNote(buf, 0.08, 0.16, 293.66, 0.3, 0.06); // D4
  return buf;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const files = [
  ['bubble.wav', makeBubbleSound()],
  ['correct.wav', makeCorrectSound()],
  ['wrong.wav', makeWrongSound()],
  ['start_reading.wav', makeStartReadingSound()],
  ['complete.wav', makeCompleteJingle()],
  ['woosh_up.wav', makeWooshUpSound()],
  ['woosh_down.wav', makeWooshDownSound()],
  ['dialog_stay.wav', makeDialogStaySound()],
  ['dialog_exit.wav', makeDialogExitSound()],
];

for (const [name, samples] of files) {
  const fullPath = path.join(OUT_DIR, name);
  writeWavMono16(fullPath, samples);
  const sizeKb = (fs.statSync(fullPath).size / 1024).toFixed(1);
  console.log(`Gerado: ${name} (${sizeKb} KB)`);
}

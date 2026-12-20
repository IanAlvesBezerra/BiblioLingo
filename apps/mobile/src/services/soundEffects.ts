import { Asset } from 'expo-asset';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';
import { useAppStore } from '@/src/store/useAppStore';

export type SoundEffectName =
  | 'bubble'
  | 'start_reading'
  | 'correct'
  | 'wrong'
  | 'complete'
  | 'woosh_up'
  | 'woosh_down'
  | 'dialog_stay'
  | 'dialog_exit';

const SOUND_SOURCES: Record<SoundEffectName, number> = {
  bubble: require('@/assets/sounds/bubble.wav'),
  start_reading: require('@/assets/sounds/start_reading.wav'),
  correct: require('@/assets/sounds/correct.wav'),
  wrong: require('@/assets/sounds/wrong.wav'),
  complete: require('@/assets/sounds/complete.wav'),
  woosh_up: require('@/assets/sounds/woosh_up.wav'),
  woosh_down: require('@/assets/sounds/woosh_down.wav'),
  dialog_stay: require('@/assets/sounds/dialog_stay.wav'),
  dialog_exit: require('@/assets/sounds/dialog_exit.wav'),
};

/**
 * Causa-raiz corrigida:
 * No Android, cada `AudioPlayer` do `expo-audio` instancia um `ExoPlayer` + `MediaSession` +
 * `AudioTrack` nativos. Criar muitos players simultâneos (ex.: 9-13) estoura o limite de
 * AudioTracks simultâneos do Android, silenciando todos os sons criados depois dos primeiros.
 *
 * Solução:
 * 1) Pré-baixar todos os 9 `.wav` uma única vez para cache local (`file://`) via `expo-asset`;
 * 2) Compartilhar apenas 2 instâncias leves de `AudioPlayer` em round-robin para o app todo;
 * 3) Usar `pause() -> replace(localUri) -> play()` para resetar o ExoPlayer a 0s sem falha.
 */
const SHARED_PLAYER_COUNT = 2;

const sharedPlayers: AudioPlayer[] = [];
const cachedLocalUris: Partial<Record<SoundEffectName, string>> = {};
let playerCursor = 0;
let audioModeConfigured = false;
let preloadStarted = false;

async function ensureAudioMode(): Promise<void> {
  if (audioModeConfigured) return;
  audioModeConfigured = true;
  try {
    await setAudioModeAsync({
      // No Android segue o volume de mídia mesmo se o toque estiver no vibracall;
      // no iOS respeita a chave física de silencioso.
      playsInSilentMode: Platform.OS === 'android',
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Ignora em plataformas onde audio mode não se aplica (ex.: Web)
  }
}

function ensureSharedPlayers(): AudioPlayer[] {
  if (sharedPlayers.length > 0) return sharedPlayers;

  try {
    for (let i = 0; i < SHARED_PLAYER_COUNT; i++) {
      const player = createAudioPlayer(null, {
        keepAudioSessionActive: false,
        updateInterval: 250,
      });
      player.volume = 0.9;
      sharedPlayers.push(player);
    }
  } catch {
    // Sem suporte de áudio no ambiente atual
  }
  return sharedPlayers;
}

async function cacheSoundAsset(name: SoundEffectName): Promise<string | null> {
  if (cachedLocalUris[name]) return cachedLocalUris[name]!;

  try {
    const asset = Asset.fromModule(SOUND_SOURCES[name]);
    await asset.downloadAsync();
    const uri = asset.localUri ?? asset.uri;
    if (uri) {
      cachedLocalUris[name] = uri;
      return uri;
    }
  } catch {
    // Fallback para module ID
  }
  return null;
}

export function preloadSoundEffects(): void {
  if (preloadStarted) return;
  preloadStarted = true;

  ensureAudioMode().catch(() => {});
  ensureSharedPlayers();

  // Baixa os 9 arquivos locais em paralelo (total ~275 KB) sem criar ExoPlayers extras
  (Object.keys(SOUND_SOURCES) as SoundEffectName[]).forEach((name) => {
    cacheSoundAsset(name).catch(() => {});
  });
}

export function playSoundEffect(name: SoundEffectName): void {
  const enabled = useAppStore.getState().settings.sound_effects_enabled;
  if (!enabled) return;

  ensureAudioMode().catch(() => {});
  const players = ensureSharedPlayers();
  if (players.length === 0) return;

  const player = players[playerCursor % players.length];
  playerCursor = (playerCursor + 1) % players.length;

  const localUri = cachedLocalUris[name];
  if (!localUri) {
    // Se o usuário tocar nos primeiros milissegundos antes do cache terminar, já inicia cache
    cacheSoundAsset(name).catch(() => {});
  }

  const source = localUri ? { uri: localUri } : SOUND_SOURCES[name];

  try {
    player.pause();
    player.replace(source);
    player.play();
  } catch {
    // Nunca interromper a navegação/UX caso o sistema bloqueie reprodução
  }
}

export const playBubbleSound = () => playSoundEffect('bubble');
export const playStartReadingSound = () => playSoundEffect('start_reading');
export const playCorrectSound = () => playSoundEffect('correct');
export const playWrongSound = () => playSoundEffect('wrong');
export const playCompleteJingle = () => playSoundEffect('complete');
export const playWooshUpSound = () => playSoundEffect('woosh_up');
export const playWooshDownSound = () => playSoundEffect('woosh_down');
export const playDialogStaySound = () => playSoundEffect('dialog_stay');
export const playDialogExitSound = () => playSoundEffect('dialog_exit');

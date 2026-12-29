import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { getSupabaseClient } from '@/src/services/supabaseClient';

/**
 * Dimensão e compressão agressivas pensadas para avatares circulares pequenos
 * (48–72 dp) e listagens futuras de amigos com consumo mínimo de Storage e banda.
 * 160x160 @ JPEG 0.35 gera tipicamente ~4 a 10 KB por foto.
 */
const AVATAR_SIZE_PX = 160;
const AVATAR_JPEG_COMPRESS = 0.35;
const AVATAR_DECODE_MAX_PX = 640;

export interface AvatarUploadResult {
  ok: boolean;
  publicUrl?: string;
  cancelled?: boolean;
  errorMessage?: string;
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i += 1) {
    lookup[chars.charCodeAt(i)] = i;
  }

  let padding = 0;
  if (cleaned.endsWith('==')) padding = 2;
  else if (cleaned.endsWith('=')) padding = 1;

  const byteLength = Math.floor((cleaned.length * 3) / 4) - padding;
  const bytes = new Uint8Array(byteLength);

  let byteIdx = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = lookup[cleaned.charCodeAt(i)];
    const b = lookup[cleaned.charCodeAt(i + 1)];
    const c = lookup[cleaned.charCodeAt(i + 2)];
    const d = lookup[cleaned.charCodeAt(i + 3)];

    const triplet = (a << 18) | (b << 12) | (c << 6) | d;
    if (byteIdx < byteLength) bytes[byteIdx++] = (triplet >> 16) & 0xff;
    if (byteIdx < byteLength) bytes[byteIdx++] = (triplet >> 8) & 0xff;
    if (byteIdx < byteLength) bytes[byteIdx++] = triplet & 0xff;
  }

  return bytes;
}

/**
 * Seleciona uma foto da galeria ou câmera, recorta para 1:1 centralizado,
 * redimensiona para 160x160 com alta compressão JPEG e faz upload no bucket `avatars`
 * sob a pasta `<user_id>/avatar.jpg` (pronto para exibição em listas de amigos).
 */
export async function pickCompressAndUploadAvatar(
  source: 'library' | 'camera'
): Promise<AvatarUploadResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Serviço em nuvem não configurado.' };
  }

  const { data: sessionData } = await client.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) {
    return {
      ok: false,
      errorMessage: 'Entre na sua conta para salvar uma foto personalizada na nuvem.',
    };
  }

  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        return {
          ok: false,
          errorMessage: 'Permita o acesso à câmera nas configurações para tirar sua foto.',
        };
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        return {
          ok: false,
          errorMessage: 'Permita o acesso às fotos nas configurações para escolher uma imagem.',
        };
      }
    }

    const pickerOptions: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      exif: false,
    };

    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(pickerOptions)
        : await ImagePicker.launchImageLibraryAsync(pickerOptions);

    if (picked.canceled || !picked.assets?.[0]?.uri) {
      return { ok: false, cancelled: true };
    }

    const asset = picked.assets[0];
    const ctx = ImageManipulator.manipulate(asset.uri, {
      maxWidth: AVATAR_DECODE_MAX_PX,
      maxHeight: AVATAR_DECODE_MAX_PX,
    });

    // Garante recorte quadrado 1:1 mesmo em aparelhos cujo cropper não fixa proporção
    const renderedOriginal = await ctx.renderAsync();
    const w = renderedOriginal.width;
    const h = renderedOriginal.height;

    const finalCtx = ImageManipulator.manipulate(renderedOriginal);
    if (w > 0 && h > 0 && w !== h) {
      const side = Math.min(w, h);
      finalCtx.crop({
        originX: Math.floor((w - side) / 2),
        originY: Math.floor((h - side) / 2),
        width: side,
        height: side,
      });
    }
    finalCtx.resize({ width: AVATAR_SIZE_PX, height: AVATAR_SIZE_PX });

    const resizedRef = await finalCtx.renderAsync();
    const saved = await resizedRef.saveAsync({
      format: SaveFormat.JPEG,
      compress: AVATAR_JPEG_COMPRESS,
      base64: true,
    });

    if (!saved.base64) {
      return { ok: false, errorMessage: 'Não foi possível processar a imagem selecionada.' };
    }

    const bytes = decodeBase64ToUint8Array(saved.base64);
    const storagePath = `${user.id}/avatar.jpg`;

    const { error: uploadError } = await client.storage
      .from('avatars')
      .upload(storagePath, bytes, {
        contentType: 'image/jpeg',
        upsert: true,
        cacheControl: '3600',
      });

    if (uploadError) {
      return {
        ok: false,
        errorMessage: `Não foi possível enviar a foto: ${uploadError.message}`,
      };
    }

    const { data: urlData } = client.storage.from('avatars').getPublicUrl(storagePath);
    const cacheBustedUrl = `${urlData.publicUrl}?v=${Date.now()}`;

    return {
      ok: true,
      publicUrl: cacheBustedUrl,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        err instanceof Error ? err.message : 'Não foi possível atualizar sua foto de perfil.',
    };
  }
}

/**
 * Remove a foto personalizada `<user_id>/avatar.jpg` do bucket `avatars`
 * quando o usuário troca para iniciais, avatar ilustrado ou foto do Google.
 */
export async function removeUploadedAvatar(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const { data: sessionData } = await client.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return;

    await client.storage.from('avatars').remove([`${userId}/avatar.jpg`]);
  } catch {
    // Melhor esforço — nunca bloqueia a troca de avatar local
  }
}

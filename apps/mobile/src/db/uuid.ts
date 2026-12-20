/**
 * Gera UUID v4 compatível com React Native (sem depender de polyfills extras)
 * para manter todas as entidades prontas para sincronização em nuvem futura.
 */
export function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

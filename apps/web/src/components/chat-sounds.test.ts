import { describe, expect, it } from 'vitest';
import { soundFor, type ChatSnapshot } from './chat-sounds';

const snap = (unreadCount: number, alerts: string[] = []): ChatSnapshot => ({ unreadCount, alerts });

describe('soundFor', () => {
  it('la primera carga no suena', () => {
    expect(soundFor(null, snap(3, ['conv_1']))).toBeNull();
  });

  it('una alerta #Reclutador nueva suena como notificación aunque suban los no leídos', () => {
    expect(soundFor(snap(0), snap(1, ['conv_1']))).toBe('notification');
    expect(soundFor(snap(1, ['conv_1']), snap(3, ['conv_1', 'conv_2']))).toBe('notification');
  });

  it('más no leídos sin alerta nueva suena como mensaje', () => {
    expect(soundFor(snap(1), snap(2))).toBe('message');
    expect(soundFor(snap(1, ['conv_1']), snap(2, ['conv_1']))).toBe('message');
  });

  it('igual o menos no leídos no suena', () => {
    expect(soundFor(snap(2), snap(2))).toBeNull();
    expect(soundFor(snap(3), snap(1))).toBeNull();
  });

  it('una alerta que ya existía no vuelve a sonar como notificación', () => {
    expect(soundFor(snap(1, ['conv_1']), snap(1, ['conv_1']))).not.toBe('notification');
    expect(soundFor(snap(1, ['conv_1', 'conv_2']), snap(1, ['conv_2']))).toBeNull();
  });
});

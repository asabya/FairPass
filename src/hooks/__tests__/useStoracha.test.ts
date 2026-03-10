import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mock storacha module
vi.mock('../../lib/storacha', () => ({
  initStoracha: vi.fn(),
  saveCredentials: vi.fn(),
  loadCredentials: vi.fn(() => null),
  isConfigured: vi.fn(() => false),
  getVaultCid: vi.fn(() => null),
}));

import { useStoracha } from '../useStoracha';
import * as storacha from '../../lib/storacha';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(storacha.isConfigured).mockReturnValue(false);
});

describe('useStoracha', () => {
  it('initial state: configured from isConfigured()', () => {
    vi.mocked(storacha.isConfigured).mockReturnValue(true);
    const { result } = renderHook(() => useStoracha());
    expect(result.current.configured).toBe(true);
    expect(result.current.connecting).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('connect success: calls initStoracha + saveCredentials, sets configured=true', async () => {
    vi.mocked(storacha.initStoracha).mockResolvedValue(undefined);

    const { result } = renderHook(() => useStoracha());
    expect(result.current.configured).toBe(false);

    await act(async () => {
      await result.current.connect('mykey', 'myproof', 'did:key:z123');
    });

    expect(storacha.initStoracha).toHaveBeenCalledWith('mykey', 'myproof');
    expect(storacha.saveCredentials).toHaveBeenCalledWith(
      'mykey',
      'myproof',
      'did:key:z123',
    );
    expect(result.current.configured).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('connect failure: sets error', async () => {
    vi.mocked(storacha.initStoracha).mockRejectedValue(
      new Error('Connection failed'),
    );

    const { result } = renderHook(() => useStoracha());

    await act(async () => {
      await result.current.connect('badkey', 'badproof', 'did:key:z999');
    });

    expect(result.current.configured).toBe(false);
    expect(result.current.error).toBe('Connection failed');
  });

  it('isConfigured delegates to storacha module', () => {
    vi.mocked(storacha.isConfigured).mockReturnValue(true);
    const { result } = renderHook(() => useStoracha());
    expect(result.current.isConfigured()).toBe(true);
  });
});

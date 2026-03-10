import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mock webauthn module
vi.mock('../../lib/webauthn', () => ({
  register: vi.fn(),
  login: vi.fn(),
  isWebAuthnSupported: vi.fn(() => true),
  isPRFSupported: vi.fn(async () => true),
  deriveDID: vi.fn(),
}));

// Mock fhe module
vi.mock('../../lib/fhe', () => ({
  initFHE: vi.fn(),
  destroy: vi.fn(),
  isInitialized: vi.fn(() => false),
}));

import { useAuth } from '../useAuth';
import * as webauthn from '../../lib/webauthn';
import * as fhe from '../../lib/fhe';

const mockSeed = new Uint8Array(32).fill(42);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('useAuth', () => {
  it('initial state: status=initial, seed=null', () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.status).toBe('initial');
    expect(result.current.seed).toBeNull();
    expect(result.current.fheProgress).toBe(0);
    expect(result.current.error).toBeNull();
  });

  it('register transitions: initial -> registering -> authenticated', async () => {
    vi.mocked(webauthn.register).mockResolvedValue({
      credentialId: 'cred-123',
      seed: mockSeed,
    });
    vi.mocked(fhe.initFHE).mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.register('testuser');
    });

    expect(result.current.status).toBe('authenticated');
    expect(result.current.seed).toBe(mockSeed);
    expect(result.current.fheProgress).toBe(100);
  });

  it('login transitions: initial -> logging-in -> authenticated', async () => {
    vi.mocked(webauthn.login).mockResolvedValue({ seed: mockSeed });
    vi.mocked(fhe.initFHE).mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.login();
    });

    expect(result.current.status).toBe('authenticated');
    expect(result.current.seed).toBe(mockSeed);
  });

  it('error handling: WebAuthn failure -> status=error', async () => {
    vi.mocked(webauthn.register).mockRejectedValue(new Error('WebAuthn failed'));

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.register('testuser');
    });

    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('WebAuthn failed');
    expect(result.current.seed).toBeNull();
  });

  it('logout: authenticated -> initial, seed cleared', async () => {
    vi.mocked(webauthn.login).mockResolvedValue({ seed: mockSeed });
    vi.mocked(fhe.initFHE).mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.login();
    });
    expect(result.current.status).toBe('authenticated');

    act(() => {
      result.current.logout();
    });

    expect(result.current.status).toBe('initial');
    expect(result.current.seed).toBeNull();
    expect(fhe.destroy).toHaveBeenCalled();
  });

  it('fheProgress updates during init', async () => {
    vi.mocked(webauthn.register).mockResolvedValue({
      credentialId: 'cred-123',
      seed: mockSeed,
    });
    vi.mocked(fhe.initFHE).mockImplementation(async (_seed, onProgress) => {
      onProgress?.(50);
      onProgress?.(100);
    });

    const { result } = renderHook(() => useAuth());

    await act(async () => {
      await result.current.register('testuser');
    });

    expect(result.current.fheProgress).toBe(100);
  });

  it('isSetupComplete checks localStorage', () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.isSetupComplete()).toBe(false);

    localStorage.setItem('fairpass:credentialId', 'cred-123');
    localStorage.setItem('fairpass:storacha:credentials', '{}');
    expect(result.current.isSetupComplete()).toBe(true);
  });
});

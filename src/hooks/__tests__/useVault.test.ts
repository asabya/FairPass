import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mockVault = {
  version: 1,
  passwords: {
    'pw-1': {
      id: 'pw-1',
      domain: 'example.com',
      username: 'alice',
      password: 'secret',
      description: 'Test',
      isStarred: false,
      createdAt: 1000,
      updatedAt: 1000,
    },
  },
  notes: {},
  updatedAt: 1000,
};

// Mock vault module
vi.mock('../../lib/vault', () => ({
  loadVault: vi.fn(),
  saveVault: vi.fn(),
  addPassword: vi.fn(),
  updatePassword: vi.fn(),
  deletePassword: vi.fn(),
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
  searchPasswords: vi.fn(),
  searchNotes: vi.fn(),
  importCSV: vi.fn(),
  exportCSV: vi.fn(),
  exportJSON: vi.fn(),
}));

import { useVault } from '../useVault';
import * as vaultLib from '../../lib/vault';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useVault', () => {
  it('initial state: vault=null, loading=false', () => {
    const { result } = renderHook(() => useVault());
    expect(result.current.vault).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.syncing).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('load() sets loading then populates vault', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    expect(result.current.vault).toEqual(mockVault);
    expect(result.current.loading).toBe(false);
  });

  it('addPassword delegates to vault module and saves', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);
    const updatedVault = { ...mockVault, version: 2 };
    vi.mocked(vaultLib.addPassword).mockReturnValue(updatedVault);
    vi.mocked(vaultLib.saveVault).mockResolvedValue(undefined);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    await act(async () => {
      await result.current.addPassword({
        domain: 'new.com',
        username: 'bob',
        password: 'pw',
        description: 'New',
        isStarred: false,
      });
    });

    expect(vaultLib.addPassword).toHaveBeenCalledWith(mockVault, {
      domain: 'new.com',
      username: 'bob',
      password: 'pw',
      description: 'New',
      isStarred: false,
    });
    expect(vaultLib.saveVault).toHaveBeenCalledWith(updatedVault);
  });

  it('updatePassword delegates correctly', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);
    const updatedVault = { ...mockVault, version: 2 };
    vi.mocked(vaultLib.updatePassword).mockReturnValue(updatedVault);
    vi.mocked(vaultLib.saveVault).mockResolvedValue(undefined);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    await act(async () => {
      await result.current.updatePassword('pw-1', { username: 'newuser' });
    });

    expect(vaultLib.updatePassword).toHaveBeenCalledWith(mockVault, 'pw-1', {
      username: 'newuser',
    });
  });

  it('deletePassword delegates correctly', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);
    const updatedVault = { ...mockVault, passwords: {} };
    vi.mocked(vaultLib.deletePassword).mockReturnValue(updatedVault);
    vi.mocked(vaultLib.saveVault).mockResolvedValue(undefined);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    await act(async () => {
      await result.current.deletePassword('pw-1');
    });

    expect(vaultLib.deletePassword).toHaveBeenCalledWith(mockVault, 'pw-1');
  });

  it('operations on null vault are no-ops', async () => {
    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.addPassword({
        domain: 'x.com',
        username: 'x',
        password: 'x',
        description: 'x',
        isStarred: false,
      });
    });

    expect(vaultLib.addPassword).not.toHaveBeenCalled();
    expect(vaultLib.saveVault).not.toHaveBeenCalled();
  });

  it('searchPasswords delegates to vault module', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);
    vi.mocked(vaultLib.searchPasswords).mockReturnValue([
      mockVault.passwords['pw-1']!,
    ]);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    const results = result.current.searchPasswords('example');
    expect(vaultLib.searchPasswords).toHaveBeenCalledWith(mockVault, 'example');
    expect(results).toHaveLength(1);
  });

  it('importCSV delegates and saves', async () => {
    vi.mocked(vaultLib.loadVault).mockResolvedValue(mockVault);
    const updatedVault = { ...mockVault, version: 2 };
    vi.mocked(vaultLib.importCSV).mockReturnValue(updatedVault);
    vi.mocked(vaultLib.saveVault).mockResolvedValue(undefined);

    const { result } = renderHook(() => useVault());

    await act(async () => {
      await result.current.load();
    });

    await act(async () => {
      await result.current.importCSV('description,domain,username,password\nTest,test.com,user,pw');
    });

    expect(vaultLib.importCSV).toHaveBeenCalled();
    expect(vaultLib.saveVault).toHaveBeenCalledWith(updatedVault);
  });
});

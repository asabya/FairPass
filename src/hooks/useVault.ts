/**
 * useVault — React hook for vault state and CRUD operations.
 *
 * Wraps the vault library functions with React state, tracking loading/syncing
 * status and surfacing errors.
 */

import { useState, useCallback } from 'react';
import type { Vault, PasswordEntry, NoteEntry } from '../types/index.ts';
import * as vaultLib from '../lib/vault.ts';

// ── Types ─────────────────────────────────────────────────────────────────────

interface VaultState {
  vault: Vault | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useVault() {
  const [state, setState] = useState<VaultState>({
    vault: null,
    loading: false,
    syncing: false,
    error: null,
  });

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Persist vault changes: update local state optimistically, then save.
   */
  const persist = useCallback(async (updated: Vault): Promise<void> => {
    setState((s) => ({ ...s, vault: updated, syncing: true }));
    try {
      await vaultLib.saveVault(updated);
    } catch (err) {
      setState((s) => ({
        ...s,
        error: err instanceof Error ? err.message : String(err),
      }));
    } finally {
      setState((s) => ({ ...s, syncing: false }));
    }
  }, []);

  // ── Load ────────────────────────────────────────────────────────────────────

  const load = useCallback(async (): Promise<void> => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const vault = await vaultLib.loadVault();
      setState({ vault, loading: false, syncing: false, error: null });
    } catch (err) {
      setState((s) => ({
        ...s,
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      }));
    }
  }, []);

  // ── Password operations ──────────────────────────────────────────────────────

  const addPassword = useCallback(
    async (entry: Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.addPassword(state.vault, entry);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const updatePassword = useCallback(
    async (id: string, updates: Partial<PasswordEntry>): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.updatePassword(state.vault, id, updates);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const deletePassword = useCallback(
    async (id: string): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.deletePassword(state.vault, id);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const searchPasswords = useCallback(
    (query: string): PasswordEntry[] => {
      if (!state.vault) return [];
      return vaultLib.searchPasswords(state.vault, query);
    },
    [state.vault],
  );

  // ── Note operations ──────────────────────────────────────────────────────────

  const addNote = useCallback(
    async (entry: Omit<NoteEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.addNote(state.vault, entry);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<NoteEntry>): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.updateNote(state.vault, id, updates);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const deleteNote = useCallback(
    async (id: string): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.deleteNote(state.vault, id);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const searchNotes = useCallback(
    (query: string): NoteEntry[] => {
      if (!state.vault) return [];
      return vaultLib.searchNotes(state.vault, query);
    },
    [state.vault],
  );

  // ── Import / Export ──────────────────────────────────────────────────────────

  const importCSV = useCallback(
    async (content: string): Promise<void> => {
      if (!state.vault) return;
      const updated = vaultLib.importCSV(state.vault, content);
      await persist(updated);
    },
    [state.vault, persist],
  );

  const exportCSV = useCallback((): string => {
    if (!state.vault) return '';
    return vaultLib.exportCSV(state.vault);
  }, [state.vault]);

  const exportJSON = useCallback((): string => {
    if (!state.vault) return '';
    return vaultLib.exportJSON(state.vault);
  }, [state.vault]);

  // ── Push to Storacha ───────────────────────────────────────────────────────

  const pushToStoracha = useCallback(async (): Promise<void> => {
    try {
      await vaultLib.pushToStoracha();
    } catch (err) {
      console.error('[useVault] pushToStoracha failed:', err);
    }
  }, []);

  // ── Return ───────────────────────────────────────────────────────────────────

  return {
    vault: state.vault,
    loading: state.loading,
    syncing: state.syncing,
    error: state.error,

    load,
    pushToStoracha,

    addPassword,
    updatePassword,
    deletePassword,
    searchPasswords,

    addNote,
    updateNote,
    deleteNote,
    searchNotes,

    importCSV,
    exportCSV,
    exportJSON,
  };
}

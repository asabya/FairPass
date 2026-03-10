/**
 * StorachaSettings — Modal for viewing/editing Storacha storage credentials.
 */

import { useState, useCallback } from 'react';
import { Settings, RefreshCw, Unplug, Copy, X, Check, Pencil } from 'lucide-react';
import * as storacha from '../lib/storacha';

interface StorachaSettingsProps {
  configured: boolean;
  connected: boolean;
  connecting: boolean;
  error: string | null;
  lastSyncTime: number | null;
  onConnect: (key: string, proof: string, spaceDID: string) => Promise<void>;
  onDisconnect: () => void;
  onSyncNow: () => void;
  onClose: () => void;
}

function maskValue(value: string): string {
  if (value.length <= 8) return '••••••••';
  return '•'.repeat(value.length - 8) + value.slice(-8);
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function truncateCid(cid: string): string {
  if (cid.length <= 16) return cid;
  return `${cid.slice(0, 8)}…${cid.slice(-8)}`;
}

export default function StorachaSettings({
  configured,
  connected,
  connecting,
  error,
  lastSyncTime,
  onConnect,
  onDisconnect,
  onSyncNow,
  onClose,
}: StorachaSettingsProps) {
  const [editMode, setEditMode] = useState(false);
  const [editKey, setEditKey] = useState('');
  const [editProof, setEditProof] = useState('');
  const [editSpaceDID, setEditSpaceDID] = useState('');
  const [copiedCid, setCopiedCid] = useState(false);
  const [saving, setSaving] = useState(false);

  const credentials = storacha.loadCredentials();
  const vaultCid = storacha.getVaultCid();

  const handleCopyCid = useCallback(async () => {
    if (!vaultCid) return;
    await navigator.clipboard.writeText(vaultCid);
    setCopiedCid(true);
    setTimeout(() => setCopiedCid(false), 2000);
  }, [vaultCid]);

  const handleEditToggle = () => {
    if (!editMode && credentials) {
      setEditKey(credentials.key);
      setEditProof(credentials.proof);
      setEditSpaceDID(credentials.spaceDID);
    }
    setEditMode((v) => !v);
  };

  const handleSaveCredentials = async () => {
    if (!editKey.trim() || !editProof.trim() || !editSpaceDID.trim()) return;
    setSaving(true);
    try {
      onDisconnect();
      await onConnect(editKey.trim(), editProof.trim(), editSpaceDID.trim());
      setEditMode(false);
    } finally {
      setSaving(false);
    }
  };

  const statusColor = !configured
    ? 'bg-gray-500'
    : connected
    ? 'bg-green-400'
    : 'bg-amber-400';

  const statusText = !configured
    ? 'Not configured'
    : connecting
    ? 'Connecting…'
    : connected
    ? 'Connected'
    : 'Disconnected';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-gray-900 rounded-2xl border border-gray-800 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-gray-400" />
            <h2 className="text-lg font-semibold text-white">Storage Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Status */}
          <div className="flex items-center gap-3">
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${statusColor}`} />
            <span className="text-sm text-gray-200">{statusText}</span>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-900/30 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* Credentials (read-only) */}
          {credentials && !editMode && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Credentials
              </p>
              <div className="space-y-2">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Agent Key</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-400 font-mono truncate">
                    {maskValue(credentials.key)}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Proof</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-400 font-mono truncate">
                    {maskValue(credentials.proof)}
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Space DID</label>
                  <div className="bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-400 font-mono truncate">
                    {maskValue(credentials.spaceDID)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Edit mode — also shown when not configured */}
          {(editMode || !configured) && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Edit Credentials
              </p>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Agent Key</label>
                <textarea
                  value={editKey}
                  onChange={(e) => setEditKey(e.target.value)}
                  rows={2}
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white font-mono placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  placeholder="Base64-encoded Ed25519 key"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Proof</label>
                <textarea
                  value={editProof}
                  onChange={(e) => setEditProof(e.target.value)}
                  rows={2}
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white font-mono placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  placeholder="Base64-encoded CAR delegation"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Space DID</label>
                <textarea
                  value={editSpaceDID}
                  onChange={(e) => setEditSpaceDID(e.target.value)}
                  rows={1}
                  className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white font-mono placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  placeholder="did:key:..."
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleSaveCredentials}
                  disabled={saving || !editKey.trim() || !editProof.trim() || !editSpaceDID.trim()}
                  className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  onClick={() => configured ? setEditMode(false) : onClose()}
                  className="px-4 py-2 rounded-xl text-gray-300 hover:text-white bg-gray-800 hover:bg-gray-700 transition-colors text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Info row: Vault CID + Last Sync */}
          {(vaultCid || lastSyncTime) && (
            <div className="flex flex-wrap gap-4 text-sm">
              {vaultCid && (
                <div className="flex items-center gap-2">
                  <span className="text-gray-500">Vault CID:</span>
                  <span className="text-gray-300 font-mono">{truncateCid(vaultCid)}</span>
                  <button
                    onClick={handleCopyCid}
                    className="text-gray-400 hover:text-white transition-colors"
                    title="Copy CID"
                  >
                    {copiedCid ? (
                      <Check className="w-3.5 h-3.5 text-green-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
              {lastSyncTime && (
                <div className="flex items-center gap-2">
                  <span className="text-gray-500">Last sync:</span>
                  <span className="text-gray-300">{formatRelativeTime(lastSyncTime)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-800">
          <div className="flex items-center gap-2">
            <button
              onClick={onSyncNow}
              disabled={!connected}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl px-4 py-2 text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Sync Now
            </button>
            {configured && !editMode && (
              <button
                onClick={handleEditToggle}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-gray-300 hover:text-white bg-gray-800 hover:bg-gray-700 transition-colors text-sm font-medium"
              >
                <Pencil className="w-4 h-4" />
                Edit Credentials
              </button>
            )}
          </div>
          {configured && (
            <button
              onClick={onDisconnect}
              className="flex items-center gap-2 text-red-400 hover:text-red-300 transition-colors text-sm font-medium"
            >
              <Unplug className="w-4 h-4" />
              Disconnect
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

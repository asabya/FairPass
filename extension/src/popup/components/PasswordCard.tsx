import { useState } from 'react';
import type { PasswordEntry } from '@shared/types/index';

interface PasswordCardProps {
  entry: PasswordEntry;
  isCurrentDomain: boolean;
  onAutofill: () => void;
  onCopyUsername: () => void;
  onCopyPassword: () => void;
}

function extractHostname(domain: string): string {
  try {
    const withProtocol = domain.includes('://') ? domain : `https://${domain}`;
    return new URL(withProtocol).hostname;
  } catch {
    return domain.replace(/^https?:\/\//, '').split('/')[0];
  }
}

function ServiceIcon({ domain }: { domain: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const hostname = extractHostname(domain);
  const letter = hostname.charAt(0);

  return (
    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700/50 flex items-center justify-center overflow-hidden flex-shrink-0">
      {!imgFailed ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=32`}
          alt={`${hostname} icon`}
          className="w-5 h-5"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span className="text-indigo-300 font-bold text-xs uppercase">
          {letter}
        </span>
      )}
    </div>
  );
}

export default function PasswordCard({
  entry,
  isCurrentDomain,
  onAutofill,
  onCopyUsername,
  onCopyPassword,
}: PasswordCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = (field: 'username' | 'password', handler: () => void) => {
    handler();
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  return (
    <div
      className={`p-3 rounded-xl border transition-colors ${
        isCurrentDomain
          ? 'bg-indigo-950/30 border-indigo-800/50'
          : 'bg-gray-900 border-gray-800'
      }`}
    >
      <div className="flex items-center gap-3">
        <ServiceIcon domain={entry.domain} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-white text-sm font-medium truncate">
              {entry.domain}
            </span>
            {isCurrentDomain && (
              <span className="text-[10px] text-indigo-400 bg-indigo-900/50 px-1.5 py-0.5 rounded-full flex-shrink-0">
                match
              </span>
            )}
          </div>
          <span className="text-gray-400 text-xs truncate block">
            {entry.username}
          </span>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Copy username */}
          <button
            onClick={() => handleCopy('username', onCopyUsername)}
            className="p-1.5 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white transition-colors"
            title="Copy username"
          >
            {copiedField === 'username' ? (
              <svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            )}
          </button>

          {/* Copy password */}
          <button
            onClick={() => handleCopy('password', onCopyPassword)}
            className="p-1.5 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white transition-colors"
            title="Copy password"
          >
            {copiedField === 'password' ? (
              <svg className="w-3.5 h-3.5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
              </svg>
            )}
          </button>

          {/* Autofill */}
          <button
            onClick={onAutofill}
            className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
            title="Autofill"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

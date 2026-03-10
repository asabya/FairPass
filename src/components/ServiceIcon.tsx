/**
 * ServiceIcon — Fetches favicon via Google's API with letter-initial fallback.
 */

import { useState } from 'react';

interface ServiceIconProps {
  domain: string;
  className?: string;
}

function extractHostname(domain: string): string {
  try {
    const withProtocol = domain.includes('://') ? domain : `https://${domain}`;
    return new URL(withProtocol).hostname;
  } catch {
    return domain.replace(/^https?:\/\//, '').split('/')[0];
  }
}

export default function ServiceIcon({ domain, className }: ServiceIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hostname = extractHostname(domain);
  const letter = hostname.charAt(0);

  return (
    <div
      className={`w-10 h-10 rounded-[10px] bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700/50 flex items-center justify-center overflow-hidden ${className ?? ''}`}
    >
      {!imgFailed ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=32`}
          alt={`${hostname} icon`}
          className="w-6 h-6"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span className="text-indigo-300 font-bold text-sm uppercase">{letter}</span>
      )}
    </div>
  );
}

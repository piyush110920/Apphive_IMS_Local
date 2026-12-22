import { useState } from 'react';
import { APPHIVE_PRESET_AUTH, saveImsConfig } from '../../config/apphiveSecret';

export default function ApphivePortalPage({ config, onConfigChange }) {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem('apphive_unlocked') === '1'
  );
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const [draft, setDraft] = useState({
    brandName: config.brandName,
    logoDataUrl: config.logoDataUrl,
    primaryColor: config.primaryColor,
    maxSalesUsers: config.maxSalesUsers,
  });

  const handleUnlock = (e) => {
    e.preventDefault();
    if (
      loginId.trim() === APPHIVE_PRESET_AUTH.id &&
      password === APPHIVE_PRESET_AUTH.password
    ) {
      sessionStorage.setItem('apphive_unlocked', '1');
      setUnlocked(true);
      setError('');
    } else {
      setError('Invalid preset ID or password.');
    }
  };

  const handleLogoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft((prev) => ({ ...prev, logoDataUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const next = {
      ...config,
      brandName: draft.brandName.trim() || 'Apphive IMS Local',
      logoDataUrl: draft.logoDataUrl,
      primaryColor: draft.primaryColor || '#0f172a',
      maxSalesUsers: Math.max(0, Number(draft.maxSalesUsers) || 0),
    };
    saveImsConfig(next);
    onConfigChange(next);
    setSavedMsg('Saved logo, color, and Sales Desktop user capacity.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  if (!unlocked) {
    return (
      <section className="p-6 max-w-md mx-auto mt-10">
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold">Apphive Master Access</h1>
            <p className="text-xs text-slate-500 mt-1">
              Preset ID: <span className="font-mono">{APPHIVE_PRESET_AUTH.id}</span>
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ID</label>
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <button
              type="submit"
              className="w-full rounded bg-slate-900 text-white py-2 text-sm font-medium"
            >
              Unlock /apphive
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="p-6 max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Apphive Master Controls</h1>
          <p className="text-xs text-slate-500">
            Active Sales Desktop accounts: {config.salesUsers.length} / {config.maxSalesUsers}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem('apphive_unlocked');
            setUnlocked(false);
          }}
          className="rounded border border-slate-300 px-3 py-1.5 text-xs"
        >
          Lock
        </button>
      </div>

      <form onSubmit={handleSave} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">IMS Name</label>
          <input
            type="text"
            value={draft.brandName}
            onChange={(e) => setDraft((p) => ({ ...p, brandName: e.target.value }))}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Brand Logo</label>
            <input type="file" accept="image/*" onChange={handleLogoFile} className="text-xs" />
            {draft.logoDataUrl && (
              <img
                src={draft.logoDataUrl}
                alt="IMS logo preview"
                className="mt-2 h-10 w-auto rounded border border-slate-200 object-contain p-1"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Primary Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.primaryColor}
                onChange={(e) => setDraft((p) => ({ ...p, primaryColor: e.target.value }))}
                className="h-10 w-14 rounded border border-slate-300"
              />
              <input
                type="text"
                value={draft.primaryColor}
                onChange={(e) => setDraft((p) => ({ ...p, primaryColor: e.target.value }))}
                className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Sales Desktop User Creation Capacity
          </label>
          <input
            type="number"
            min="0"
            value={draft.maxSalesUsers}
            onChange={(e) => setDraft((p) => ({ ...p, maxSalesUsers: e.target.value }))}
            className="w-40 rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {savedMsg && <p className="text-xs text-emerald-700">{savedMsg}</p>}
        <button
          type="submit"
          className="rounded px-4 py-2 text-sm font-medium text-white"
          style={{ backgroundColor: draft.primaryColor }}
        >
          Save Configuration
        </button>
      </form>
    </section>
  );
}

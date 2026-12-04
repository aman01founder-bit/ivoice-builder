import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Eraser,
  LogOut,
  Save,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface SettingsViewProps {
  onUpgradeClick: () => void;
}

function compressImageFile(file: File, maxDim = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function SettingsView({ onUpgradeClick }: SettingsViewProps) {
  const { user, profile, apiFetch, refreshWorkspace, logout } = useAuth();

  const [businessName, setBusinessName] = useState(
    profile?.businessName || ''
  );
  const [ownerName, setOwnerName] = useState(profile?.ownerName || '');
  const [logoDataUrl, setLogoDataUrl] = useState(profile?.logoDataUrl || '');
  const [signatureDataUrl, setSignatureDataUrl] = useState(
    profile?.signatureDataUrl || ''
  );
  const [address, setAddress] = useState(profile?.address || '');
  const [stateName, setStateName] = useState(profile?.state || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [gstin, setGstin] = useState(profile?.gstin || '');
  const [bankName, setBankName] = useState(profile?.bankName || '');
  const [accountNumber, setAccountNumber] = useState(
    profile?.accountNumber || ''
  );
  const [ifscCode, setIfscCode] = useState(profile?.ifscCode || '');
  const [upiId, setUpiId] = useState(profile?.upiId || '');
  const [invoicePrefix, setInvoicePrefix] = useState(
    profile?.invoicePrefix || 'INV'
  );
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState(
    profile?.nextInvoiceNumber || 1
  );
  const [defaultTerms, setDefaultTerms] = useState(
    profile?.defaultTerms ||
      'Payment is due within 15 days. Thank you for your business.'
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive Signature Pad
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [showSigPad, setShowSigPad] = useState(false);

  useEffect(() => {
    if (profile) {
      setBusinessName(profile.businessName);
      setOwnerName(profile.ownerName);
      setLogoDataUrl(profile.logoDataUrl);
      setSignatureDataUrl(profile.signatureDataUrl);
      setAddress(profile.address);
      setStateName(profile.state);
      setPhone(profile.phone);
      setEmail(profile.email);
      setGstin(profile.gstin);
      setBankName(profile.bankName);
      setAccountNumber(profile.accountNumber);
      setIfscCode(profile.ifscCode);
      setUpiId(profile.upiId);
      setInvoicePrefix(profile.invoicePrefix || 'INV');
      setNextInvoiceNumber(profile.nextInvoiceNumber || 1);
      setDefaultTerms(profile.defaultTerms);
    }
  }, [profile]);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setter(compressed);
    } catch (err: any) {
      setError(err?.message || 'Could not process image.');
    }
  };

  const getCanvasPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const applyDrawnSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    setSignatureDataUrl(canvas.toDataURL('image/png'));
    setShowSigPad(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setSaving(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          businessName,
          ownerName,
          logoDataUrl,
          signatureDataUrl,
          address,
          state: stateName,
          phone,
          email,
          gstin,
          bankName,
          accountNumber,
          ifscCode,
          upiId,
          invoicePrefix,
          nextInvoiceNumber,
          defaultTerms,
        }),
      });
      await refreshWorkspace();
      setSavedNotice(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to save business profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Business Profile & Settings
          </h1>
          <p className="text-sm text-slate-500">
            Configure your brand logo, GSTIN, UPI/bank details, and digital signature for PDFs.
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Subscription Plan Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-blue-900 text-white flex items-center justify-center shrink-0">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">
              Signed in as {user?.email} ({user?.authProvider})
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
              {user?.isPro ? 'BillEasy Pro Active' : 'Free Starter Plan'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.isPro
                ? 'Unlimited invoices, all 5 templates, and watermark-free PDFs enabled.'
                : 'Up to 5 invoices/month and 2 basic templates. Upgrade for unlimited GST billing.'}
            </p>
          </div>
        </div>

        {!user?.isPro && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Upgrade to Pro · ₹99/mo
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Business profile saved. All new and previewed PDFs will use these details.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Branding & Identity */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-base font-bold text-slate-900">
            Business Identity & Branding
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Business Logo
              </label>
              <div className="flex items-center gap-4">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Business logo"
                    className="h-16 w-16 rounded-xl border border-slate-200 object-contain bg-white p-1"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                    No Logo
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, setLogoDataUrl)}
                    />
                  </label>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl('')}
                      className="min-h-[40px] px-3 py-2 rounded-xl text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Authorized Signature
              </label>
              <div className="flex items-center gap-4">
                {signatureDataUrl ? (
                  <img
                    src={signatureDataUrl}
                    alt="Authorized signature"
                    className="h-16 w-28 rounded-xl border border-slate-200 object-contain bg-white p-1"
                  />
                ) : (
                  <div className="h-16 w-28 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                    No Signature
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSigPad((p) => !p)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    {showSigPad ? 'Close Pad' : 'Draw Signature'}
                  </button>
                  <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, setSignatureDataUrl)}
                    />
                  </label>
                  {signatureDataUrl && (
                    <button
                      type="button"
                      onClick={() => setSignatureDataUrl('')}
                      className="min-h-[40px] px-3 py-2 rounded-xl text-xs text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {showSigPad && (
                <div className="mt-3 p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <canvas
                    ref={sigCanvasRef}
                    width={360}
                    height={120}
                    onPointerDown={startDraw}
                    onPointerMove={moveDraw}
                    onPointerUp={endDraw}
                    onPointerLeave={endDraw}
                    className="w-full h-28 bg-white border border-slate-300 rounded-lg touch-none cursor-crosshair"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={clearPad}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={applyDrawnSignature}
                      className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Use Signature
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Business Name
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Verma Digital Studio"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Owner / Proprietor Name
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Rohan Verma"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Business Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@yourbusiness.in"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                GSTIN
              </label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AABCU9603R1ZM"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                State (Place of Origin)
              </label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="e.g. Maharashtra (27)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Business Address
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop/Office No., Street, City, PIN"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </section>

        {/* Bank & UPI Details */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Bank Account & UPI Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                UPI ID (Shown on Invoices & WhatsApp)
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. business@okicici"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Bank Name
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. HDFC Bank"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Account Number
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                IFSC Code
              </label>
              <input
                type="text"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                placeholder="e.g. HDFC0001234"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num uppercase"
              />
            </div>
          </div>
        </section>

        {/* Numbering & Defaults */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Invoice Numbering & Default Terms
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Invoice Prefix
              </label>
              <input
                type="text"
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                placeholder="INV"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Next Invoice Sequence Number
              </label>
              <input
                type="number"
                min={1}
                value={nextInvoiceNumber}
                onChange={(e) =>
                  setNextInvoiceNumber(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Default Terms & Conditions
            </label>
            <textarea
              rows={2}
              value={defaultTerms}
              onChange={(e) => setDefaultTerms(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving Profile...' : 'Save Business Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

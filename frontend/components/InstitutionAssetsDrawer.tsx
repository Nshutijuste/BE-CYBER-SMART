"use client";

import { type FormEvent, useEffect, useState } from "react";
import { ApiRequestError, getJson, postJson } from "@/lib/api";

type SenderItem = {
  id: string;
  institution_id: string;
  institution_name: string;
  kind: string;
  value: string;
  label: string;
  is_active: boolean;
  created_at: string;
};

type BrandAlertItem = {
  id: string;
  institution_id: string;
  suspected_indicator: string;
  channel: string;
  notes: string;
  status: string;
  created_at: string;
};

const inputClass =
  "rounded-[8px] border border-slate-300 bg-white px-3.5 py-2 text-[14px] text-slate-900 placeholder-slate-400 focus:border-[#004181] focus:outline-none focus:ring-1 focus:ring-[#004181] dark:border-white/15 dark:bg-[#001433] dark:text-white dark:placeholder-slate-400 dark:focus:border-brand-lime dark:focus:ring-brand-lime";

export default function InstitutionAssetsDrawer({
  institutionId,
  institutionName,
  domain,
}: {
  institutionId: string;
  institutionName: string;
  domain: string;
}) {
  const [senders, setSenders] = useState<SenderItem[]>([]);
  const [alerts, setAlerts] = useState<BrandAlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [senderKind, setSenderKind] = useState<"domain" | "sms_sender" | "phone" | "ussd">("domain");
  const [senderValue, setSenderValue] = useState("");
  const [senderLabel, setSenderLabel] = useState("");
  const [savingSender, setSavingSender] = useState(false);

  const [alertIndicator, setAlertIndicator] = useState("");
  const [alertChannel, setAlertChannel] = useState<"web" | "sms" | "whatsapp" | "email" | "call" | "other">("web");
  const [alertNotes, setAlertNotes] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getJson<SenderItem[]>(`/institutions/${institutionId}/senders`),
      getJson<BrandAlertItem[]>(`/institutions/${institutionId}/impersonation-alerts`),
    ])
      .then(([s, a]) => {
        if (!active) return;
        setSenders(s);
        setAlerts(a);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [institutionId]);

  async function handleAddSender(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (senderValue.trim().length < 2) return;
    setSavingSender(true);
    setFeedback(null);
    try {
      const created = await postJson<SenderItem>(`/institutions/${institutionId}/senders`, {
        kind: senderKind,
        value: senderValue.trim(),
        label: senderLabel.trim() || `Official ${senderKind.replace("_", " ")}`,
      });
      setSenders((prev) => [created, ...prev]);
      setSenderValue("");
      setSenderLabel("");
      setFeedback(`Registered official sender "${created.value}". It is now live in Public Official Sender Lookup!`);
    } catch (err) {
      setFeedback(err instanceof ApiRequestError ? err.message : "Could not register official sender.");
    } finally {
      setSavingSender(false);
    }
  }

  async function handleAddAlert(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (alertIndicator.trim().length < 3) return;
    setSavingAlert(true);
    setFeedback(null);
    try {
      const created = await postJson<BrandAlertItem>(
        `/institutions/${institutionId}/impersonation-alerts`,
        {
          suspected_indicator: alertIndicator.trim(),
          channel: alertChannel,
          notes: alertNotes.trim(),
        },
      );
      setAlerts((prev) => [created, ...prev]);
      setAlertIndicator("");
      setAlertNotes("");
      setFeedback(`Logged brand impersonation alert "${created.suspected_indicator}". It is now live in Client & System Alerts!`);
    } catch (err) {
      setFeedback(err instanceof ApiRequestError ? err.message : "Could not log brand alert.");
    } finally {
      setSavingAlert(false);
    }
  }

  return (
    <div className="mt-4 rounded-[8px] border border-slate-300/90 bg-white p-5 shadow-sm dark:border-sky-400/25 dark:bg-[#051a3f] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-sky-400/15">
        <div>
          <p className="text-[13px] font-extrabold uppercase tracking-wider text-[#004197] dark:text-sky-300">
            Official Senders &amp; Brand Impersonation Registry
          </p>
          <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
            Manage verified senders for <strong>{institutionName}</strong> ({domain}) so citizens can verify them in Public Official Sender Lookup.
          </p>
        </div>
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-[8px] border border-[#16A34A]/45 bg-[#16A34A]/10 px-4 py-2.5 text-[13.5px] font-semibold text-[#15803d] dark:text-[#4ade80]"
        >
          {feedback}
        </p>
      )}

      {loading ? (
        <p className="text-[13.5px] text-slate-500 dark:text-slate-400">Loading registry…</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Official Senders */}
          <div className="space-y-3">
            <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
              Registered Official Senders ({senders.length})
            </p>
            <form onSubmit={handleAddSender} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                value={senderKind}
                onChange={(e) => setSenderKind(e.target.value as typeof senderKind)}
                className={`${inputClass} font-semibold`}
              >
                <option value="domain">Official Domain</option>
                <option value="sms_sender">SMS Sender ID</option>
                <option value="phone">Official Phone</option>
                <option value="ussd">Official USSD Code</option>
              </select>
              <input
                type="text"
                value={senderValue}
                onChange={(e) => setSenderValue(e.target.value)}
                placeholder={senderKind === "domain" ? domain : senderKind === "sms_sender" ? "e.g. MStudios" : senderKind === "phone" ? "+250788000000" : "*182#"}
                className={inputClass}
                required
              />
              <input
                type="text"
                value={senderLabel}
                onChange={(e) => setSenderLabel(e.target.value)}
                placeholder="Label (e.g. Official Website / Support)"
                className={inputClass}
              />
              <button
                type="submit"
                disabled={savingSender || senderValue.trim().length < 2}
                className="bcs-btn-primary bcs-sheen cursor-pointer px-4 py-2 text-[13.5px] font-bold disabled:opacity-50"
              >
                {savingSender ? "Saving…" : "+ Add Official Sender"}
              </button>
            </form>

            {senders.length === 0 ? (
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                No official senders registered yet. Add one above to enable Public Official Sender Lookup for {institutionName}.
              </p>
            ) : (
              <ul className="space-y-2">
                {senders.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] dark:border-sky-400/18 dark:bg-[#08224e]"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{s.value}</span>
                      <span className="ml-2 text-[12px] text-slate-500 dark:text-slate-300">
                        ({s.kind.replace("_", " ")} · {s.label})
                      </span>
                    </div>
                    <span className="rounded-[6px] bg-[#16A34A]/15 px-2 py-0.5 text-[11px] font-bold text-[#15803d] dark:text-[#4ade80]">
                      Verified
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Brand Impersonation Alerts */}
          <div className="space-y-3">
            <p className="text-[13px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
              Brand Impersonation Alerts ({alerts.length})
            </p>
            <form onSubmit={handleAddAlert} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                value={alertChannel}
                onChange={(e) => setAlertChannel(e.target.value as typeof alertChannel)}
                className={`${inputClass} font-semibold`}
              >
                <option value="web">Fake Website / Domain</option>
                <option value="sms">Fake SMS</option>
                <option value="whatsapp">Fake WhatsApp</option>
                <option value="email">Spoofed Email</option>
                <option value="call">Fake Call</option>
                <option value="other">Other</option>
              </select>
              <input
                type="text"
                value={alertIndicator}
                onChange={(e) => setAlertIndicator(e.target.value)}
                placeholder={`e.g. ${domain.split(".")[0]}-verify.xyz`}
                className={inputClass}
                required
              />
              <input
                type="text"
                value={alertNotes}
                onChange={(e) => setAlertNotes(e.target.value)}
                placeholder="Notes (e.g. Asking clients for OTP)"
                className={inputClass}
              />
              <button
                type="submit"
                disabled={savingAlert || alertIndicator.trim().length < 3}
                className="cursor-pointer rounded-[8px] border border-[#E53935]/55 bg-[#E53935] px-4 py-2 text-[13.5px] font-bold text-white shadow-xs hover:bg-[#c62828] disabled:opacity-50 transition-colors"
              >
                {savingAlert ? "Logging…" : "+ Log Impersonation Alert"}
              </button>
            </form>

            {alerts.length === 0 ? (
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                No brand impersonation alerts logged for {institutionName}.
              </p>
            ) : (
              <ul className="space-y-2">
                {alerts.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-[8px] border border-[#E53935]/35 bg-[#E53935]/8 px-3.5 py-2.5 text-[13px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {a.suspected_indicator}
                      </span>
                      <span className="rounded-[6px] bg-[#E53935]/15 px-2 py-0.5 text-[11px] font-bold uppercase text-[#c62828] dark:text-[#fca5a5]">
                        {a.channel} · {a.status}
                      </span>
                    </div>
                    {a.notes && <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-300">{a.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { outreachTrackingService, type TrackingSettings } from "../../../services/http/httpOutreachTrackingService";
import { Button } from "../../../components/ui/Button";

export function OutreachTrackingPanel({ projectId, campaignId, canEdit = true }: { projectId: string; campaignId: string; canEdit?: boolean }) {
  const [settings, setSettings] = useState<TrackingSettings>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let current = true;
    outreachTrackingService.get(projectId, campaignId).then(value => { if (current) setSettings(value); })
      .catch((e: unknown) => { if (current) setError(e instanceof Error ? e.message : "Cannot load email tracking"); });
    return () => { current = false; };
  }, [projectId, campaignId, reload]);
  async function toggle() {
    if (!settings || !canEdit) return;
    setPending(true); setError("");
    try { setSettings(await outreachTrackingService.save(projectId, campaignId, !settings.enabled)); }
    catch (e) { setError(e instanceof Error ? e.message : "Cannot save email tracking"); }
    finally { setPending(false); }
  }
  return <div className="panel-body" aria-label="Email engagement tracking">
    <strong>Email open and click tracking</strong>
    <p>Optional: adds a tracking pixel and tracked links to future emails. Ensure recipients have been informed before enabling. Disabling also stops collection from previously sent emails; their links keep working.</p>
    <p>Email privacy protection and security scanners can inflate or hide these observations. They do not prove human interest or validated demand. Counts show first opens per email and first clicks per distinct link (up to 20), collected for 90 days.</p>
    {settings && <Button type="button" variant="secondary" disabled={!canEdit || pending || (!settings.available && !settings.enabled)}
      aria-pressed={settings.enabled} onClick={() => void toggle()}>
      {pending ? "Saving tracking…" : settings.enabled ? "Disable email tracking" : "Enable email tracking"}
    </Button>}
    {settings && !settings.available && <p>Tracking is unavailable until the server is configured.</p>}
    {!canEdit && <p>Your role can view tracking settings. Project write permission is required to change them.</p>}
    {error && <p role="alert">{error}</p>}
    {error && !settings && <Button type="button" onClick={() => { setError(""); setReload(value => value + 1); }}>Retry loading tracking</Button>}
  </div>;
}

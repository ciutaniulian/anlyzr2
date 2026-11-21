import { useCallback, useState } from "react";
import type { BusinessProject } from "../../domain/project";
import type { ReplyPayload } from "../../services/contracts";
import { parseInboundReply, type SynthesizedReplySignal } from "./replySynthesizer";

interface UseAutonomousReplySynthesizerOptions {
  projectId: string;
  campaignId: string;
  onRecordCampaignReplies?: (
    projectId: string,
    campaignId: string,
    replies: ReplyPayload[]
  ) => Promise<BusinessProject>;
  onNotice?: (message: string) => void;
}

export function useAutonomousReplySynthesizer({
  projectId,
  campaignId,
  onRecordCampaignReplies,
  onNotice,
}: UseAutonomousReplySynthesizerOptions) {
  const [recentSignals, setRecentSignals] = useState<SynthesizedReplySignal[]>([]);
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const ingestReply = useCallback(
    async (
      rawText: string,
      options?: {
        prospectId?: string;
        simulated?: boolean;
        overrideLabel?: ReplyPayload["label"];
      }
    ): Promise<SynthesizedReplySignal | null> => {
      const trimmed = rawText.trim();
      if (!trimmed && !options?.overrideLabel) return null;

      const synthesized = parseInboundReply(trimmed || options?.overrideLabel?.replaceAll("_", " ") || "", options);
      setRecentSignals((prev) => [synthesized, ...prev].slice(0, 8));

      if (onRecordCampaignReplies) {
        setIsSynthesizing(true);
        try {
          await onRecordCampaignReplies(projectId, campaignId, [
            {
              label: synthesized.label,
              quote: synthesized.rawText || undefined,
              prospectId: options?.prospectId,
              sentimentScore: synthesized.sentimentScore,
              objectionTags: synthesized.objectionTags,
              provenance: synthesized.provenance,
              simulated: options?.simulated,
            },
          ]);
          onNotice?.(
            `Synthesized reply into ${synthesized.dimension.replaceAll("_", " ")} evidence (Sentiment ${synthesized.sentimentScore}% · ${synthesized.provenance === "real_observed" ? "Real Observed" : "Desk Research"}).`
          );
        } catch (error: unknown) {
          onNotice?.(error instanceof Error ? error.message : "Could not record synthesized reply.");
        } finally {
          setIsSynthesizing(false);
        }
      }

      return synthesized;
    },
    [campaignId, onNotice, onRecordCampaignReplies, projectId]
  );

  return {
    recentSignals,
    isSynthesizing,
    ingestReply,
  };
}

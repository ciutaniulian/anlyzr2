import { httpFetch } from "./httpClient";

export interface TrackingSettings { enabled: boolean; available: boolean }
export const outreachTrackingService = {
  get(projectId: string, campaignId: string) {
    return httpFetch<TrackingSettings>(`/api/projects/${projectId}/campaigns/${campaignId}/tracking`);
  },
  save(projectId: string, campaignId: string, enabled: boolean) {
    return httpFetch<TrackingSettings>(`/api/projects/${projectId}/campaigns/${campaignId}/tracking`, {
      method: "PUT", body: JSON.stringify({ enabled }),
    });
  },
};

import { useEffect, useState } from "react";
import { httpFetch } from "../services/http/httpClient";
import { usesMockServices } from "../services/serviceFactory";

export interface DeploymentCapabilities {
  billingEnabled: boolean;
  registrationEnabled: boolean;
  emailFlowsEnabled: boolean;
}

export function useDeploymentCapabilities(): DeploymentCapabilities {
  const [capabilities, setCapabilities] = useState<DeploymentCapabilities>({
    billingEnabled: usesMockServices,
    registrationEnabled: usesMockServices,
    emailFlowsEnabled: usesMockServices,
  });
  useEffect(() => {
    if (usesMockServices) return;
    let active = true;
    httpFetch<DeploymentCapabilities>("/api/capabilities")
      .then(value => { if (active) setCapabilities(value); })
      .catch(() => { /* Optional actions stay disabled when availability cannot be checked. */ });
    return () => { active = false; };
  }, []);
  return capabilities;
}

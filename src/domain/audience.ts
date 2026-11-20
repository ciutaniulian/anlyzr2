import type { IcpProfile } from "./demand";

const GENERIC_AUDIENCE_LABELS = new Set([
  "target audience",
  "target customers",
  "target customer",
  "current customers",
  "current customer",
  "target buyers",
  "target buyer",
  "primary decision maker",
  "decision maker",
  "audience",
  "customers",
]);

export interface AudienceSourceInput {
  targetCustomer?: string | null;
  audience?: string | null;
  geography?: string | null;
  analysisContext?: { geography?: string | null } | null;
  icp?: Partial<IcpProfile> | null;
  icpProfile?: Partial<IcpProfile> | null;
  customer?: { icp?: string | null; buyer?: string | null } | null;
  buyerRole?: string | null;
  industries?: string[] | null;
  companySize?: string | null;
}

export function isGenericAudience(value?: string | null, geography?: string | null): boolean {
  if (!value || !value.trim()) return true;
  const norm = value.trim().toLowerCase();
  if (GENERIC_AUDIENCE_LABELS.has(norm)) return true;

  const geoNorm = geography?.trim().toLowerCase() || "";
  if (geoNorm && norm === geoNorm) return true;

  if (value.includes("·") || value.includes("|")) {
    const parts = value
      .split(/[·|]/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length === 0) return true;
    const hasGenericPart = parts.some((part) => GENERIC_AUDIENCE_LABELS.has(part));
    const allGenericOrGeo = parts.every(
      (part) => GENERIC_AUDIENCE_LABELS.has(part) || (Boolean(geoNorm) && part === geoNorm),
    );
    if (hasGenericPart || allGenericOrGeo) return true;
  }

  return false;
}

export function formatIcpAudience(icp?: Partial<IcpProfile> | null): string | null {
  if (!icp) return null;
  const geography = icp.geography ?? null;
  const buyerRole = !isGenericAudience(icp.buyerRole, geography) ? icp.buyerRole!.trim() : null;
  const primaryIndustry = Array.isArray(icp.industries)
    ? icp.industries
        .map((item) => item?.trim())
        .find((item): item is string => Boolean(item) && item!.toLowerCase() !== "general") ?? null
    : null;
  const companySize = !isGenericAudience(icp.companySize, geography) ? icp.companySize!.trim() : null;

  if (buyerRole) {
    if (primaryIndustry && !buyerRole.toLowerCase().includes(primaryIndustry.toLowerCase())) {
      return `${buyerRole} in ${primaryIndustry}`;
    }
    return buyerRole;
  }

  if (primaryIndustry && companySize) {
    return `${companySize} ${primaryIndustry} teams`;
  }
  if (primaryIndustry) {
    return `${primaryIndustry} buyers`;
  }
  if (companySize) {
    return `${companySize} teams`;
  }

  return null;
}

export function resolveAudienceLabel(
  projectOrIcp?: AudienceSourceInput | Partial<IcpProfile> | string | null,
): string {
  if (typeof projectOrIcp === "string") {
    return !isGenericAudience(projectOrIcp) ? projectOrIcp.trim() : "Operations & Product Lead";
  }
  if (!projectOrIcp) {
    return "Operations & Product Lead";
  }

  const input = projectOrIcp as AudienceSourceInput;
  const icpCandidate: Partial<IcpProfile> | null =
    input.icp ??
    input.icpProfile ??
    ("buyerRole" in input || "industries" in input || "companySize" in input
      ? (input as Partial<IcpProfile>)
      : null);

  const geography = input.geography ?? input.analysisContext?.geography ?? icpCandidate?.geography ?? null;

  if (input.audience && !isGenericAudience(input.audience, geography)) {
    return input.audience.trim();
  }
  if (input.targetCustomer && !isGenericAudience(input.targetCustomer, geography)) {
    return input.targetCustomer.trim();
  }

  const icpFormatted = formatIcpAudience(icpCandidate);
  if (icpFormatted) {
    return icpFormatted;
  }

  if (input.customer?.buyer && !isGenericAudience(input.customer.buyer, geography)) {
    return input.customer.buyer.trim();
  }
  if (input.customer?.icp && !isGenericAudience(input.customer.icp, geography)) {
    return input.customer.icp.trim();
  }

  return "Operations & Product Lead";
}

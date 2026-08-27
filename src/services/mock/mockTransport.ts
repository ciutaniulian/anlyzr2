export async function mockDelay(ms = 220) {
  await new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function shouldMockFail(input: string) {
  return input.toLowerCase().includes("fail");
}

const API_BASE = "https://apiv2.shiprocket.in/v1/external";
const TOKEN_CACHE_MS = 9 * 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

type TokenCache = {
  value: string;
  expiresAt: number;
};

let tokenCache: TokenCache | null = null;
let tokenRequest: Promise<string> | null = null;

function credentials() {
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;

  if (!email || !password) {
    throw new Error("Shiprocket is not configured. Add its API-user credentials to the server environment.");
  }

  return { email, password };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) return {};

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("Shiprocket returned an invalid response.");
  }
}

async function createToken(): Promise<string> {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(credentials()),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const data = await readJson(response);

  if (!response.ok) {
    throw new Error(`Shiprocket authentication failed (${response.status}). Check the API-user credentials and account access.`);
  }

  if (
    typeof data !== "object" ||
    data === null ||
    !("token" in data) ||
    typeof data.token !== "string" ||
    data.token.length < 20
  ) {
    throw new Error("Shiprocket authentication response did not contain a valid token.");
  }

  tokenCache = {
    value: data.token,
    expiresAt: Date.now() + TOKEN_CACHE_MS,
  };

  return data.token;
}

export async function getShiprocketToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now()) {
    return tokenCache.value;
  }

  if (!tokenRequest) {
    tokenRequest = createToken().finally(() => {
      tokenRequest = null;
    });
  }

  return tokenRequest;
}

/** Testing switch: SHIPROCKET_BOOKING_DISABLED=true blocks every write (booking, pickup, label, return, cancel). GET quotes still work. */
export function shiprocketWritesDisabled(): boolean {
  return process.env.SHIPROCKET_BOOKING_DISABLED === "true";
}

export function isShiprocketConfigured(): boolean {
  return Boolean(process.env.SHIPROCKET_EMAIL?.trim() && process.env.SHIPROCKET_PASSWORD?.trim());
}

export type ShiprocketRawResult = {
  /** HTTP status; 0 means the request never got a response (network error / timeout). */
  status: number;
  ok: boolean;
  data: unknown;
  /** True when the outcome is unknown (timeout / network). Reconcile before retrying. */
  uncertain: boolean;
};

/**
 * Like shiprocketRequest, but never throws on HTTP or network errors, so the
 * caller can read provider error bodies and distinguish "failed" from
 * "unknown outcome" (timeouts must be reconciled, never blindly retried).
 */
export async function shiprocketRaw(
  path: string,
  init: RequestInit = {},
): Promise<ShiprocketRawResult> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Invalid Shiprocket API path.");
  }
  if (shiprocketWritesDisabled() && (init.method ?? "GET").toUpperCase() !== "GET") {
    return {
      status: 0,
      ok: false,
      data: { message: "Shiprocket writes are switched off for testing (SHIPROCKET_BOOKING_DISABLED). Nothing was sent." },
      uncertain: false,
    };
  }

  async function send(token: string): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Accept", "application/json");
    if (init.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  try {
    let token = await getShiprocketToken();
    let response = await send(token);
    if (response.status === 401) {
      tokenCache = null;
      token = await getShiprocketToken();
      response = await send(token);
    }
    let data: unknown = {};
    try {
      data = await readJson(response);
    } catch {
      data = { message: "Shiprocket returned a non-JSON response." };
    }
    return { status: response.status, ok: response.ok, data, uncertain: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    // Authentication/config errors are definite failures, not uncertain outcomes.
    const definite = /not configured|authentication/i.test(message);
    return { status: 0, ok: false, data: { message }, uncertain: !definite };
  }
}

export async function shiprocketRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Invalid Shiprocket API path.");
  }
  if (shiprocketWritesDisabled() && (init.method ?? "GET").toUpperCase() !== "GET") {
    throw new Error("Shiprocket writes are switched off for testing (SHIPROCKET_BOOKING_DISABLED). Nothing was sent.");
  }

  async function send(token: string): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Accept", "application/json");

    if (init.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    return fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  let token = await getShiprocketToken();
  let response = await send(token);

  if (response.status === 401) {
    tokenCache = null;
    token = await getShiprocketToken();
    response = await send(token);
  }

  if (!response.ok) {
    throw new Error(`Shiprocket API request failed (${response.status}).`);
  }

  return (await readJson(response)) as T;
}

export type ShiprocketServiceabilityInput = {
  pickupPostcode: string;
  deliveryPostcode: string;
  weightKg: number;
  cod: boolean;
  declaredValue: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
};

export async function getShiprocketCourierServiceability(
  input: ShiprocketServiceabilityInput,
): Promise<unknown> {
  const postcodePattern = /^\d{6}$/;

  if (
    !postcodePattern.test(input.pickupPostcode) ||
    !postcodePattern.test(input.deliveryPostcode)
  ) {
    throw new Error("Pickup and delivery PIN codes must contain exactly 6 digits.");
  }

  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    throw new Error("Parcel weight must be greater than zero kilograms.");
  }

  if (!Number.isFinite(input.declaredValue) || input.declaredValue <= 0) {
    throw new Error("Declared shipment value must be greater than zero.");
  }

  const dimensions = [
    input.lengthCm,
    input.breadthCm,
    input.heightCm,
  ];

  if (
    dimensions.some(
      (value) => value !== undefined &&
        (!Number.isFinite(value) || value <= 0),
    )
  ) {
    throw new Error("Parcel dimensions must be positive numbers.");
  }

  const params = new URLSearchParams({
    pickup_postcode: input.pickupPostcode,
    delivery_postcode: input.deliveryPostcode,
    cod: input.cod ? "1" : "0",
    weight: input.weightKg.toFixed(3),
    declared_value: String(Math.ceil(input.declaredValue)),
  });

  if (input.lengthCm !== undefined) {
    params.set("length", String(Math.ceil(input.lengthCm)));
  }

  if (input.breadthCm !== undefined) {
    params.set("breadth", String(Math.ceil(input.breadthCm)));
  }

  if (input.heightCm !== undefined) {
    params.set("height", String(Math.ceil(input.heightCm)));
  }

  return shiprocketRequest<unknown>(
    `/courier/serviceability/?${params.toString()}`,
    { method: "GET" },
  );
}


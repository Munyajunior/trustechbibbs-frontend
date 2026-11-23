import { fetchEntranceCode, listDevices, pairDevice, revokeDevice } from "@/lib/api/attendance";

function ok(data: unknown) {
  return Promise.resolve({
    status: 200, ok: true, statusText: "OK",
    json: () => Promise.resolve({ success: true, data, meta: { timestamp: "t", request_id: "r" } }),
  } as Response);
}

const fetchMock = jest.fn();
beforeEach(() => { fetchMock.mockReset(); global.fetch = fetchMock as unknown as typeof fetch; });

const call = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { init, headers: init.headers as Record<string, string>, path: new URL(url).pathname, search: new URL(url).searchParams };
};

describe("attendance api", () => {
  it("fetches the entrance code with the device token and no Authorization header", async () => {
    fetchMock.mockReturnValue(ok({ code: "123456", expires_in: 20, window_seconds: 30, campus_name: "Douala", server_time: "t" }));
    const result = await fetchEntranceCode("dev-token");
    const { path, headers, init } = call();
    expect(path).toBe("/api/v1/attendance/entrance/code");
    expect(headers["X-Device-Token"]).toBe("dev-token");
    expect(headers.Authorization).toBeUndefined();
    expect(init.cache).toBe("no-store");
    expect(result.code).toBe("123456");
  });

  it("forwards an abort signal to fetch", async () => {
    fetchMock.mockReturnValue(ok({ code: "123456", expires_in: 20, window_seconds: 30, campus_name: "D", server_time: "t" }));
    const controller = new AbortController();
    await fetchEntranceCode("dev-token", "en", controller.signal);
    expect(call().init.signal).toBe(controller.signal);
  });

  it("pairs a device with a bearer token and the campus and name", async () => {
    fetchMock.mockReturnValue(ok({ device: { id: "d1" }, device_token: "secret" }));
    const paired = await pairDevice({ campus_id: "c1", name: "Main gate" }, "tok", "fr");
    const { path, init, headers } = call();
    expect(path).toBe("/api/v1/attendance/devices");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ campus_id: "c1", name: "Main gate" });
    expect(headers.Authorization).toBe("Bearer tok");
    expect(paired.device_token).toBe("secret");
  });

  it("lists devices, filtered by campus", async () => {
    fetchMock.mockReturnValue(ok([]));
    await listDevices({ campus_id: "c1" }, "tok", "en");
    const { path, search } = call();
    expect(path).toBe("/api/v1/attendance/devices");
    expect(search.get("campus_id")).toBe("c1");
  });

  it("revokes a device by id", async () => {
    fetchMock.mockReturnValue(ok({ id: "d1", is_active: false }));
    await revokeDevice("d1", "tok", "en");
    const { path, init } = call();
    expect(path).toBe("/api/v1/attendance/devices/d1/revoke");
    expect(init.method).toBe("POST");
  });
});
